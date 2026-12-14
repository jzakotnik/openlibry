import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getDbVersion } from "@/lib/dbVersion";
import {
  convertDateToDayString,
  replaceUserDateString,
} from "@/lib/utils/dateutils";
import type { RentalPatch } from "@/lib/utils/rentalPatch";
import dayjs from "dayjs";

// remainingDays is derived from "now" (whole days, truncated), so it can change
// without any database change. The ETag therefore carries a one-minute bucket.
export const TIME_BUCKET_MS = 60_000;

/** ETag of the current database state, or null if it cannot be determined. */
export function rentalEtag(): string | null {
  const dbVersion = getDbVersion();
  return dbVersion
    ? `W/"${dbVersion}-${Math.floor(Date.now() / TIME_BUCKET_MS)}"`
    : null;
}

// The mappers below produce exactly the objects that GET /api/rental returns,
// so a patched collection is indistinguishable from a fetched one.

export function mapUser(user: any): UserType {
  return replaceUserDateString(user);
}

export function mapBook(b: any): BookType {
  const newBook = { ...b } as any; //define a better type there with conversion of Date to string
  newBook.createdAt = convertDateToDayString(b.createdAt);
  newBook.updatedAt = convertDateToDayString(b.updatedAt);
  newBook.rentedDate = b.rentedDate ? convertDateToDayString(b.rentedDate) : "";
  newBook.dueDate = b.dueDate ? convertDateToDayString(b.dueDate) : "";
  return newBook;
}

export function mapRental(book: any, user: any): RentalsUserType {
  //calculate remaining days for the rental
  const due = dayjs(book.dueDate);
  const diff = dayjs().diff(due, "days");
  return {
    id: book.id,
    title: book.title,
    lastName: user?.lastName,
    firstName: user?.firstName,
    remainingDays: diff,
    dueDate: convertDateToDayString(due.toDate()),
    renewalCount: book.renewalCount,
    userid: user?.id,
  } as RentalsUserType;
}

/** Splits the result of rentBook / returnBook (a $transaction array) into book and user. */
function splitTransaction(result: unknown): { book: any; user: any } | null {
  if (!Array.isArray(result)) return null;
  const book = result.find((x) => x && "rentalStatus" in x);
  const user = result.find((x) => x && !("rentalStatus" in x));
  return book && user ? { book, user } : null;
}

/** Patch for a successful rent: the book, the user and one new rental entry. */
export function rentPatch(result: unknown): RentalPatch | null {
  const parts = splitTransaction(result);
  if (!parts) return null;
  return {
    users: [mapUser(parts.user)],
    books: [mapBook({ ...parts.book, userId: parts.user.id })],
    rentals: [mapRental(parts.book, parts.user)],
    removedRentalIds: [],
  };
}

/** Patch for a successful return: the book, the user and the removed rental. */
export function returnPatch(result: unknown): RentalPatch | null {
  const parts = splitTransaction(result);
  if (!parts) return null;
  return {
    users: [mapUser(parts.user)],
    // The book row comes back from the transaction before the user's
    // disconnect is applied, so its userId is still the old one.
    books: [mapBook({ ...parts.book, userId: null })],
    rentals: [],
    removedRentalIds: [parts.book.id],
  };
}
