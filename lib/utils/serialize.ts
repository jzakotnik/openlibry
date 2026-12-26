/**
 * The one place where database records become the JSON the pages work with.
 */
import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import {
  daysOverdue,
  formatTimestampDay,
  toCalendarDay,
} from "@/lib/utils/dateutils";

export function serializeUser(user: any): UserType {
  return {
    ...user,
    createdAt: formatTimestampDay(user.createdAt),
    updatedAt: formatTimestampDay(user.updatedAt),
  };
}

export function serializeBook(book: any): BookType & { dueDate: string } {
  return {
    ...book,
    createdAt: formatTimestampDay(book.createdAt),
    updatedAt: formatTimestampDay(book.updatedAt),
    rentedDate: toCalendarDay(book.rentedDate),
    dueDate: toCalendarDay(book.dueDate),
  };
}

/** A rented book with its user, as returned by getRentedBooksWithUsers. */
export function toRentalRow(book: any): RentalsUserType {
  return {
    id: book.id,
    title: book.title ?? "",
    lastName: book.user?.lastName ?? "",
    firstName: book.user?.firstName ?? "",
    remainingDays: daysOverdue(book.dueDate),
    dueDate: toCalendarDay(book.dueDate),
    renewalCount: book.renewalCount ?? 0,
    userid: book.user?.id ?? null,
  };
}
