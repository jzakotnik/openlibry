/**
 * User ID card layout.
 *
 * A card is a grid of 3 columns × 5 rows. Every box holds one value;
 * neighbouring boxes with the same value are merged into one large field.
 *
 * This file is shared by the editor (browser) and the PDF renderer (server),
 * so it must not use Node APIs. A layout is not saved: it is chosen in the
 * editor right before printing and sent along with the PDF request.
 */

export const CARD_COLUMNS = 3;
export const CARD_ROWS = 5;

export const CARD_CONTENTS = [
  "none",
  "name",
  "firstName",
  "lastName",
  "schoolGrade",
  "teacher",
  "email",
  "id",
  "barcode",
  "photo",
  "school",
  "text",
] as const;

export type CardContent = (typeof CARD_CONTENTS)[number];

/** Card sizes in mm. Both fit on a normal A4 page without label sheets. */
export const CARD_SIZES = {
  card: { width: 85.6, height: 54, columns: 2, rows: 5 }, // bank card
  large: { width: 90, height: 90, columns: 2, rows: 3 },
} as const;

export type CardSize = keyof typeof CARD_SIZES;

export interface UserCardLayout {
  size: CardSize;
  /** CARD_ROWS rows with CARD_COLUMNS boxes each */
  cells: CardContent[][];
  /** Colour of the top row as "#rrggbb", empty string for none */
  headerColor: string;
  /** Print the USERID_LABEL_IMAGE file behind the fields */
  background: boolean;
  /** Text shown in boxes with the content "text" */
  freeText: string;
}

export const DEFAULT_USER_CARD: UserCardLayout = {
  size: "card",
  cells: [
    ["school", "school", "school"],
    ["photo", "name", "name"],
    ["photo", "schoolGrade", "schoolGrade"],
    ["photo", "barcode", "barcode"],
    ["photo", "barcode", "barcode"],
  ],
  headerColor: "#0e6b8a",
  background: false,
  freeText: "",
};

export interface CardField {
  content: CardContent;
  column: number;
  row: number;
  columnSpan: number;
  rowSpan: number;
}

/**
 * Merge boxes with the same content into fields. A content whose boxes do not
 * form one rectangle is reported in `invalid` and gets no field.
 */
export function mergeCells(cells: CardContent[][]): {
  fields: CardField[];
  invalid: CardContent[];
} {
  const fields: CardField[] = [];
  const invalid: CardContent[] = [];

  for (const content of CARD_CONTENTS) {
    if (content === "none") continue;

    const boxes = cells.flatMap((line, row) =>
      line.flatMap((value, column) =>
        value === content ? [{ row, column }] : [],
      ),
    );
    if (boxes.length === 0) continue;

    const rows = boxes.map((b) => b.row);
    const columns = boxes.map((b) => b.column);
    const row = Math.min(...rows);
    const column = Math.min(...columns);
    const rowSpan = Math.max(...rows) - row + 1;
    const columnSpan = Math.max(...columns) - column + 1;

    // The bounding box is completely filled only if the boxes are a rectangle
    if (boxes.length === rowSpan * columnSpan) {
      fields.push({ content, column, row, columnSpan, rowSpan });
    } else {
      invalid.push(content);
    }
  }

  return { fields, invalid };
}

/**
 * Check untrusted input (request body or query). Returns a clean copy of the
 * layout, or null if it is not usable.
 */
export function parseUserCard(input: unknown): UserCardLayout | null {
  if (!input || typeof input !== "object") return null;
  const { size, cells, headerColor, background, freeText } = input as Record<
    string,
    unknown
  >;

  if (size !== "card" && size !== "large") return null;
  if (typeof background !== "boolean") return null;
  if (typeof freeText !== "string" || freeText.length > 100) return null;
  if (
    typeof headerColor !== "string" ||
    !/^(#[0-9a-fA-F]{6})?$/.test(headerColor)
  ) {
    return null;
  }
  if (
    !Array.isArray(cells) ||
    cells.length !== CARD_ROWS ||
    !cells.every(
      (line) =>
        Array.isArray(line) &&
        line.length === CARD_COLUMNS &&
        line.every((value) => CARD_CONTENTS.includes(value as CardContent)),
    )
  ) {
    return null;
  }

  const layout: UserCardLayout = {
    size,
    cells: cells as CardContent[][],
    headerColor,
    background,
    freeText,
  };
  return mergeCells(layout.cells).invalid.length === 0 ? layout : null;
}
