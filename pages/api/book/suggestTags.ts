import { prisma } from "@/entities/db";
import { isAiTaggingEnabled, suggestTags } from "@/lib/ai/suggestTags";
import { LogEvents } from "@/lib/logEvents";
import { errorLogger } from "@/lib/logger";
import { getUniqueTopics } from "@/lib/utils/getUniqueTopics";
import type { NextApiRequest, NextApiResponse } from "next";

const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;

/**
 * GET: is AI tagging configured? POST: keyword suggestions for one book.
 * Auth-gated by proxy.ts.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method === "GET") {
    return res.status(200).json({ enabled: isAiTaggingEnabled() });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).end(`${req.method} Not Allowed`);
  }
  if (!isAiTaggingEnabled()) {
    return res.status(404).json({ result: "AI tagging is not configured" });
  }

  const title = text(req.body?.title)?.trim();
  if (!title) {
    return res.status(400).json({ result: "A title is required" });
  }

  try {
    const tags = await suggestTags(
      {
        title,
        subtitle: text(req.body.subtitle),
        author: text(req.body.author),
        summary: text(req.body.summary),
        topics: (text(req.body.topics) ?? "")
          .split(";")
          .map((t) => t.trim())
          .filter(Boolean),
      },
      await getUniqueTopics(prisma),
    );
    return res.status(200).json({ tags });
  } catch (error) {
    errorLogger.error(
      {
        event: LogEvents.API_ERROR,
        endpoint: "/api/book/suggestTags",
        error: error instanceof Error ? error.message : String(error),
      },
      "AI tag suggestion failed",
    );
    return res.status(502).json({ result: "AI tag suggestion failed" });
  }
}
