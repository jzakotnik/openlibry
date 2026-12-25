// pages/api/user/[id]/image.ts
// GET: serve the user's ID card photo, POST: upload/replace, DELETE: remove.
import { prisma } from "@/entities/db";
import { getUser } from "@/entities/user";
import {
  MAX_USER_IMAGE_BYTES,
  USER_IMAGE_HEIGHT,
  USER_IMAGE_WIDTH,
  deleteUserImage,
  getUserImageDir,
  readUserImage,
  writeUserImage,
} from "@/lib/utils/userImage";
import { LogEvents } from "@/lib/logEvents";
import { businessLogger, errorLogger } from "@/lib/logger";
import { fileTypeFromBuffer } from "file-type";
import formidable from "formidable";
import type { NextApiRequest, NextApiResponse } from "next";
import sharp from "sharp";
import { Writable } from "stream";

export const config = {
  api: {
    bodyParser: false,
    responseLimit: false,
  },
};

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function readUpload(req: NextApiRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const memoryStream = () =>
    new Writable({
      write(chunk, _enc, cb) {
        chunks.push(chunk);
        cb();
      },
    });

  await new Promise<void>((resolve, reject) => {
    let gotFile = false;
    const form = formidable({
      maxFiles: 1,
      maxFileSize: MAX_USER_IMAGE_BYTES,
      fileWriteStreamHandler: memoryStream,
    });
    form.on("file", () => {
      gotFile = true;
    });
    form.parse(req, (err) => {
      if (err) return reject(err);
      if (!gotFile) return reject(new Error("No file uploaded"));
      resolve();
    });
  });
  return Buffer.concat(chunks);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!rawId || !/^\d+$/.test(rawId)) {
    return res.status(400).json({ data: null, error: "Invalid user id" });
  }
  const userId = rawId;

  if (!getUserImageDir()) {
    errorLogger.error(
      { event: LogEvents.API_ERROR, endpoint: "/api/user/[id]/image", userId },
      "COVERIMAGE_FILESTORAGE_PATH not configured",
    );
    return res
      .status(500)
      .json({ data: null, error: "Image storage not configured" });
  }

  try {
    switch (req.method) {
      case "GET": {
        const image = await readUserImage(userId);
        if (!image) return res.status(404).json({ data: null, error: "No image" });
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Content-Length", image.length);
        // Photos are personal data: never let shared caches keep them, and
        // always revalidate so a replaced/deleted photo shows up immediately.
        res.setHeader("Cache-Control", "private, no-cache, must-revalidate");
        return res.status(200).send(image);
      }

      case "POST": {
        if (!(await getUser(prisma, Number(userId)))) {
          return res.status(404).json({ data: null, error: "User not found" });
        }
        const buffer = await readUpload(req);
        const type = await fileTypeFromBuffer(buffer);
        if (!type || !ALLOWED_TYPES.has(type.mime)) {
          return res.status(400).json({
            data: null,
            error: "Uploaded file is not a valid image",
          });
        }
        // Re-encode (strips non-image payloads, honours EXIF rotation) and
        // crop to a fixed portrait size so the card layout is predictable.
        const jpeg = await sharp(buffer)
          .rotate()
          .resize(USER_IMAGE_WIDTH, USER_IMAGE_HEIGHT, { fit: "cover" })
          .jpeg({ quality: 85 })
          .toBuffer();
        await writeUserImage(userId, jpeg);
        businessLogger.info(
          { event: LogEvents.USER_IMAGE_UPLOADED, userId, bytes: jpeg.length },
          "User image saved",
        );
        return res
          .status(200)
          .json({ data: { url: `/api/user/${userId}/image` }, error: null });
      }

      case "DELETE": {
        const removed = await deleteUserImage(userId);
        if (removed) {
          businessLogger.info(
            { event: LogEvents.USER_IMAGE_DELETED, userId },
            "User image deleted",
          );
        }
        return res.status(200).json({ data: { removed }, error: null });
      }

      default:
        res.setHeader("Allow", "GET, POST, DELETE");
        return res.status(405).json({ data: null, error: "Method not allowed" });
    }
  } catch (error) {
    // formidable tags "file too large" with the matching HTTP status
    if ((error as { httpCode?: number }).httpCode === 413) {
      return res
        .status(413)
        .json({ data: null, error: "Image is larger than 10 MB" });
    }
    errorLogger.error(
      {
        event: LogEvents.API_ERROR,
        endpoint: "/api/user/[id]/image",
        method: req.method,
        userId,
        error: error instanceof Error ? error.message : String(error),
      },
      "User image request failed",
    );
    return res.status(500).json({
      data: null,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
