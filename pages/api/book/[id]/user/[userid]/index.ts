// pages/api/book/[id]/user/[userid]/index.ts
import { BookType } from "@/entities/BookType";
import { hasRentedBook, rentBook, returnBook } from "@/entities/book";
import type { RentalPatch } from "@/lib/utils/rentalPatch";
import { rentalEtag, rentPatch, returnPatch } from "@/lib/rentalSnapshot";
import type { NextApiRequest, NextApiResponse } from "next";

import { prisma } from "@/entities/db";
import { getRentalConfig } from "@/lib/config/rentalConfig";
import { parseIdParam } from "@/lib/utils/apiValidation";
import { LogEvents } from "@/lib/logEvents";
import { businessLogger, errorLogger } from "@/lib/logger";

type Data = {
  result: string;
  // Changed rental-list objects and the ETag they belong to (see lib/utils/rentalPatch.ts).
  patch?: RentalPatch;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Data | BookType | Array<BookType>>,
) {
  const bookId = parseIdParam(req.query.id);
  const userId = parseIdParam(req.query.userid);

  // Rent a book
  if (req.method === "POST") {
    if (!bookId || !userId) {
      errorLogger.warn(
        {
          event: LogEvents.API_ERROR,
          endpoint: "/api/book/[id]/user/[userid]",
          method: "POST",
          bookId,
          userId,
          reason: "Missing book ID or user ID",
        },
        "Rental request missing required parameters",
      );
      return res
        .status(400)
        .json({ result: "ERROR, rented book or user not specified" });
    }

    //const rentalDays = parseInt(process.env.RENTAL_DURATION_DAYS || "21", 10);
    const rentalDays = getRentalConfig().rentalDays;
    console.log("Rental config", getRentalConfig());

    try {
      const rental = await rentBook(prisma, userId, bookId, rentalDays);

      if (rental === "ERROR, book is rented") {
        businessLogger.warn(
          {
            event: LogEvents.BOOK_RENTAL_REJECTED,
            bookId,
            userId,
            reason: "Book already rented",
          },
          "Rental rejected - book not available",
        );
        return res.status(409).json({ result: rental });
      }

      if (rental === "ERROR, user is inactive") {
        businessLogger.warn(
          {
            event: LogEvents.BOOK_RENTAL_REJECTED,
            bookId,
            userId,
            reason: "User is inactive",
          },
          "Rental rejected - user is inactive",
        );
        return res.status(403).json({ result: rental });
      }

      businessLogger.info(
        {
          event: LogEvents.BOOK_RENTED,
          bookId,
          userId,
          rentalDays,
        },
        "Book rented successfully",
      );

      // The changed objects and the ETag of the new state let the rental screen
      // update without refetching the whole list.
      const patch = rentPatch(rental);
      const etag = patch ? rentalEtag() : null;
      if (etag) res.setHeader("ETag", etag);
      // .end() instead of .json(): Next's json() replaces a custom ETag with its own.
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.status(200).end(
        JSON.stringify({
          result: JSON.stringify(rental),
          patch: etag ? patch : undefined,
        }),
      );
    } catch (error) {
      errorLogger.error(
        {
          event: LogEvents.DB_ERROR,
          endpoint: "/api/book/[id]/user/[userid]",
          method: "POST",
          bookId,
          userId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        "Failed to rent book",
      );
      res.status(500).json({ result: "ERROR: " + error });
    }
    return;
  }

  // Return a book
  if (req.method === "DELETE") {
    if (!bookId || !userId) {
      errorLogger.warn(
        {
          event: LogEvents.API_ERROR,
          endpoint: "/api/book/[id]/user/[userid]",
          method: "DELETE",
          bookId,
          userId,
          reason: "Missing book ID or user ID",
        },
        "Return request missing required parameters",
      );
      return res
        .status(400)
        .json({ result: "ERROR, book or user not specified" });
    }

    try {
      const hasRented = await hasRentedBook(prisma, bookId, userId);

      if (!hasRented) {
        businessLogger.warn(
          {
            event: LogEvents.BOOK_RENTAL_REJECTED,
            bookId,
            userId,
            reason: "User does not have this book rented",
          },
          "Return rejected - book not rented by this user",
        );
        return res
          .status(400)
          .json({ result: "ERROR, this user does not have this book" });
      }

      const result = await returnBook(prisma, bookId);

      businessLogger.info(
        {
          event: LogEvents.BOOK_RETURNED,
          bookId,
          userId,
        },
        "Book returned successfully",
      );

      const patch = returnPatch(result);
      const etag = patch ? rentalEtag() : null;
      if (etag) res.setHeader("ETag", etag);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.status(200).end(
        JSON.stringify({
          result: JSON.stringify(result),
          patch: etag ? patch : undefined,
        }),
      );
    } catch (error) {
      errorLogger.error(
        {
          event: LogEvents.DB_ERROR,
          endpoint: "/api/book/[id]/user/[userid]",
          method: "DELETE",
          bookId,
          userId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        },
        "Failed to return book",
      );
      res.status(500).json({ result: "ERROR: " + error });
    }
    return;
  }

  res.status(405).json({ result: `${req.method} Not Allowed` });
}
