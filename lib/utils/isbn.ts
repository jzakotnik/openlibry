/**
 * ISBN normalization.
 *
 * The helpers in lib/isbn-services strip separators as part of a lookup. This
 * is the same operation on its own, so a value can be brought into a single
 * canonical form before it is stored.
 */

/** Strip to bare ISBN characters (digits + X), uppercased. */
export function cleanIsbn(raw: string | undefined | null): string {
  return (raw ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();
}

/**
 * The ISBN-13 form of an ISBN-10 or ISBN-13, so both notations of one book
 * compare as equal. Returns "" for anything else. Check digits of the input
 * are not validated.
 */
export function toIsbn13(raw: string | undefined | null): string {
  const isbn = cleanIsbn(raw);
  if (/^\d{13}$/.test(isbn)) return isbn;
  if (!/^\d{9}[\dX]$/.test(isbn)) return "";

  const core = "978" + isbn.slice(0, 9);
  const sum = [...core].reduce(
    (total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3),
    0,
  );
  return core + ((10 - (sum % 10)) % 10);
}
