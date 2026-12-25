import { prisma } from "@/entities/db";
import { addDays, today, toStoredDay } from "@/lib/utils/dateutils";
import health from "@/pages/api/health";
import importBooks from "@/pages/api/import";
import reminder from "@/pages/api/report/reminder";
import PizZip from "pizzip";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const stored = (daysFromToday: number) =>
  toStoredDay(addDays(today(), daysFromToday));

async function call(handler: any, req: object) {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    writeHead(code: number) {
      this.statusCode = code;
    },
    setHeader() {},
    end(body: unknown) {
      this.body = body;
    },
  };
  await handler({ method: "GET", query: {}, headers: {}, ...req }, res);
  return res;
}

async function rentedBook(title: string, dueInDays: number) {
  await prisma.book.create({
    data: {
      title,
      author: "A",
      renewalCount: 0,
      rentalStatus: "rented",
      dueDate: stored(dueInDays),
      user: { connect: { id: 1 } },
    },
  });
}

beforeEach(async () => {
  await prisma.book.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.create({
    data: { id: 1, firstName: "Max", lastName: "Muster" },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("overdue books", () => {
  beforeEach(async () => {
    await rentedBook("Gestern faellig", -1);
    await rentedBook("Heute faellig", 0);
    await rentedBook("Morgen faellig", 1);
  });

  it("health counts a book due today as not overdue", async () => {
    const res = await call(health, {});
    expect(res.body.stats.overdueBooks).toBe(1);
  });

  it("reminder letters list only books due before today", async () => {
    const res = await call(reminder, {});
    expect(res.statusCode).toBe(200);
    const text = new PizZip(res.body).file("word/document.xml")!.asText();
    expect(text).toContain("Gestern faellig");
    expect(text).not.toContain("Heute faellig");
    expect(text).not.toContain("Morgen faellig");
  });
});

describe("import", () => {
  const row = (id: number, rented?: unknown, due?: unknown) => ({
    Mediennummer: id,
    Titel: "Import",
    Autor: "A",
    Ausleihstatus: "available",
    "Anzahl Verlängerungen": 0,
    "Ausgeliehen am": rented,
    "Rückgabe am": due,
  });

  // the first row is the header and gets skipped
  const run = (...rows: object[]) =>
    call(importBooks, {
      method: "POST",
      body: { importUsers: false, bookData: [{}, ...rows] },
    });

  const dueDates = async () =>
    (await prisma.book.findMany({ orderBy: { id: "asc" } })).map(
      (b) => b.dueDate?.toISOString() ?? null,
    );

  it("stores a date cell as that day", async () => {
    const res = await run(row(1, "2026-03-05", "2026-03-26"));
    expect(res.statusCode).toBe(200);
    expect(await dueDates()).toEqual(["2026-03-26T00:00:00.000Z"]);
  });

  it("leaves the due date empty for blank cells", async () => {
    const res = await run(row(1, "", ""), row(2));
    expect(res.statusCode).toBe(200);
    expect(await dueDates()).toEqual([null, null]);
  });

  it("imports nothing if a date is unreadable", async () => {
    const res = await run(row(1), row(2, "2026-03-05", "bald"));
    expect(res.statusCode).not.toBe(200);
    expect(await prisma.book.count()).toBe(0);
  });
});
