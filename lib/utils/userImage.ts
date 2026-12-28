import { LogEvents } from "@/lib/logEvents";
import { errorLogger } from "@/lib/logger";
import { resolveCustomPath } from "@/lib/utils/customPath";
import { promises as fs } from "fs";
import path from "path";

// Portrait photos for user ID cards live in a "userimages" subfolder of the
// cover image storage, named <userId>.jpg (same convention as book covers).

export const USER_IMAGE_WIDTH = 300;
export const USER_IMAGE_HEIGHT = 400;
// Must stay below proxyClientMaxBodySize in next.config.js.
export const MAX_USER_IMAGE_BYTES = 10 * 1024 * 1024;

export function getUserImageDir(): string | null {
  const base = process.env.COVERIMAGE_FILESTORAGE_PATH;
  return base ? path.join(base, "userimages") : null;
}

/** Path of the photo for a user id, or null if storage is unconfigured. */
export function getUserImagePath(userId: number | string): string | null {
  const dir = getUserImageDir();
  // Numeric ids only: no path separators can reach the filesystem.
  if (!dir || !/^\d+$/.test(String(userId))) return null;
  return path.join(dir, `${userId}.jpg`);
}

/** Ids of all users who have a photo, read with a single directory listing. */
export async function listUserImageIds(): Promise<number[]> {
  const dir = getUserImageDir();
  if (!dir) return [];
  try {
    const files = await fs.readdir(dir);
    return files.flatMap((f) => {
      const match = /^(\d+)\.jpg$/.exec(f);
      return match ? [Number(match[1])] : [];
    });
  } catch {
    return []; // the folder only exists after the first upload
  }
}

export async function readUserImage(
  userId: number | string,
): Promise<Buffer | null> {
  const p = getUserImagePath(userId);
  if (!p) return null;
  try {
    return await fs.readFile(p);
  } catch {
    return null;
  }
}

export async function writeUserImage(
  userId: number | string,
  jpeg: Buffer,
): Promise<void> {
  const p = getUserImagePath(userId);
  if (!p) throw new Error("User image storage not configured");
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, jpeg);
}

/** Removes the photo; returns false if there was none. */
export async function deleteUserImage(
  userId: number | string,
): Promise<boolean> {
  const p = getUserImagePath(userId);
  if (!p) return false;
  try {
    await fs.unlink(p);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw e;
  }
}

/**
 * Removes the photos of deleted users. Photos are personal data, so every code
 * path that deletes users must call this. Best effort: a leftover file is
 * logged but must not fail the deletion, which has already happened.
 */
export async function deleteUserImages(
  userIds: Array<number | string>,
): Promise<void> {
  for (const userId of userIds) {
    try {
      await deleteUserImage(userId);
    } catch (e) {
      errorLogger.warn(
        { event: LogEvents.API_ERROR, userId, error: String(e) },
        "Could not delete user image",
      );
    }
  }
}

/**
 * Portrait printed on the card when a user has no photo: a reading mouse.
 * A school can replace it with its own database/custom/userimage-default.jpg.
 */
export function getDefaultUserImage(): Promise<Buffer> {
  return fs.readFile(resolveCustomPath("userimage-default.jpg"));
}
