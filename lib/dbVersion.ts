import { randomUUID } from "crypto";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * Cheap "has the database changed?" signal for endpoints that are polled.
 *
 * SQLite's `PRAGMA data_version` returns a number that differs between two
 * calls on the same connection whenever *another* connection committed in the
 * meantime. We keep one separate, never-writing connection open just for this,
 * so every commit made through Prisma - and also edits made by external tools
 * such as sqlite-web or import scripts - shows up as a changed value. Asking
 * costs microseconds and reads no table.
 *
 * `getDbVersion()` turns that into an opaque string that changes whenever the
 * database changed, the database file was replaced, or the server restarted.
 * It returns `null` when the signal is not available (e.g. DATABASE_URL does
 * not point to a readable file); callers must then skip any caching.
 */

type Watcher = {
  db: Database.Database;
  file: string;
  ino: number;
  lastDataVersion: number;
};

type State = {
  bootId: string;
  counter: number;
  watcher: Watcher | null;
  retryAfter: number;
};

// Same pattern as the Prisma client in entities/db.ts: survive dev hot reloads
// without leaking one connection per reload.
declare global {
  var __openlibryDbVersion: State | undefined;
}

const state: State = (globalThis.__openlibryDbVersion ??= {
  bootId: randomUUID().slice(0, 8),
  counter: 0,
  watcher: null,
  retryAfter: 0,
});

// Do not hammer a missing/unreadable file on every request.
const RETRY_DELAY_MS = 30_000;

/** Resolve the database file from DATABASE_URL ("file:./x.db?foo=bar"). */
export function resolveDbFile(
  url: string | undefined = process.env.DATABASE_URL,
): string | null {
  if (!url || !url.startsWith("file:")) return null;
  const withoutQuery = url.slice("file:".length).split("?")[0];
  if (!withoutQuery || withoutQuery === ":memory:") return null;
  return path.resolve(process.cwd(), withoutQuery);
}

function openWatcher(file: string, ino: number): Watcher {
  let db: Database.Database;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
  } catch {
    // Some setups cannot open a WAL database read-only (no -shm yet and a
    // read-only directory). A normal handle that never writes is equivalent.
    db = new Database(file, { fileMustExist: true });
  }
  const lastDataVersion = db.pragma("data_version", { simple: true }) as number;
  return { db, file, ino, lastDataVersion };
}

function closeWatcher() {
  try {
    state.watcher?.db.close();
  } catch {
    // ignore - we are discarding it anyway
  }
  state.watcher = null;
}

/**
 * Opaque version of the database content. Same value => nothing was committed
 * since the last call (and the server did not restart).
 */
export function getDbVersion(): string | null {
  const file = resolveDbFile();
  if (!file) return null;

  try {
    const ino = fs.statSync(file).ino;

    // The file was replaced (restore from backup, re-import): the old handle
    // still points at the deleted file, so reopen and treat it as a change.
    if (
      state.watcher &&
      (state.watcher.file !== file || state.watcher.ino !== ino)
    ) {
      closeWatcher();
      state.counter++;
    }

    if (!state.watcher) {
      if (Date.now() < state.retryAfter) return null;
      state.watcher = openWatcher(file, ino);
      state.counter++;
      return `${state.bootId}.${state.counter}`;
    }

    const current = state.watcher.db.pragma("data_version", {
      simple: true,
    }) as number;
    if (current !== state.watcher.lastDataVersion) {
      state.watcher.lastDataVersion = current;
      state.counter++;
    }
    return `${state.bootId}.${state.counter}`;
  } catch {
    closeWatcher();
    state.retryAfter = Date.now() + RETRY_DELAY_MS;
    return null;
  }
}

/**
 * True if an `If-None-Match` request header matches `etag`. Uses weak
 * comparison, so a proxy that adds or strips the `W/` prefix does not break it.
 */
export function matchesIfNoneMatch(
  header: string | string[] | undefined,
  etag: string,
): boolean {
  if (!header) return false;
  const strip = (v: string) => v.trim().replace(/^W\//, "");
  const wanted = strip(etag);
  const raw = Array.isArray(header) ? header.join(",") : header;
  return raw.split(",").some((candidate) => {
    const c = strip(candidate);
    return c === "*" || c === wanted;
  });
}
