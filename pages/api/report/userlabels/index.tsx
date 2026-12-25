import { UserType } from "@/entities/UserType";
import {
  countUser,
  getAllUsersBySchoolGrade,
  getAllUsersOrderById,
  getUser,
  getUsersInIdRange,
  getUsersInIdRangeForSchoolgrade,
} from "@/entities/user";
import { t } from "@/lib/i18n";
import { chunkArray } from "@/lib/utils/chunkArray";
import { resolveCustomPath } from "@/lib/utils/customPath";
import { getDefaultUserImage, readUserImage } from "@/lib/utils/userImage";
import ReactPDF, {
  Canvas,
  Document,
  Page,
  Image as PdfImage,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import * as bwipjs from "bwip-js/node";
import type { NextApiRequest, NextApiResponse } from "next";

import { prisma } from "@/entities/db";
import { parseIdParam, parseIntegerParam } from "@/lib/utils/apiValidation";
var fs = require("fs");

// =============================================================================
// Default configuration values (matching documentation in environment-variables.md)
// =============================================================================
const DEFAULT_USERLABEL_IMAGE = "userlabeltemplate.jpg";
const DEFAULT_USERLABEL_WIDTH = "42vw";
const DEFAULT_USERLABEL_PER_PAGE = 6;
const DEFAULT_USERLABEL_BARCODE: [string, string, string, string, string] = [
  "80%",
  "63%",
  "3cm",
  "1.6cm",
  "code128",
];
const DEFAULT_BARCODE_MINCODELENGTH = 4;

// Default user label lines if none configured in environment
const DEFAULT_USERLABEL_LINES: Array<
  [string, string, string, string, string, string, number]
> = [
  ["User.firstName User.lastName", "75%", "3%", "35vw", "2pt", "black", 14],
  ["User.schoolGrade", "80%", "3%", "35vw", "2pt", "black", 12],
];

// =============================================================================
// Configuration loading with fallbacks
// =============================================================================

// Load background image with fallback and error handling
// Checks database/custom/ first, falls back to public/
const labelImagePath =
  process.env.USERID_LABEL_IMAGE || DEFAULT_USERLABEL_IMAGE;
let base64Image: string | null = null;
let labelImageMimeType: string = "image/jpeg";
try {
  const resolvedImagePath = resolveCustomPath(labelImagePath);
  base64Image = fs.readFileSync(resolvedImagePath, { encoding: "base64" });
  const ext = resolvedImagePath.split(".").pop()?.toLowerCase();
  labelImageMimeType = ext === "png" ? "image/png" : "image/jpeg";
  console.log(
    `User label background loaded: ${resolvedImagePath} (${labelImageMimeType})`,
  );
} catch (error) {
  console.warn(
    `Warning: Could not load user label image "${labelImagePath}" ` +
      `in database/custom/ or public/. Please ensure the file exists or set USERID_LABEL_IMAGE in your .env file.`,
  );
}

// Barcode settings: [top, left, width, height, barcode_type]
const BARCODE_SETTINGS: [string, string, string, string, string] | null =
  process.env.USERLABEL_BARCODE != null
    ? JSON.parse(process.env.USERLABEL_BARCODE)
    : DEFAULT_USERLABEL_BARCODE;

// User photo settings: [top, left, width, height]. Unset = no photo printed.
// An invalid value only drops the photo; the cards must still be printable.
const parseUserImageSettings = (
  value: string | undefined,
): [string, string, string, string] | null => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length === 4) {
      return parsed as [string, string, string, string];
    }
  } catch {
    // handled below
  }
  console.warn(
    `Warning: ignoring invalid USERLABEL_USERIMAGE "${value}". ` +
      `Expected ["top","left","width","height"].`,
  );
  return null;
};
const USERIMAGE_SETTINGS = parseUserImageSettings(
  process.env.USERLABEL_USERIMAGE,
);

// Labels per page (typically 6 or 8)
const labelsPerPage: number =
  process.env.USERLABEL_PER_PAGE != null
    ? Number(process.env.USERLABEL_PER_PAGE)
    : DEFAULT_USERLABEL_PER_PAGE;

// Label width (CSS units: cm, px, vw)
const labelWidth: string =
  process.env.USERLABEL_WIDTH || DEFAULT_USERLABEL_WIDTH;

// Minimum barcode length (will be zero-padded)
const barcodeMinLength: number =
  process.env.BARCODE_MINCODELENGTH != null
    ? parseInt(process.env.BARCODE_MINCODELENGTH)
    : DEFAULT_BARCODE_MINCODELENGTH;

// Postfix & Prefix for Barcode
// Hilfs-Funktion zum "Auflösen" von Hex-Strings aus Barcode Prefix/Suffix
const parseEnv = (str: string) => 
  str.replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
     .replace(/\\r/g, "\r")
     .replace(/\\n/g, "\n")
     .replace(/\\t/g, "\t");

const barcodePrefix = parseEnv(process.env.USERLABEL_BARCODE_PREFIX || "");
const barcodeSuffix = parseEnv(process.env.USERLABEL_BARCODE_SUFFIX || "");


// =============================================================================
// Styles
// =============================================================================
const styles = StyleSheet.create({
  image: {
    width: labelWidth,
    height: "auto",
  },
  pageContainer: {
    flexDirection: "column",
    alignContent: "flex-start",
    justifyContent: "flex-start",
  },
});

// =============================================================================
// Helper functions
// =============================================================================

/**
 * Get configured label lines from environment or use defaults.
 * Lines are sorted by their key name (USERLABEL_LINE_1, USERLABEL_LINE_2, etc.)
 */
const getLabelLineConfigs = (): Array<
  [string, string, string, string, string, string, number]
> => {
  const envLines = Object.entries(process.env)
    .filter(
      ([key, value]) => key.startsWith("USERLABEL_LINE_") && value != null,
    )
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([_, value]) => JSON.parse(value!));

  if (envLines.length > 0) {
    return envLines;
  }
  return DEFAULT_USERLABEL_LINES;
};

/**
 * Replace User.* placeholders with actual user data.
 * Example: "User.firstName User.lastName" -> "Max Mustermann"
 */
const replacePlaceholder = (text: string, user: UserType): string => {
  try {
    let result = text;
    while (result.includes("User.")) {
      const nextReplace = String(
        result.split(" ").find((item: string) => item.includes("User.")),
      );
      const propertyName = nextReplace.split(".")[1] as keyof UserType;
      const userValue = user[propertyName];
      result = result.replaceAll(
        nextReplace,
        userValue != null ? String(userValue) : "",
      );
    }
    return result;
  } catch (error) {
    console.error("Error replacing placeholder in user label:", error);
    return t("userLabelsApi.placeholderError");
  }
};

/**
 * Generate text lines for a user label based on configuration.
 */
const generateInfolines = (user: UserType) => {
  const lineConfigs = getLabelLineConfigs();

  return lineConfigs.map((valueArr, index) => {
    const replacement = replacePlaceholder(valueArr[0], user);
    const style = {
      position: "absolute",
      top: valueArr[1],
      left: valueArr[2],
      width: valueArr[3],
      margin: valueArr[4],
      color: valueArr[5],
      fontSize: valueArr[6],
    } as any;
    return (
      <Text key={`${user.id}-line-${index}`} style={style}>
        {replacement}
      </Text>
    );
  });
};

/**
 * Generate optional colorbar element.
 * Configuration: USERLABEL_SEPARATE_COLORBAR=[width, height, color]
 */
const colorbar = ({ id }: { id: number | string }) => {
  if (process.env.USERLABEL_SEPARATE_COLORBAR == null) {
    return null;
  }

  const colorbarConfig = JSON.parse(process.env.USERLABEL_SEPARATE_COLORBAR);
  if (colorbarConfig == null) {
    return null;
  }

  return (
    <Canvas
      key={`colorbar-${id}`}
      paint={(painterObject) =>
        painterObject
          .save()
          .rect(0, 0, colorbarConfig[0], colorbarConfig[1])
          .fill(colorbarConfig[2])
      }
    />
  );
};

/**
 * Generate barcode image for a user ID.
 */
const generateBarcode = async (id: string) => {
  if (BARCODE_SETTINGS == null) return null;

  // Pad the ID to minimum length with leading zeros
  const barId = id.padStart(barcodeMinLength, "0");

  try {
    const png = await bwipjs.toBuffer({
      bcid: BARCODE_SETTINGS[4],
      text: barcodePrefix + barId + barcodeSuffix,
      alttext: barId, // Zeigt unten nur die Nummer an
      scale: 3,
      parse: true,
      height: 10,
      includetext: true,
      textxalign: "center",
  });

    return (
      <PdfImage
        src={"data:image/png;base64, " + png.toString("base64")}
        style={{
          position: "absolute",
          width: BARCODE_SETTINGS[2],
          height: BARCODE_SETTINGS[3],
          top: BARCODE_SETTINGS[0],
          left: BARCODE_SETTINGS[1],
        }}
      />
    );
  } catch (error) {
    console.error(`Error generating barcode for ID ${id}:`, error);
    return null;
  }
};

/**
 * Generate the user's photo element (placeholder if none uploaded), if configured.
 */
const generateUserImage = async (id: number | string) => {
  if (USERIMAGE_SETTINGS == null) return null;
  // Users without an uploaded photo get a neutral placeholder silhouette.
  const jpeg = (await readUserImage(id)) ?? (await getDefaultUserImage());
  return (
    <PdfImage
      key={`userimg-${id}`}
      src={"data:image/jpeg;base64," + jpeg.toString("base64")}
      style={{
        position: "absolute",
        top: USERIMAGE_SETTINGS[0],
        left: USERIMAGE_SETTINGS[1],
        width: USERIMAGE_SETTINGS[2],
        height: USERIMAGE_SETTINGS[3],
        objectFit: "cover",
      }}
    />
  );
};

/**
 * Generate label elements for all users.
 */
const generateLabels = async (users: Array<UserType>) => {
  const allcodes = await Promise.all(
    users.map(async (u: UserType, i: number) => {
      // Calculate position on page (2 columns layout)
      const pos = {
        left: (i % labelsPerPage <= labelsPerPage / 2 - 1 ? 1 : 11) + "cm",
        top:
          (29 / (labelsPerPage / 2) + 0.5) * (i % (labelsPerPage / 2)) + "cm",
      };

      const infolines = generateInfolines(u);
      const barcode = await generateBarcode(u.id!.toString());
      const userImage = await generateUserImage(u.id!);

      return (
        <View
          key={u.id!}
          style={{
            position: "absolute",
            flexDirection: "column",
            left: pos.left,
            top: pos.top,
            width: "42vw",
            padding: 0,
            margin: 0,
          }}
        >
          <View
            style={{
              flexDirection: "column",
            }}
          >
            {base64Image && (
              <PdfImage
                key={`img-${u.id}`}
                style={styles.image}
                src={`data:${labelImageMimeType};base64, ${base64Image}`}
              />
            )}
            {colorbar({ id: u.id! })}
            {userImage}
            {infolines}
            {barcode}
          </View>
        </View>
      );
    }),
  );
  return allcodes;
};

/**
 * Create PDF document with user labels.
 */
async function createUserPDF(users: Array<UserType>) {
  const barcodes = await generateLabels(users);
  console.log("Labels per page:", labelsPerPage);
  const barcodesSections = chunkArray(barcodes, labelsPerPage);

  const pdfstream = await ReactPDF.renderToStream(
    <Document>
      {barcodesSections.map((chunk: any, i: any) => (
        <Page
          wrap
          key={i}
          size="A4"
          style={{
            flexDirection: "column",
            backgroundColor: "#FFFFFF",
          }}
        >
          <View key={`page-${i}`} style={styles.pageContainer}>
            {chunk}
          </View>
        </Page>
      ))}
    </Document>,
  );

  return pdfstream;
}

// =============================================================================
// API Handler
// =============================================================================
export default async function handle(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  switch (req.method) {
    case "GET":
      console.log("Printing user labels via API");
      try {
        // Reject malformed numeric params up front (NaN would otherwise reach
        // Prisma or silently slice the wrong range).
        const numericParams = ["start", "end", "startId", "endId"] as const;
        for (const key of numericParams) {
          if (key in req.query && parseIntegerParam(req.query[key]) === null) {
            return res
              .status(400)
              .json({ data: `ERROR: Invalid value for "${key}"` });
          }
        }
        if ("id" in req.query && parseIdParam(req.query.id) === null) {
          return res.status(400).json({ data: 'ERROR: Invalid value for "id"' });
        }
        if (
          "schoolGrade" in req.query &&
          typeof req.query.schoolGrade !== "string"
        ) {
          return res
            .status(400)
            .json({ data: 'ERROR: Invalid value for "schoolGrade"' });
        }

        // Four different ways to call:
        // - start & end: for last created users ordered by ID (with optional schoolGrade filter)
        // - startId & endId: for users in ID range (with optional schoolGrade filter)
        // - id: specific single user
        // - (no params): all users
        let printableUsers;

        if ("start" in req.query || "schoolGrade" in req.query) {
          // Filter by school grade and/or slice by position
          const users =
            "schoolGrade" in req.query
              ? ((await getAllUsersBySchoolGrade(
                  prisma,
                  req.query.schoolGrade as string,
                )) as any)
              : await getAllUsersOrderById(prisma);

          // Slice by start/end if provided
          if ("start" in req.query && "end" in req.query) {
            const start = parseIntegerParam(req.query.start)!;
            const end = parseIntegerParam(req.query.end)!;
            printableUsers = users.slice(start, end);
          } else {
            printableUsers = users;
          }
          console.log(
            "Printing labels for users (by grade/slice), count:",
            printableUsers?.length,
          );
        } else if ("startId" in req.query || "endId" in req.query) {
          // Filter by user ID range (with optional schoolGrade)
          let startId =
            "startId" in req.query
              ? parseIntegerParam(req.query.startId)!
              : 0;
          let endId =
            "endId" in req.query
              ? parseIntegerParam(req.query.endId)!
              : await countUser(prisma);

          // Swap if user mixed up start and end
          if (startId > endId) {
            console.log("Swapping startId and endId (were reversed)");
            const temp = endId;
            endId = startId;
            startId = temp;
          }

          printableUsers =
            "schoolGrade" in req.query
              ? ((await getUsersInIdRangeForSchoolgrade(
                  prisma,
                  startId,
                  endId,
                  req.query.schoolGrade as string,
                )) as any)
              : await getUsersInIdRange(prisma, startId, endId);

          console.log(
            "Printing labels for users (by ID range):",
            startId,
            "to",
            endId,
            "count:",
            printableUsers?.length,
          );
        } else if ("id" in req.query) {
          // Single user by ID
          printableUsers = new Array<any>();
          const user = await getUser(prisma, parseIdParam(req.query.id)!);
          if (user) {
            printableUsers.push(user);
          }
          console.log("Printing label for single user ID:", req.query.id);
        } else {
          // Default: print all users
          printableUsers = await getAllUsersOrderById(prisma);
          console.log(
            "Printing labels for all users, count:",
            printableUsers?.length,
          );
        }

        // Validate we have users to print
        if (!printableUsers) {
          return res.status(400).json({ data: "ERROR: Users not found" });
        }

        if (printableUsers.length === 0 || printableUsers[0] == null) {
          return res
            .status(400)
            .json({ data: "ERROR: No users match search criteria" });
        }

        // Generate and return PDF
        const labels = await createUserPDF(printableUsers);
        res.writeHead(200, {
          "Content-Type": "application/pdf",
        });
        labels.pipe(res);
      } catch (error) {
        console.error("Error generating user labels:", error);
        res.status(400).json({ data: "ERROR: " + error });
      }
      break;

    default:
      res.status(405).end(`${req.method} Not Allowed`);
      break;
  }
}
