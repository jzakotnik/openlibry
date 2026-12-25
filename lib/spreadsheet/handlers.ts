import { prisma } from "@/entities/db";
import { getAllBooks } from "@/entities/book";
import { getAllUsers } from "@/entities/user";
import { t } from "@/lib/i18n";
import { LogEvents } from "@/lib/logEvents";
import { businessLogger, errorLogger } from "@/lib/logger";
import {
  convertDateToDayString,
  convertDayToISOString,
} from "@/lib/utils/dateutils";
import { cleanIsbn } from "@/lib/utils/isbn";
import { deleteUserImages } from "@/lib/utils/userImage";
import { xlsbookcolumns, xlsusercolumns } from "@/lib/utils/xlsColumnsMapping";
import type { NextApiRequest, NextApiResponse } from "next";
import { defaultFormat, getFormatById, type SheetTable } from "./index";

/**
 * Shared request handlers for the spreadsheet endpoints
 * (/api/export, /api/import and the legacy alias /api/excel).
 * They contain no file-format knowledge: that lives in the adapters.
 */

/** GET: export all books + users in the requested `?format=` (default xlsx). */
export async function exportHandler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const formatId = Array.isArray(req.query.format)
      ? req.query.format[0]
      : req.query.format;
    const format = formatId ? getFormatById(formatId) : defaultFormat;
    if (!format) {
      return res
        .status(400)
        .json({ data: `ERROR: unknown format "${formatId}"` });
    }
    const fileName = `openlibry_export.${format.extensions[0].slice(1)}`;

    const allUsers = await getAllUsers(prisma);
    const users = allUsers.map((u) => {
      const newUser = { ...u } as any;
      newUser.createdAt = convertDateToDayString(u.createdAt);
      newUser.updatedAt = convertDateToDayString(u.updatedAt);
      return newUser;
    });

    const allBooks = await getAllBooks(prisma);
    const books = allBooks.map((b) => {
      const newBook = { ...b } as any;
      newBook.createdAt = convertDateToDayString(b.createdAt);
      newBook.updatedAt = convertDateToDayString(b.updatedAt);
      newBook.rentedDate = b.rentedDate
        ? convertDateToDayString(b.rentedDate)
        : "";
      newBook.dueDate = b.dueDate ? convertDateToDayString(b.dueDate) : "";
      return newBook;
    });

    // Sheet names are wire-protocol identifiers — pinned to German across all
    // locales. Cypress fixtures + the import path read them by name. See
    // xlsColumnsMapping.ts for column header pinning.
    const toSheet = (
      name: string,
      columns: { key: string; header: string }[],
      items: any[],
    ): SheetTable => ({
      name,
      header: columns.map((c) => c.header),
      rows: items.map((item) =>
        Object.fromEntries(columns.map((c) => [c.header, item[c.key]])),
      ),
    });

    const file = await format.write([
      toSheet("Bücherliste", xlsbookcolumns, books),
      toSheet("Userliste", xlsusercolumns, users),
    ]);

    businessLogger.info(
      {
        event: LogEvents.REPORT_EXCEL_EXPORTED,
        bookCount: books.length,
        userCount: users.length,
        fileName,
        format: format.id,
      },
      "Spreadsheet export completed",
    );

    res.writeHead(200, {
      "Content-Type": format.mime,
      "Content-Disposition": "attachment; filename=" + fileName,
    });
    res.end(Buffer.from(file));
  } catch (error) {
    errorLogger.error(
      {
        event: LogEvents.API_ERROR,
        endpoint: "/api/export",
        method: "GET",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      },
      "Failed to export spreadsheet file",
    );
    res.status(400).json({ data: "ERROR: " + error });
  }
}

/**
 * POST: import already-parsed rows (JSON). The browser parses the uploaded
 * file with the matching adapter, so this is format-independent.
 */
export async function importHandler(req: NextApiRequest, res: NextApiResponse) {
  const importLog = [t("excelApi.logTransferStarted")];

  try {
    const importBooks = req.body.importBooks !== false;
    const importUsers = req.body.importUsers !== false;
    const dropBeforeImport = req.body.dropBeforeImport === true;

    const bookData = req.body.bookData?.slice(1) || [];
    const userData = req.body.userData?.slice(1) || [];

    businessLogger.info(
      {
        event: LogEvents.IMPORT_EXCEL_STARTED,
        importBooks,
        importUsers,
        dropBeforeImport,
        bookCount: bookData.length,
        userCount: userData.length,
      },
      "Excel import started",
    );

    // Validation
    if (!importBooks && !importUsers) {
      businessLogger.warn(
        {
          event: LogEvents.IMPORT_EXCEL_FAILED,
          reason: "No import option selected",
        },
        "Excel import rejected - no import options",
      );
      return res.status(400).json({
        data: t("excelApi.errNoOptionSelected"),
        logs: importLog,
      });
    }

    if (importBooks && bookData.length === 0) {
      businessLogger.warn(
        {
          event: LogEvents.IMPORT_EXCEL_FAILED,
          reason: "Books import enabled but no book data",
        },
        "Excel import rejected - missing book data",
      );
      return res.status(400).json({
        data: t("excelApi.errNoBookData"),
        logs: importLog,
      });
    }

    if (importUsers && userData.length === 0) {
      businessLogger.warn(
        {
          event: LogEvents.IMPORT_EXCEL_FAILED,
          reason: "Users import enabled but no user data",
        },
        "Excel import rejected - missing user data",
      );
      return res.status(400).json({
        data: t("excelApi.errNoUserData"),
        logs: importLog,
      });
    }

    importLog.push(
      t("excelApi.logImportSettings", {
        importBooks: String(importBooks),
        importUsers: String(importUsers),
        dropBeforeImport: String(dropBeforeImport),
      }),
    );
    importLog.push(
      t("excelApi.logHeaderRowsRemoved", {
        bookCount: bookData.length,
        userCount: userData.length,
      }),
    );

    businessLogger.debug(
      {
        event: LogEvents.IMPORT_EXCEL_STARTED,
        sampleBooks: bookData.slice(0, 2),
        sampleUsers: userData.slice(0, 2),
      },
      "Excel import data sample",
    );

    const transaction = [];
    let userImportedCount = 0;
    let bookImportedCount = 0;

    // Remember who exists now, to clean up photos after a "delete all" import
    const usersBeforeDrop =
      dropBeforeImport && importUsers
        ? await prisma.user.findMany({
            select: { id: true, firstName: true, lastName: true },
          })
        : [];

    // Delete operations if dropBeforeImport is true
    if (dropBeforeImport) {
      if (importBooks) {
        transaction.push(prisma.book.deleteMany({}));
        importLog.push(t("excelApi.logDropAllBooks"));
      }
      if (importUsers) {
        transaction.push(prisma.user.deleteMany({}));
        importLog.push(t("excelApi.logDropAllUsers"));
      }

      businessLogger.warn(
        {
          event: LogEvents.IMPORT_EXCEL_DROP_BEFORE,
          dropBooks: importBooks,
          dropUsers: importUsers,
        },
        "Excel import will delete existing data before import",
      );
    }

    // Import users first (foreign key constraints)
    if (importUsers && userData.length > 0) {
      userData.forEach((u: any) => {
        transaction.push(
          prisma.user.create({
            data: {
              id: u["Nummer"],
              lastName: u["Nachname"],
              firstName: u["Vorname"],
              schoolGrade: u["Klasse"],
              schoolTeacherName: u["Lehrkraft"],
              active: u["Freigeschaltet"],
            },
          }),
        );
        userImportedCount++;
      });
      importLog.push(
        t("excelApi.logUsersImporting", { count: userImportedCount }),
      );
    } else if (!importUsers) {
      importLog.push(t("excelApi.logUsersSkipped"));
    }

    // Import books after users
    if (importBooks && bookData.length > 0) {
      bookData.forEach((b: any) => {
        transaction.push(
          prisma.book.create({
            data: {
              id: b["Mediennummer"],
              rentalStatus: b["Ausleihstatus"],
              rentedDate: convertDayToISOString(b["Ausgeliehen am"]),
              dueDate: convertDayToISOString(b["Rückgabe am"]),
              renewalCount: b["Anzahl Verlängerungen"],
              title: b["Titel"],
              subtitle: b["Untertitel"],
              author: b["Autor"] || "n/a",
              topics: b["Schlagworte"] || "",
              imageLink: b["Bild"],
              isbn: cleanIsbn(b["ISBN"]?.toString()),
              editionDescription: b["Edition"],
              publisherLocation: b["Verlagsort"],
              pages: parseInt(b["Seiten"]) || 0,
              summary: b["Zusammenfassung"],
              minPlayers: b["Min Spieler"],
              publisherName: b["Verlag"],
              otherPhysicalAttributes: b["Merkmale"],
              supplierComment: b["Beschaffung"],
              publisherDate: b["Publikationsdatum"],
              physicalSize: b["Abmessungen"],
              minAge: b["Min Alter"],
              maxAge: b["Max Alter"],
              additionalMaterial: b["Material"],
              price: b["Preis"],
              externalLinks: b["Links"],
              shelf: b["Regal"],
              userId: b["Ausgeliehen von"],
            },
          }),
        );
        bookImportedCount++;
      });
      importLog.push(
        t("excelApi.logBooksImporting", { count: bookImportedCount }),
      );
    } else if (!importBooks) {
      importLog.push(t("excelApi.logBooksSkipped"));
    }

    // Execute transaction
    if (transaction.length > 0) {
      importLog.push(t("excelApi.logTransactionCreated"));
      await prisma.$transaction(transaction);
      importLog.push(t("excelApi.logTransactionDone"));

      // A photo survives only if the same person comes back under the same id
      // (e.g. re-importing an export). Otherwise it belongs to a deleted user.
      const personKey = (id: unknown, first: unknown, last: unknown) =>
        JSON.stringify([Number(id), String(first).trim(), String(last).trim()]);
      const reimported = new Set(
        userData.map((u: any) =>
          personKey(u["Nummer"], u["Vorname"], u["Nachname"]),
        ),
      );
      await deleteUserImages(
        usersBeforeDrop
          .filter(
            (u) => !reimported.has(personKey(u.id, u.firstName, u.lastName)),
          )
          .map((u) => u.id),
      );
    } else {
      importLog.push(t("excelApi.logNoData"));
    }

    businessLogger.info(
      {
        event: LogEvents.IMPORT_EXCEL_COMPLETED,
        usersImported: userImportedCount,
        booksImported: bookImportedCount,
        dropBeforeImport,
      },
      "Excel import completed successfully",
    );

    res.status(200).json({
      result: "Imported dataset",
      imported: {
        users: userImportedCount,
        books: bookImportedCount,
      },
      logs: importLog,
    });
  } catch (error) {
    errorLogger.error(
      {
        event: LogEvents.IMPORT_EXCEL_FAILED,
        endpoint: "/api/import",
        method: "POST",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      },
      "Excel import failed",
    );

    importLog.push(
      t("excelApi.logImportFailed", { error: (error as Error).toString() }),
    );
    res.status(400).json({ data: "ERROR: " + error, logs: importLog });
  }
}
