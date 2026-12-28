import { renderUserCards } from "@/lib/labels/renderUserCards";
import { DEFAULT_USER_CARD, parseUserCard } from "@/lib/labels/userCard";
import { selectionQuery, selectUsers } from "@/lib/labels/userCardSelection";
import { describe, expect, it } from "vitest";

describe("parseUserCard", () => {
  it("accepts the default card", () => {
    expect(parseUserCard(DEFAULT_USER_CARD)).toEqual(DEFAULT_USER_CARD);
  });

  it("keeps the lines in card order without duplicates", () => {
    const lines = ["id", "name", "id"];
    expect(parseUserCard({ ...DEFAULT_USER_CARD, lines })?.lines).toEqual([
      "name",
      "id",
    ]);
  });

  it.each([
    ["unknown cards per page", { perPage: 7 }],
    ["unknown line", { lines: ["password"] }],
    ["bad colour", { headerColor: "red" }],
    ["a missing switch", { photo: undefined }],
  ])("rejects %s", (_, changes) => {
    expect(parseUserCard({ ...DEFAULT_USER_CARD, ...changes })).toBeNull();
  });
});

describe("user selection", () => {
  const user = (id: number, schoolGrade: string, createdAt: number) => ({
    id,
    firstName: "Mia",
    lastName: "Beispiel",
    schoolGrade,
    createdAt,
  });
  const users = [user(1, "3a", 30), user(2, "4b", 10), user(3, "3a", 20)];
  const ids = (list: { id: number }[]) => list.map((u) => u.id);

  it("selects a class", () => {
    const found = selectUsers(users, { mode: "class", schoolGrade: "3a" });
    expect(ids(found)).toEqual([1, 3]);
  });

  it("takes the newest users by creation date, not by ID", () => {
    expect(ids(selectUsers(users, { mode: "newest", count: 2 }))).toEqual([
      1, 3,
    ]);
  });

  it("sends no list for all users", () => {
    expect(selectionQuery(users, { mode: "all" })).toEqual({});
    expect(selectionQuery(users, { mode: "single", ids: [2] })).toEqual({
      ids: "2",
    });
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

  it.each([10, 8, 6] as const)("puts %i cards on a page", async (perPage) => {
    const pdf = await renderUserCards(users, {
      ...DEFAULT_USER_CARD,
      perPage,
      background: true,
    });
    expect(await pages(pdf)).toBe(2);
  });
});
