import { BookType } from "@/entities/BookType";
import { getBook } from "@/entities/book";
import { prisma } from "@/entities/db";
import { parseIdParam } from "@/lib/utils/apiValidation";
import { findAntolinByIsbn } from "@/lib/utils/antolinIndex";
import type { NextApiRequest, NextApiResponse } from "next";

export default async function handle(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  switch (req.method) {
    case "GET":
      try {
        const bookid = parseIdParam(req.query.bookid);
        if (bookid === null) {
          return res.status(400).json({ data: "ERROR: Invalid book ID" });
        }
        //retrieve the book in our database for this ID
        const book = (await getBook(prisma, bookid)) as BookType | null;
        if (!book) {
          return res.status(404).json({ data: "ERROR: Book not found" });
        }

        const match = await findAntolinByIsbn(book.isbn);
        res.status(200).json({
          listed: match !== null,
          grade: match?.grade ?? "",
        });
      } catch (error) {
        console.log(error);
        res.status(500).json({ data: "ERROR: Antolin search failed" });
      }
      break;

    default:
      res.status(405).end(`${req.method} Not Allowed`);
      break;
  }
}
