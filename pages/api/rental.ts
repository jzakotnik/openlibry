import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getAllBooks, getRentedBooksWithUsers } from "@/entities/book";
import { prisma } from "@/entities/db";
import { getAllUsers } from "@/entities/user";
import { getDbVersion } from "@/lib/dbVersion";
import { LogEvents } from "@/lib/logEvents";
import { errorLogger } from "@/lib/logger";
import {
  convertDateToDayString,
  replaceUserDateString,
} from "@/lib/utils/dateutils";
import dayjs from "dayjs";
import type { NextApiRequest, NextApiResponse } from "next";

type Data = {
  users: Array<UserType>;
  books: Array<BookType>;
  rentals: Array<RentalsUserType>;
};

type Error = {
  result: string;
};

// The rental summary is the same for every poll until the database changes.
// Keep the serialized answer per database version (and per minute, because
// remainingDays depends on "now"), so an unchanged poll costs no queries and
// parallel polls after a change share one build.
let cache: { etag: string; body: Promise<string> } | null = null;

async function buildRentalJson(): Promise<string> {
  //get all the users
  const users = await getAllUsers(prisma);
  const convertedUsers = users.map(replaceUserDateString);

  //get all the books
  const allBooks = await getAllBooks(prisma);
  const books = allBooks.map((b) => {
    const newBook = { ...b } as any; //define a better type there with conversion of Date to string
    newBook.createdAt = convertDateToDayString(b.createdAt);
    newBook.updatedAt = convertDateToDayString(b.updatedAt);
    newBook.rentedDate = b.rentedDate
      ? convertDateToDayString(b.rentedDate)
      : "";
    newBook.dueDate = b.dueDate ? convertDateToDayString(b.dueDate) : "";
    return newBook;
  });

  //calculate the rental information
  const allRentals = await getRentedBooksWithUsers(prisma);
  const rentals = allRentals.map((r: any) => {
    //calculate remaining days for the rental
    const due = dayjs(r.dueDate);
    const today = dayjs();
    const diff = today.diff(due, "days");
    return {
      id: r.id,
      title: r.title,
      lastName: r.user?.lastName,
      firstName: r.user?.firstName,
      remainingDays: diff,
      dueDate: convertDateToDayString(due.toDate()),
      renewalCount: r.renewalCount,
      userid: r.user?.id,
    };
  });

  return JSON.stringify({
    users: convertedUsers,
    rentals: rentals,
    books: books,
  });
}

function getRentalJson(etag: string | null): Promise<string> {
  if (!etag) return buildRentalJson();

  if (cache?.etag !== etag) {
    const entry = { etag, body: buildRentalJson() };
    entry.body.catch(() => {
      if (cache === entry) cache = null; // do not keep a failed build
    });
    cache = entry;
  }
  return cache.body;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Data | Error>,
) {
  if (req.method !== "GET") {
    return res.status(405).end(`${req.method} Not Allowed`);
  }

  try {
    // null: the database version is unknown, so do not cache at all.
    const version = getDbVersion();
    const etag =
      version === null
        ? null
        : `W/"${version}-${Math.floor(Date.now() / 60_000)}"`;

    // no-cache: the browser may keep a copy but must ask us before using it,
    // so fetch() hands the old body to the page when we answer 304.
    res.setHeader("Cache-Control", "private, no-cache");

    if (etag) {
      res.setHeader("ETag", etag);
      if (req.headers["if-none-match"] === etag) {
        return res.status(304).end();
      }
    }

    const body = await getRentalJson(etag);

    // res.json() would replace our ETag, so send the serialized string.
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).end(body);
  } catch (error) {
    errorLogger.error(
      {
        event: LogEvents.API_ERROR,
        endpoint: "/api/rental",
        method: "GET",
        error: error instanceof Error ? error.message : String(error),
      },
      "Error fetching rental summary data",
    );
    res.status(400).json({ result: "ERROR: " + error });
  }
}
