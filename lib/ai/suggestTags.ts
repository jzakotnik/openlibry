import { LOCALE } from "@/lib/i18n";

/**
 * Optional AI keyword suggestions. The feature is off unless ANTHROPIC_API_KEY
 * is set. Only bibliographic data and the library's keywords leave the server.
 */

export const MAX_SUGGESTIONS = 5;

const API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = 30_000;

export type BookForTagging = {
  title: string;
  subtitle?: string;
  author?: string;
  summary?: string;
  /** Keywords the book already has. */
  topics: string[];
};

export function isAiTaggingEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

/** The instructions for the model. AI_TAGGING_PROMPT replaces them. */
function buildSystemPrompt(): string {
  const custom = process.env.AI_TAGGING_PROMPT?.trim();
  if (custom) return custom;

  const language = LOCALE === "en" ? "English" : "German";
  return [
    "You assign keywords to books in a school library.",
    `Suggest at most ${MAX_SUGGESTIONS} keywords that fit the book. Fewer is fine.`,
    "Use the library's existing keywords, spelled exactly as given, wherever they fit.",
    `Only invent a new keyword if no existing one fits. New keywords are short and in ${language}.`,
    "Do not repeat keywords the book already has.",
  ].join("\n");
}

/**
 * Takes over the library's spelling, drops duplicates and keywords the book
 * already has, and enforces the limit.
 */
export function cleanSuggestions(
  suggested: unknown[],
  libraryTopics: string[],
  bookTopics: string[],
): string[] {
  const spelling = new Map(libraryTopics.map((t) => [t.toLowerCase(), t]));
  const seen = new Set(bookTopics.map((t) => t.toLowerCase()));
  const result: string[] = [];

  for (const entry of suggested) {
    if (typeof entry !== "string") continue;
    const topic = entry.trim();
    const key = topic.toLowerCase();
    // ";" separates keywords in the database
    if (!topic || topic.includes(";") || seen.has(key)) continue;
    seen.add(key);
    result.push(spelling.get(key) ?? topic);
  }

  return result.slice(0, MAX_SUGGESTIONS);
}

export async function suggestTags(
  book: BookForTagging,
  libraryTopics: string[],
): Promise<string[]> {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2026-10-21",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: process.env.AI_TAGGING_MODEL || DEFAULT_MODEL,
      // includes the tokens the model spends on thinking
      max_tokens: 4000,
      system: buildSystemPrompt(),
      messages: [
        {
          role: "user",
          content: JSON.stringify({ existingKeywords: libraryTopics, book }),
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              keywords: { type: "array", items: { type: "string" } },
            },
            required: ["keywords"],
            additionalProperties: false,
          },
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Anthropic API ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  }

  const data = await response.json();
  // anything else (refusal, max_tokens, ...) has no usable answer
  if (data.stop_reason !== "end_turn") {
    throw new Error(`Anthropic API stopped with ${data.stop_reason}`);
  }

  const text = data.content.find(
    (block: { type: string }) => block.type === "text",
  )?.text;
  const { keywords } = JSON.parse(text);

  return cleanSuggestions(keywords, libraryTopics, book.topics);
}
