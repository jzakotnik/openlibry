/**
 * What is printed on a user ID card, and how many cards go on one A4 page.
 *
 * Shared by the page (browser) and the PDF renderer (server), so it must not
 * use Node APIs. Nothing is saved: the card is chosen right before printing
 * and sent along with the PDF request.
 */

/** Text lines that can be ticked, in the order they appear on the card */
export const CARD_LINES = [
  "name",
  "schoolGrade",
  "id",
  "teacher",
  "email",
] as const;

export type CardLine = (typeof CARD_LINES)[number];

/** Card size in mm, by the number of cards on an A4 page (2 columns) */
export const CARD_SIZES = {
  10: { width: 85.6, height: 54, rows: 5 }, // bank card
  8: { width: 95, height: 68, rows: 4 },
  6: { width: 95, height: 92, rows: 3 },
} as const;

export type CardsPerPage = keyof typeof CARD_SIZES;

export interface UserCardLayout {
  perPage: CardsPerPage;
  /** Text of the top row, empty string for the school name */
  heading: string;
  /** Colour of the top row as "#rrggbb" */
  headerColor: string;
  lines: CardLine[];
  photo: boolean;
  barcode: boolean;
  /** Print the USERID_LABEL_IMAGE file behind everything */
  background: boolean;
}

export const DEFAULT_USER_CARD: UserCardLayout = {
  perPage: 10,
  heading: "",
  headerColor: "#0e6b8a",
  lines: ["name", "schoolGrade"],
  photo: true,
  barcode: true,
  background: false,
};

/**
 * Check untrusted input (request body or query). Returns a clean copy of the
 * layout, or null if it is not usable.
 */
export function parseUserCard(input: unknown): UserCardLayout | null {
  if (!input || typeof input !== "object") return null;
  const { perPage, heading, headerColor, lines, photo, barcode, background } =
    input as Record<string, unknown>;

  if (perPage !== 6 && perPage !== 8 && perPage !== 10) return null;
  if (typeof heading !== "string" || heading.length > 60) return null;
  if (
    typeof headerColor !== "string" ||
    !/^#[0-9a-fA-F]{6}$/.test(headerColor)
  ) {
    return null;
  }
  if (
    !Array.isArray(lines) ||
    !lines.every((line) => CARD_LINES.includes(line))
  ) {
    return null;
  }
  if (
    typeof photo !== "boolean" ||
    typeof barcode !== "boolean" ||
    typeof background !== "boolean"
  ) {
    return null;
  }

  return {
    perPage,
    heading,
    headerColor,
    // fixed order and no duplicates
    lines: CARD_LINES.filter((line) => lines.includes(line)),
    photo,
    barcode,
    background,
  };
}
