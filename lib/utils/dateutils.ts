/**
 * All date handling of OpenLibry lives here.
 *
 * Rentals only care about calendar days, never about the time of day. A
 * "calendar day" is a "YYYY-MM-DD" string; in the database it is stored as
 * UTC midnight of that day (Prisma only knows DateTime). createdAt/updatedAt
 * are real timestamps and are only formatted.
 *
 * "Today" is the local date of whoever runs the code (server or browser).
 */
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

export type CalendarDay = string;

type DateInput = string | Date | null | undefined;

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The calendar day a value stands for, or "" if there is none.
 *
 * Values at exactly UTC midnight are stored days and keep their UTC date.
 * Anything else is an older timestamp (rentals and imports used to store the
 * time too) and counts for the local day it falls on. So existing databases
 * need no migration.
 */
export function toCalendarDay(value: DateInput): CalendarDay | "" {
  if (!value) return "";
  if (typeof value === "string" && DAY_ONLY.test(value)) return value;
  const date = dayjs(value);
  if (!date.isValid()) return "";
  const iso = date.toISOString();
  return iso.endsWith("T00:00:00.000Z")
    ? iso.slice(0, 10)
    : date.format("YYYY-MM-DD");
}

/** The value to store in the database for a calendar day, null if there is none. */
export function toStoredDay(value: DateInput): string | null {
  const day = toCalendarDay(value);
  return day ? `${day}T00:00:00.000Z` : null;
}

export function today(): CalendarDay {
  return dayjs().format("YYYY-MM-DD");
}

/** Calendar arithmetic in UTC, so daylight saving time cannot shift a day. */
export function addDays(day: CalendarDay, days: number): CalendarDay {
  return dayjs.utc(day).add(days, "day").format("YYYY-MM-DD");
}

/** Due day of a new rental or an extension: both count from today. */
export function dueDayFromToday(days: number): CalendarDay {
  return addDays(today(), days);
}

/**
 * Whole days a loan is overdue: positive = overdue, 0 = due today,
 * negative = days left. 0 if there is no due date.
 */
export function daysOverdue(dueDate: DateInput): number {
  const due = toCalendarDay(dueDate);
  return due ? dayjs.utc(today()).diff(dayjs.utc(due), "day") : 0;
}

/** Calendar day for display, "" if there is none. */
export function formatDay(value: DateInput, format = "DD.MM.YYYY"): string {
  const day = toCalendarDay(value);
  return day ? dayjs.utc(day).format(format) : "";
}

/** Local date of a timestamp such as createdAt. */
export function formatTimestampDay(value: DateInput): string {
  return dayjs(value ?? undefined).format("YYYY-MM-DD");
}

/** Local date and time of a timestamp. */
export function formatTimestamp(value: DateInput): string {
  return dayjs(value ?? undefined).format("YYYY-MM-DD HH:mm");
}
