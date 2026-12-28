/**
 * PDF with user ID cards on plain A4 paper, with dashed lines for cutting.
 * The layout comes from the editor at /reports/labels/usercard.
 */

import ReactPDF, {
  Document,
  Page,
  Image as PdfImage,
  Text,
  View,
} from "@react-pdf/renderer";
import * as bwipjs from "bwip-js/node";
import fs from "fs";

import type { UserType } from "@/entities/UserType";
import { chunkArray } from "@/lib/utils/chunkArray";
import { resolveCustomPath } from "@/lib/utils/customPath";
import { getDefaultUserImage, readUserImage } from "@/lib/utils/userImage";
import { autoFontSize } from "./renderLabelSheet";
import { mmToPt } from "./types";
import {
  CARD_COLUMNS,
  CARD_ROWS,
  CARD_SIZES,
  CardContent,
  CardField,
  mergeCells,
  UserCardLayout,
} from "./userCard";

const BOX_PADDING = 1; // mm
const PAGE = { width: 210, height: 297 };

// ─── Scanner settings (hardware related, therefore in .env) ────────

/** Resolve escapes such as \x1B or \n in the barcode prefix and suffix */
const unescapeEnv = (value: string) =>
  value
    .replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/\\r/g, "\r")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t");

async function barcodeImage(id: number): Promise<string | null> {
  const minLength = parseInt(process.env.BARCODE_MINCODELENGTH || "4");
  const number = String(id).padStart(minLength, "0");
  const prefix = unescapeEnv(process.env.USERLABEL_BARCODE_PREFIX || "");
  const suffix = unescapeEnv(process.env.USERLABEL_BARCODE_SUFFIX || "");

  try {
    const png = await bwipjs.toBuffer({
      bcid: "code128",
      text: prefix + number + suffix,
      alttext: number, // show only the number below the bars
      scale: 3,
      parse: true,
      height: 10,
      includetext: true,
      textxalign: "center",
    });
    return "data:image/png;base64," + png.toString("base64");
  } catch (error) {
    console.error(`Error generating barcode for ID ${id}:`, error);
    return null;
  }
}

// ─── Background image ──────────────────────────────────────────────

/** Read for every PDF, so a replaced file is used without a restart */
function backgroundImage(): string | null {
  const file = process.env.USERID_LABEL_IMAGE || "userlabeltemplate.jpg";
  try {
    const imagePath = resolveCustomPath(file);
    const type = imagePath.toLowerCase().endsWith(".png") ? "png" : "jpeg";
    const data = fs.readFileSync(imagePath, { encoding: "base64" });
    return `data:image/${type};base64,${data}`;
  } catch {
    console.warn(
      `Warning: Could not load user card image "${file}" ` +
        `from database/custom/ or public/.`,
    );
    return null;
  }
}

// ─── Fields ────────────────────────────────────────────────────────

function fieldText(
  content: CardContent,
  user: UserType,
  layout: UserCardLayout,
): string {
  switch (content) {
    case "name":
      return `${user.firstName} ${user.lastName}`;
    case "firstName":
      return user.firstName;
    case "lastName":
      return user.lastName;
    case "schoolGrade":
      return user.schoolGrade ?? "";
    case "teacher":
      return user.schoolTeacherName ?? "";
    case "email":
      return user.eMail ?? "";
    case "id":
      return String(user.id);
    case "school":
      return process.env.SCHOOL_NAME || "";
    case "text":
      return layout.freeText;
    default:
      return "";
  }
}

/** White text on dark colours, black text on light ones */
function textColorOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 150 ? "#ffffff" : "#000000";
}

interface CardImages {
  photo: string | null;
  barcode: string | null;
}

function Field({
  field,
  user,
  layout,
  images,
}: {
  field: CardField;
  user: UserType;
  layout: UserCardLayout;
  images: CardImages;
}) {
  const size = CARD_SIZES[layout.size];
  const boxWidth = size.width / CARD_COLUMNS;
  const boxHeight = size.height / CARD_ROWS;
  const width = field.columnSpan * boxWidth;
  const height = field.rowSpan * boxHeight;
  const inHeader = layout.headerColor !== "" && field.row === 0;
  const position = {
    position: "absolute" as const,
    left: mmToPt(field.column * boxWidth),
    top: mmToPt(field.row * boxHeight),
    width: mmToPt(width),
    height: mmToPt(height),
    padding: mmToPt(BOX_PADDING),
  };

  if (field.content === "photo" || field.content === "barcode") {
    const src = images[field.content];
    if (!src) return null;
    return (
      <View style={position}>
        {/* Explicit size: react-pdf does not fit images by percentage reliably */}
        <PdfImage
          src={src}
          style={{
            width: mmToPt(width - 2 * BOX_PADDING),
            height: mmToPt(height - 2 * BOX_PADDING),
            objectFit: "contain",
          }}
        />
      </View>
    );
  }

  const text = fieldText(field.content, user, layout);
  const fullWidth = field.columnSpan === CARD_COLUMNS;
  const bold = field.content === "name" || field.content === "school";

  return (
    <View style={{ ...position, justifyContent: "center" }}>
      <Text
        style={{
          fontFamily: bold ? "Helvetica-Bold" : "Helvetica",
          fontSize: autoFontSize(
            text,
            width - 2 * BOX_PADDING,
            height - 2 * BOX_PADDING,
            bold ? 14 : 11,
          ),
          textAlign: fullWidth ? "center" : "left",
          color: inHeader ? textColorOn(layout.headerColor) : "#000000",
          maxLines: 1,
          textOverflow: "ellipsis",
        }}
      >
        {text}
      </Text>
    </View>
  );
}

// ─── Cards and pages ───────────────────────────────────────────────

export async function renderUserCards(
  users: UserType[],
  layout: UserCardLayout,
): Promise<NodeJS.ReadableStream> {
  const size = CARD_SIZES[layout.size];
  const { fields } = mergeCells(layout.cells);
  const uses = (content: CardContent) =>
    fields.some((f) => f.content === content);
  const background = layout.background ? backgroundImage() : null;

  const cards = await Promise.all(
    users.map(async (user) => {
      const photo = uses("photo")
        ? // Users without a photo get a neutral placeholder silhouette
          ((await readUserImage(user.id!)) ?? (await getDefaultUserImage()))
        : null;
      return {
        user,
        images: {
          photo: photo && "data:image/jpeg;base64," + photo.toString("base64"),
          barcode: uses("barcode") ? await barcodeImage(user.id!) : null,
        },
      };
    }),
  );

  // Center the block of cards on the page
  const left = (PAGE.width - size.columns * size.width) / 2;
  const top = (PAGE.height - size.rows * size.height) / 2;

  return ReactPDF.renderToStream(
    <Document>
      {chunkArray(cards, size.columns * size.rows).map(
        (page: typeof cards, pageIndex: number) => (
          <Page key={pageIndex} size="A4">
            {page.map(({ user, images }, i) => (
              <View
                key={user.id}
                wrap={false}
                style={{
                  position: "absolute",
                  left: mmToPt(left + (i % size.columns) * size.width),
                  top: mmToPt(top + Math.floor(i / size.columns) * size.height),
                  width: mmToPt(size.width),
                  height: mmToPt(size.height),
                  overflow: "hidden",
                  borderWidth: 0.5,
                  borderStyle: "dashed",
                  borderColor: "#999999",
                }}
              >
                {background && (
                  <PdfImage
                    src={background}
                    style={{
                      position: "absolute",
                      width: mmToPt(size.width),
                      height: mmToPt(size.height),
                      objectFit: "cover",
                    }}
                  />
                )}
                {layout.headerColor !== "" && (
                  <View
                    style={{
                      position: "absolute",
                      width: mmToPt(size.width),
                      height: mmToPt(size.height / CARD_ROWS),
                      backgroundColor: layout.headerColor,
                    }}
                  />
                )}
                {fields.map((field) => (
                  <Field
                    key={field.content}
                    field={field}
                    user={user}
                    layout={layout}
                    images={images}
                  />
                ))}
              </View>
            ))}
          </Page>
        ),
      )}
    </Document>,
  );
}
