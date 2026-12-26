import {
  addDays,
  daysOverdue,
  dueDayFromToday,
  formatDay,
  formatTimestamp,
  toCalendarDay,
  today,
  toStoredDay,
} from "@/lib/utils/dateutils";
import {
  serializeBook,
  serializeUser,
  toRentalRow,
} from "@/lib/utils/serialize";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const zones = ["UTC", "Europe/Berlin", "America/New_York", "Pacific/Auckland"];

describe.each(zones)("calendar days in %s", (zone) => {
  const originalZone = process.env.TZ;

  beforeEach(() => {
    process.env.TZ = zone;
    vi.useFakeTimers();
    // local time: 15 March 2026, late in the evening
    vi.setSystemTime(new Date(2026, 2, 15, 23, 30));
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalZone;
  });

  it("keeps a day through storing and reading", () => {
    expect(toStoredDay("2026-03-05")).toBe("2026-03-05T00:00:00.000Z");
    expect(toCalendarDay("2026-03-05T00:00:00.000Z")).toBe("2026-03-05");
    expect(toCalendarDay(new Date("2026-03-05T00:00:00.000Z"))).toBe(
      "2026-03-05",
    );
    expect(toCalendarDay("2026-03-05")).toBe("2026-03-05");
  });

  it("reads older timestamps as the local day", () => {
    // what an import on a local server used to store
    expect(toCalendarDay(new Date(2026, 2, 5).toISOString())).toBe(
      "2026-03-05",
    );
    // what a rental used to store
    expect(toCalendarDay(new Date(2026, 2, 5, 14, 12))).toBe("2026-03-05");
  });

  it("never invents a date", () => {
    for (const value of [null, undefined, "", "abc"]) {
      expect(toCalendarDay(value)).toBe("");
      expect(toStoredDay(value)).toBeNull();
      expect(formatDay(value)).toBe("");
      expect(daysOverdue(value)).toBe(0);
    }
  });

  it("counts due dates from today, whatever the time of day", () => {
    expect(today()).toBe("2026-03-15");
    expect(dueDayFromToday(21)).toBe("2026-04-05");
    vi.setSystemTime(new Date(2026, 2, 15, 0, 5));
    expect(dueDayFromToday(21)).toBe("2026-04-05");
  });

  it("adds days across daylight saving, month and leap day", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("counts overdue days by calendar day", () => {
    expect(daysOverdue("2026-03-16T00:00:00.000Z")).toBe(-1);
    expect(daysOverdue("2026-03-15T00:00:00.000Z")).toBe(0);
    expect(daysOverdue("2026-03-14T00:00:00.000Z")).toBe(1);
    // an older timestamp from yesterday evening is one day overdue too
    expect(daysOverdue(new Date(2026, 2, 14, 23, 59))).toBe(1);
  });

  it("formats for display", () => {
    expect(formatDay("2026-03-05T00:00:00.000Z")).toBe("05.03.2026");
  });

  it("serializes books and rental rows", () => {
    const record = {
      id: 7,
      title: "Testbuch",
      renewalCount: 1,
      createdAt: new Date(2026, 0, 2, 12),
      updatedAt: new Date(2026, 0, 3, 12),
      rentedDate: new Date("2026-03-01T00:00:00.000Z"),
      dueDate: new Date("2026-03-10T00:00:00.000Z"),
      user: { id: 3, firstName: "Max", lastName: "Muster" },
    };
    expect(serializeBook(record)).toMatchObject({
      createdAt: "2026-01-02",
      updatedAt: "2026-01-03",
      rentedDate: "2026-03-01",
      dueDate: "2026-03-10",
    });
    expect(serializeBook({ ...record, dueDate: null }).dueDate).toBe("");
    expect(toRentalRow(record)).toEqual({
      id: 7,
      title: "Testbuch",
      firstName: "Max",
      lastName: "Muster",
      remainingDays: 5,
      dueDate: "2026-03-10",
      renewalCount: 1,
      userid: 3,
    });
  });

  it("serializes users and formats timestamps in local time", () => {
    const createdAt = new Date(2026, 0, 2, 23, 45);
    expect(formatTimestamp(createdAt)).toBe("2026-01-02 23:45");
    expect(serializeUser({ id: 3, createdAt, updatedAt: createdAt })).toEqual({
      id: 3,
      createdAt: "2026-01-02",
      updatedAt: "2026-01-02",
    });
  });

  it("fills the gaps of a rental row without user or due date", () => {
    expect(toRentalRow({ id: 8, title: null, dueDate: null })).toMatchObject({
      title: "",
      firstName: "",
      lastName: "",
      remainingDays: 0,
      dueDate: "",
      renewalCount: 0,
      userid: null,
    });
  });
});
