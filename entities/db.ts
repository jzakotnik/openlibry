// @/entities/db.ts (or wherever your prisma client is defined)
import { LogEvents } from "@/lib/logEvents";
import { businessLogger, errorLogger } from "@/lib/logger";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@prisma/client";
import Database from "better-sqlite3";
const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL! });

declare global {
  var prisma: PrismaClient | undefined;
  var dbVersionConnection: Database.Database | undefined;
}

export const prisma = global.prisma || new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}

// Force reconnection - useful for tests
export async function reconnectPrisma() {
  try {
    await prisma.$disconnect();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await prisma.$connect();
    businessLogger.info(
      {
        event: LogEvents.DB_RECONNECTED,
      },
      "Prisma reconnected"
    );
  } catch (error) {
    errorLogger.error(
      {
        event: LogEvents.DB_ERROR,
        operation: "reconnectPrisma",
        error: error instanceof Error ? error.message : String(error),
      },
      "Error reconnecting Prisma"
    );
    throw error;
  }
}

// A cheap "has the database changed?" signal. `PRAGMA data_version` changes
// whenever ANOTHER connection commits. Prisma's own connection never sees its
// own writes through it, so this uses a separate read-only connection: writes
// made through Prisma and by other processes (sqlite-web, import scripts) all
// count as changes, without touching any write route. It costs a few
// microseconds, so it can be asked on every poll.
function getVersionConnection(): Database.Database | null {
  if (global.dbVersionConnection) return global.dbVersionConnection;

  const url = process.env.DATABASE_URL;
  if (!url?.startsWith("file:")) return null;

  try {
    // Same path handling as the Prisma adapter: relative to the working dir.
    const file = url.slice("file:".length).split("?")[0];
    global.dbVersionConnection = new Database(file, {
      readonly: true,
      fileMustExist: true,
    });
    return global.dbVersionConnection;
  } catch {
    return null;
  }
}

/**
 * Returns a number that differs whenever the database was written to since
 * the last call, or null if it cannot be determined (not a SQLite file,
 * file missing). Callers must then behave as if there were no caching.
 */
export function getDbVersion(): number | null {
  const db = getVersionConnection();
  if (!db) return null;

  try {
    return db.pragma("data_version", { simple: true }) as number;
  } catch {
    db.close();
    global.dbVersionConnection = undefined;
    return null;
  }
}
