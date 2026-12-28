import { parse } from "csv-parse/sync";
import { promises as fs } from "fs";

import { resolveCustomPath } from "@/lib/utils/customPath";
import { toIsbn13 } from "@/lib/utils/isbn";

const ANTOLIN_FILE = "antolin/antolingesamt.csv";
const ISBN_COLUMNS = ["ISBN", "ISBN13", "ISBN-10", "ISBN-13"];

/** ISBN-13 → grade ("Klasse"), which may be empty. */
type AntolinIndex = Map<string, string>;

let cache: { key: string; index: AntolinIndex } | null = null;

function buildIndex(content: string): AntolinIndex {
  const records: Record<string, string>[] = parse(content, {
    bom: true,
    delimiter: ";",
    columns: true,
    skip_empty_lines: true,
  });

  const index: AntolinIndex = new Map();
  for (const record of records) {
    for (const column of ISBN_COLUMNS) {
      const isbn = toIsbn13(record[column]);
      if (isbn && !index.has(isbn)) index.set(isbn, record["Klasse"] ?? "");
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

  const grade = (await loadIndex())?.get(isbn13);
  return grade === undefined ? null : { grade };
}
