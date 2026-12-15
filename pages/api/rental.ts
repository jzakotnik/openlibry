import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getAllBooks, getRentedBooksWithUsers } from "@/entities/book";
import { prisma } from "@/entities/db";
import { getAllUsers } from "@/entities/user";
import { matchesIfNoneMatch } from "@/lib/dbVersion";
import { LogEvents } from "@/lib/logEvents";
import { errorLogger } from "@/lib/logger";
import {
  mapBook,
  mapRental,
  mapUser,
  rentalEtag,
} from "@/lib/rentalSnapshot";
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

async function buildPayload(): Promise<string | null> {
  //get all the users
  const users = await getAllUsers(prisma);
  const convertedUsers = users.map(mapUser);
  if (!users) {
    return null;
  }

  //get all the books
  const allBooks = await getAllBooks(prisma);
  const books = allBooks.map(mapBook);

  //calculate the rental information
  const allRentals = await getRentedBooksWithUsers(prisma);
  const rentals = allRentals.map((r: any) => mapRental(r, r.user));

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
    return res.status(405).end(`${req.method} Not Allowed`);
  }

  try {
    // The version is read BEFORE the queries run: if a write lands while the
    // snapshot is being built, the snapshot is at worst newer than its label,
    // and the next request sees the new version and rebuilds.
    const etag = rentalEtag();

    // Never let a browser or proxy reuse the response without asking us.
    res.setHeader("Cache-Control", "private, no-cache");

    if (etag) {
      res.setHeader("ETag", etag);
      if (matchesIfNoneMatch(req.headers["if-none-match"], etag)) {
        // Nothing changed: no queries, no body.
        return res.status(304).end();
      }
    }

    const body = await getPayload(etag);
    if (body === null) {
      return res.status(400).json({ result: "ERROR: User not found" });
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
