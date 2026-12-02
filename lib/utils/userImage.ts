import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";

// Portrait photos for user ID cards live in a "userimages" subfolder of the
// cover image storage, named <userId>.jpg (same convention as book covers).

export const USER_IMAGE_WIDTH = 300;
export const USER_IMAGE_HEIGHT = 400;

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

// Neutral silhouette (no gender) printed on the card when a user has no photo.
const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${USER_IMAGE_WIDTH}" height="${USER_IMAGE_HEIGHT}" viewBox="0 0 300 400">
  <rect width="300" height="400" fill="#e5e7eb"/>
  <circle cx="150" cy="150" r="62" fill="#9ca3af"/>
  <path d="M40 400 C40 290 90 244 150 244 C210 244 260 290 260 400 Z" fill="#9ca3af"/>
</svg>`;

let defaultImage: Promise<Buffer> | null = null;

/** Placeholder portrait as JPEG, rendered once and cached. */
export function getDefaultUserImage(): Promise<Buffer> {
  if (!defaultImage) {
    defaultImage = sharp(Buffer.from(DEFAULT_SVG))
      .jpeg({ quality: 85 })
      .toBuffer();
  }
  return defaultImage;
}
