import { prisma } from "@/entities/db";
import { addDays, today, toStoredDay } from "@/lib/utils/dateutils";
import newBook from "@/pages/api/book";
import bookById from "@/pages/api/book/[id]";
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

describe("borrower on the book edit page", () => {
  let bookId: number;
  const save = (changes: object) =>
    call(bookById, {
      method: "PUT",
      query: { id: String(bookId) },
      body: { title: "T", author: "A", renewalCount: 0, ...changes },
    });
  const saved = () => prisma.book.findUnique({ where: { id: bookId } });

  beforeEach(async () => {
    await prisma.user.create({
      data: { id: 2, firstName: "Ina", lastName: "Alt", active: false },
    });
    const book = await prisma.book.create({
      data: { title: "T", author: "A", renewalCount: 0 },
    });
    bookId = book.id;
  });

  it("rejects lending a book to nobody", async () => {
    const res = await save({ rentalStatus: "rented" });
    expect(res.statusCode).toBe(400);
    expect((await saved())!.rentalStatus).toBe("available");
  });

  it("rejects inactive and unknown users", async () => {
    for (const userId of [2, 99]) {
      const res = await save({ rentalStatus: "rented", userId });
      expect(res.statusCode).toBe(400);
    }
    expect((await saved())!.userId).toBeNull();
  });

  it("lends the book to the chosen person", async () => {
    const dueDate = stored(7);
    const res = await save({ rentalStatus: "rented", userId: 1, dueDate });
    expect(res.statusCode).toBe(200);
    expect(await saved()).toMatchObject({ rentalStatus: "rented", userId: 1 });
    expect((await saved())!.dueDate!.toISOString()).toBe(dueDate);
  });

  it("keeps the borrower when other fields are edited", async () => {
    await save({ rentalStatus: "rented", userId: 1 });
    await save({ rentalStatus: "rented", title: "New title" });
    expect(await saved()).toMatchObject({ title: "New title", userId: 1 });
  });

  it("treats setting a lent book to available as a return", async () => {
    await save({ rentalStatus: "rented", userId: 1, dueDate: stored(7) });
    await save({
      rentalStatus: "available",
      dueDate: stored(7),
      renewalCount: 2,
    });
    expect(await saved()).toMatchObject({
      userId: null,
      dueDate: null,
      renewalCount: 0,
    });
  });

  it("keeps old records without a borrower editable", async () => {
    await prisma.book.update({
      where: { id: bookId },
      data: { rentalStatus: "rented" },
    });
    const res = await save({ rentalStatus: "rented", title: "New title" });
    expect(res.statusCode).toBe(200);
  });

  it("rejects a new book that is already lent out", async () => {
    const res = await call(newBook, {
      method: "POST",
      body: { title: "N", author: "A", rentalStatus: "rented" },
    });
    expect(res.statusCode).toBe(400);
  });
});
