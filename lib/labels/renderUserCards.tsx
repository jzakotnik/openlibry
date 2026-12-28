/**
 * PDF with user ID cards on plain A4 paper, with dashed lines for cutting.
 * The content is chosen at /reports/labels/usercard.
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
import { CARD_SIZES, CardLine, UserCardLayout } from "./userCard";

const COLUMNS = 2;
const PADDING = 3; // mm, inside a card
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

// ─── One card ──────────────────────────────────────────────────────

function lineText(line: CardLine, user: UserType): string {
  switch (line) {
    case "name":
      return `${user.firstName} ${user.lastName}`;
    case "schoolGrade":
      return user.schoolGrade ?? "";
    case "id":
      return String(user.id);
    case "teacher":
      return user.schoolTeacherName ?? "";
    case "email":
      return user.eMail ?? "";
  }
}

/** White text on dark colours, black text on light ones */
function textColorOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 150 ? "#ffffff" : "#000000";
}

/** Absolute position of a box inside the card, everything in mm */
const box = (left: number, top: number, width: number, height: number) => ({
  position: "absolute" as const,
  left: mmToPt(left),
  top: mmToPt(top),
  width: mmToPt(width),
  height: mmToPt(height),
});

/** Explicit size: react-pdf does not fit images by percentage reliably */
const fit = (width: number, height: number) => ({
  width: mmToPt(width),
  height: mmToPt(height),
  objectFit: "contain" as const,
});

function CardFace({
  user,
  layout,
  photo,
  barcode,
}: {
  user: UserType;
  layout: UserCardLayout;
  photo: string | null;
  barcode: string | null;
}) {
  const { width, height } = CARD_SIZES[layout.perPage];
  const heading = layout.heading || process.env.SCHOOL_NAME || "";
  const headerHeight = heading ? 11 : 0;
  const bodyTop = headerHeight + PADDING;
  const bodyHeight = height - bodyTop - PADDING;

  // Photo on the left, portrait format 3:4
  const photoWidth = photo ? Math.min(width * 0.3, bodyHeight * 0.75) : 0;

  // Text and barcode share the rest
  const left = photo ? 2 * PADDING + photoWidth : PADDING;
  const columnWidth = width - left - PADDING;
  const barcodeHeight = barcode ? Math.min(bodyHeight * 0.4, 18) : 0;
  const lineHeight = Math.min(
    (bodyHeight - barcodeHeight) / Math.max(layout.lines.length, 1),
    8,
  );

  return (
    <>
      {heading !== "" && (
        <View
          style={{
            ...box(0, 0, width, headerHeight),
            backgroundColor: layout.headerColor,
            justifyContent: "center",
            paddingHorizontal: mmToPt(PADDING),
          }}
        >
          <Text
            style={{
              fontFamily: "Helvetica-Bold",
              fontSize: autoFontSize(heading, width - 2 * PADDING, 8, 13),
              textAlign: "center",
              color: textColorOn(layout.headerColor),
              maxLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {heading}
          </Text>
        </View>
      )}

      {photo && (
        <View style={box(PADDING, bodyTop, photoWidth, (photoWidth * 4) / 3)}>
          <PdfImage src={photo} style={fit(photoWidth, (photoWidth * 4) / 3)} />
        </View>
      )}

      {layout.lines.map((line, i) => {
        const text = lineText(line, user);
        const isName = line === "name";
        return (
          <View
            key={line}
            style={{
              ...box(left, bodyTop + i * lineHeight, columnWidth, lineHeight),
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                fontFamily: isName ? "Helvetica-Bold" : "Helvetica",
                fontSize: autoFontSize(
                  text,
                  columnWidth,
                  lineHeight,
                  isName ? 13 : 10,
                ),
                maxLines: 1,
                textOverflow: "ellipsis",
              }}
            >
              {text}
            </Text>
          </View>
        );
      })}

      {barcode && (
        <View
          style={{
            ...box(
              left,
              height - PADDING - barcodeHeight,
              columnWidth,
              barcodeHeight,
            ),
            alignItems: "center",
          }}
        >
          <PdfImage src={barcode} style={fit(columnWidth, barcodeHeight)} />
        </View>
      )}
    </>
  );
}

// ─── Pages ─────────────────────────────────────────────────────────

export async function renderUserCards(
  users: UserType[],
  layout: UserCardLayout,
): Promise<NodeJS.ReadableStream> {
  const size = CARD_SIZES[layout.perPage];
  const background = layout.background ? backgroundImage() : null;

  const cards = await Promise.all(
    users.map(async (user) => {
      // Users without a photo get a neutral placeholder silhouette
      const photo = layout.photo
        ? ((await readUserImage(user.id!)) ?? (await getDefaultUserImage()))
        : null;
      return {
        user,
        photo: photo && "data:image/jpeg;base64," + photo.toString("base64"),
        barcode: layout.barcode ? await barcodeImage(user.id!) : null,
      };
    }),
  );

  // Center the block of cards on the page
  const left = (PAGE.width - COLUMNS * size.width) / 2;
  const top = (PAGE.height - size.rows * size.height) / 2;

  return ReactPDF.renderToStream(
    <Document>
      {chunkArray(cards, layout.perPage).map(
        (page: typeof cards, pageIndex: number) => (
          <Page key={pageIndex} size="A4">
            {page.map((card, i) => (
              <View
                key={i}
                wrap={false}
                style={{
                  ...box(
                    left + (i % COLUMNS) * size.width,
                    top + Math.floor(i / COLUMNS) * size.height,
                    size.width,
                    size.height,
                  ),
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
                      ...box(0, 0, size.width, size.height),
                      objectFit: "cover",
                    }}
                  />
                )}
                <CardFace {...card} layout={layout} />
              </View>
            ))}
          </Page>
        ),
      )}
    </Document>,
  );
}
