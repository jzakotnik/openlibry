import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { toIsbn13 } from "@/lib/utils/isbn";

describe("toIsbn13", () => {
  it("treats ISBN-10, ISBN-13 and hyphens as the same book", () => {
    expect(toIsbn13("3-551-55167-7")).toBe("9783551551672");
    expect(toIsbn13("978-3-551-55167-2")).toBe("9783551551672");
    expect(toIsbn13("080442957X")).toBe("9780804429573");
  });

  it("returns nothing for a missing or unusable ISBN", () => {
    expect(toIsbn13(undefined)).toBe("");
    expect(toIsbn13("")).toBe("");
    expect(toIsbn13("12345")).toBe("");
  });
});

describe("findAntolinByIsbn", () => {
  let dir: string;
  let find: typeof import("@/lib/utils/antolinIndex").findAntolinByIsbn;
  const csvPath = () => path.join(dir, "database/custom/antolin");

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "antolin-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.resetModules();
    find = (await import("@/lib/utils/antolinIndex")).findAntolinByIsbn;
  });

  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it("finds nothing without an Antolin file", async () => {
    expect(await find("9783551551672")).toBeNull();
  });

  it("matches by ISBN only and picks up a new file", async () => {
    mkdirSync(csvPath(), { recursive: true });
    writeFileSync(
      path.join(csvPath(), "antolingesamt.csv"),
      [
        '"Titel";"ISBN";"Klasse";"wie oft gelesen"',
        '"Harry Potter, Kapitel 1";"3-551-55167-7";"6";"80"',
        '"Harry Potter";"3-551-55167-7";"4";"500"',
      ].join("\n"),
      "latin1",
    );

    expect(await find("978-3-551-55167-2")).toEqual({ grade: "4" });
    expect(await find("9783551551689")).toBeNull();
    expect(await find(null)).toBeNull();
  });
});
