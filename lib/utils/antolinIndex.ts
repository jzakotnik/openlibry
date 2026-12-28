import { parse } from "csv-parse/sync";
import { promises as fs } from "fs";

import { resolveCustomPath } from "@/lib/utils/customPath";
import { toIsbn13 } from "@/lib/utils/isbn";

const ANTOLIN_FILE = "antolin/antolingesamt.csv";
const ISBN_COLUMNS = ["ISBN", "ISBN13", "ISBN-10", "ISBN-13"];

/** ISBN-13 → grade ("Klasse", may be empty) of the most read quiz. */
type AntolinIndex = Map<string, { grade: string; reads: number }>;

let cache: { key: string; index: AntolinIndex } | null = null;

function buildIndex(content: string): AntolinIndex {
  const records: Record<string, string>[] = parse(content, {
    bom: true,
    delimiter: ";",
    columns: true,
    skip_empty_lines: true,
  });

  // One ISBN can have several quizzes with different grades, e.g. one for the
  // whole book and one per chapter. The most read one stands for the book.
  const index: AntolinIndex = new Map();
  for (const record of records) {
    const reads = Number(record["wie oft gelesen"]) || 0;
    for (const column of ISBN_COLUMNS) {
      const isbn = toIsbn13(record[column]);
      if (!isbn) continue;
      const known = index.get(isbn);
      if (!known || reads > known.reads) {
        index.set(isbn, { grade: record["Klasse"] ?? "", reads });
      }
    }
  }
  return index;
}

/** Reads the CSV once and again only after the file has changed. */
async function loadIndex(): Promise<AntolinIndex | null> {
  const file = resolveCustomPath(ANTOLIN_FILE);

  let key: string;
  try {
    const { mtimeMs, size } = await fs.stat(file);
    key = `${file}:${mtimeMs}:${size}`;
  } catch {
    return null; // no Antolin file installed
  }

  if (cache?.key !== key) {
    cache = { key, index: buildIndex(await fs.readFile(file, "latin1")) };
  }
  return cache.index;
}

/**
 * Look a book up in the Antolin list by its ISBN. Returns null if the book has
 * no usable ISBN, is not listed, or no Antolin file is installed.
 */
export async function findAntolinByIsbn(
  isbn: string | undefined | null,
): Promise<{ grade: string } | null> {
  const isbn13 = toIsbn13(isbn);
  if (!isbn13) return null;

  const match = (await loadIndex())?.get(isbn13);
  return match ? { grade: match.grade } : null;
}
