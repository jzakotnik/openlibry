import { createReadStream, statSync } from "fs";
import type { NextApiRequest, NextApiResponse } from "next";

import { resolveCustomPath } from "@/lib/utils/customPath";

// Pictures a school can replace by placing a file in its custom folder,
// without rebuilding the app. A fixed list: the name never comes from the URL.
const SLOTS: Record<string, { own: string; fallback?: string }> = {
  login: { own: "login.jpg" },
  splash: { own: "splash.jpg", fallback: "splashbanner.jpg" },
};

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).end(`${req.method} Not Allowed`);
  }

  const name = String(req.query.slot);
  const slot = Object.hasOwn(SLOTS, name) ? SLOTS[name] : undefined;
  if (!slot) return res.status(404).end();

  let file = resolveCustomPath(slot.own);
  let stat = statSync(file, { throwIfNoEntry: false });
  if (!stat && slot.fallback) {
    file = resolveCustomPath(slot.fallback);
    stat = statSync(file, { throwIfNoEntry: false });
  }
  if (!stat) return res.status(404).end();

  const etag = `"${stat.mtimeMs}-${stat.size}"`;
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("ETag", etag);
  if (req.headers["if-none-match"] === etag) return res.status(304).end();

  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Content-Length", stat.size);
  createReadStream(file).pipe(res);
}
