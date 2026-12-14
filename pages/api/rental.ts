import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getAllBooks, getRentedBooksWithUsers } from "@/entities/book";
import { prisma } from "@/entities/db";
import { getAllUsers } from "@/entities/user";
import { getDbVersion, matchesIfNoneMatch } from "@/lib/dbVersion";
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

// Server-side snapshot of the serialized response. The rental screens poll this
// endpoint every second, and building it means loading and serializing all
// users, books and rentals. It only has to be rebuilt when the database changed
// (see lib/dbVersion.ts), so the finished JSON is kept in memory per version,
// and concurrent requests for the same version share a single build.
let cached: { etag: string; body: string } | null = null;
let inflight: { etag: string; promise: Promise<string | null> } | null =
  null;

// remainingDays is derived from "now" (whole days, truncated), so it can change
// without any database change. Rebuild at least once per minute.
const TIME_BUCKET_MS = 60_000;

async function buildPayload(): Promise<string | null> {
  //get all the users
  const users = await getAllUsers(prisma);
  const convertedUsers = users.map(replaceUserDateString);
  if (!users) {
    return null;
  }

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

async function getPayload(etag: string | null): Promise<string | null> {
  // No version signal (e.g. DATABASE_URL is not a readable file): no caching.
  if (!etag) return buildPayload();

  if (cached && cached.etag === etag) return cached.body;
  if (inflight && inflight.etag === etag) return inflight.promise;

  const promise = buildPayload().then((body) => {
    if (body !== null && inflight?.promise === promise) {
      cached = { etag, body };
    }
    return body;
  });
  inflight = { etag, promise };
  try {
    return await promise;
  } finally {
    if (inflight?.promise === promise) inflight = null;
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Data | Error>,
) {
  if (req.method !== "GET") {
    res.status(405).end(`${req.method} Not Allowed`);
    return;
  }

  try {
    // The version is read BEFORE the queries run: if a write lands while the
    // snapshot is being built, the snapshot is at worst newer than its label,
    // and the next request sees the new version and rebuilds.
    const dbVersion = getDbVersion();
    const etag = dbVersion
      ? `W/"${dbVersion}-${Math.floor(Date.now() / TIME_BUCKET_MS)}"`
      : null;

    // Never let a browser or proxy reuse the response without asking us.
    res.setHeader("Cache-Control", "private, no-cache");

    if (etag) {
      res.setHeader("ETag", etag);
      if (matchesIfNoneMatch(req.headers["if-none-match"], etag)) {
        // Nothing changed: no queries, no body.
        // Nothing changed: no queries, no body. Do not return the response
        // object, Next.js warns about handlers that return a value.
        res.status(304).end();
        return;
      }
    }

    const body = await getPayload(etag);
    if (body === null) {
      res.status(400).json({ result: "ERROR: User not found" });
      return;
    }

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
