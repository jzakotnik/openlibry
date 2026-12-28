import { renderUserCards } from "@/lib/labels/renderUserCards";
import {
  CardContent,
  DEFAULT_USER_CARD,
  mergeCells,
  parseUserCard,
} from "@/lib/labels/userCard";
import { describe, expect, it } from "vitest";

const emptyRow: CardContent[] = ["none", "none", "none"];
const cells = (...rows: CardContent[][]) => [
  ...rows,
  ...Array<CardContent[]>(5 - rows.length).fill(emptyRow),
];

describe("mergeCells", () => {
  it("merges neighbouring boxes into one field", () => {
    const { fields, invalid } = mergeCells(
      cells(["photo", "name", "name"], ["photo", "none", "none"]),
    );
    expect(invalid).toEqual([]);
    expect(fields).toEqual([
      { content: "name", row: 0, column: 1, rowSpan: 1, columnSpan: 2 },
      { content: "photo", row: 0, column: 0, rowSpan: 2, columnSpan: 1 },
    ]);
  });

  it.each([
    ["an L shape", cells(["name", "name", "none"], ["name", "none", "none"])],
    ["a gap", cells(["name", "none", "name"])],
  ])("rejects %s", (_, grid) => {
    expect(mergeCells(grid)).toEqual({ fields: [], invalid: ["name"] });
  });
});

describe("parseUserCard", () => {
  it("accepts the default layout", () => {
    expect(parseUserCard(DEFAULT_USER_CARD)).toEqual(DEFAULT_USER_CARD);
  });

  it.each([
    ["unknown size", { size: "poster" }],
    ["unknown content", { cells: cells(["password" as CardContent]) }],
    ["missing rows", { cells: [emptyRow] }],
    ["bad colour", { headerColor: "red" }],
    ["a field that is no rectangle", { cells: cells(["id", "none", "id"]) }],
  ])("rejects %s", (_, changes) => {
    expect(parseUserCard({ ...DEFAULT_USER_CARD, ...changes })).toBeNull();
  });
});

describe("renderUserCards", () => {
  const users = Array.from({ length: 11 }, (_, i) => ({
    id: i + 1,
    firstName: "Mia",
    lastName: "Beispiel",
    active: true,
  }));

  const pages = async (stream: NodeJS.ReadableStream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const pdf = Buffer.concat(chunks).toString("latin1");
    return pdf.match(/\/Type \/Page\b/g)?.length;
  };

  it.each([
    ["card", 2],
    ["large", 2],
  ] as const)("puts 11 users on the right pages (%s)", async (size, count) => {
    const pdf = await renderUserCards(users, {
      ...DEFAULT_USER_CARD,
      size,
      background: true,
    });
    expect(await pages(pdf)).toBe(count);
  });
});
