import Database from "better-sqlite3";

// A cheap "has the database changed?" signal for the SQLite file behind
// DATABASE_URL. `PRAGMA data_version` changes whenever ANOTHER connection
// commits, so it also sees writes made through Prisma and by other processes
// (sqlite-web, import scripts), without touching any write route. It costs a
// few microseconds, so it can be asked on every poll.

declare global {
  var dbVersionConnection: Database.Database | undefined;
}

function getConnection(): Database.Database | null {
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
  const db = getConnection();
  if (!db) return null;

  try {
    return db.pragma("data_version", { simple: true }) as number;
  } catch {
    db.close();
    global.dbVersionConnection = undefined;
    return null;
  }
}
