import { cleanSuggestions, suggestTags } from "@/lib/ai/suggestTags";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const answer = (stop_reason: string, keywords: string[]) =>
  vi.fn().mockResolvedValue(
    Response.json({
      stop_reason,
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: JSON.stringify({ keywords }) },
      ],
    }),
  );

describe("cleanSuggestions", () => {
  it("takes over the library's spelling", () => {
    expect(cleanSuggestions(["abenteuer "], ["Abenteuer"], [])).toEqual([
      "Abenteuer",
    ]);
  });

  it("drops duplicates, the book's keywords and unusable entries", () => {
    expect(
      cleanSuggestions(["Tiere", "tiere", "Meer", "a;b", " ", 7], [], ["meer"]),
    ).toEqual(["Tiere"]);
  });

  it("returns at most five keywords", () => {
    expect(cleanSuggestions([..."abcdefg"], [], [])).toHaveLength(5);
  });
});

describe("suggestTags", () => {
  it("sends the library's keywords with the prompt", async () => {
    const fetchMock = answer("end_turn", ["Tiere"]);
    vi.stubGlobal("fetch", fetchMock);

    const tags = await suggestTags({ title: "Die Robbe", topics: [] }, [
      "Tiere",
      "Meer",
    ]);

    expect(tags).toEqual(["Tiere"]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(JSON.parse(body.messages[0].content).existingKeywords).toEqual([
      "Tiere",
      "Meer",
    ]);
  });

  it("uses the model from AI_TAGGING_MODEL", async () => {
    vi.stubEnv("AI_TAGGING_MODEL", "claude-sonnet-5-6");
    const fetchMock = answer("end_turn", []);
    vi.stubGlobal("fetch", fetchMock);

    await suggestTags({ title: "x", topics: [] }, []);

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe(
      "claude-sonnet-5-6",
    );
    vi.unstubAllEnvs();
  });

  it("uses the instructions from AI_TAGGING_PROMPT", async () => {
    vi.stubEnv("AI_TAGGING_PROMPT", "Nur Tiere.");
    const fetchMock = answer("end_turn", []);
    vi.stubGlobal("fetch", fetchMock);

    await suggestTags({ title: "x", topics: [] }, []);

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).system).toBe(
      "Nur Tiere.",
    );
    vi.unstubAllEnvs();
  });

  it("fails when the model did not finish its answer", async () => {
    vi.stubGlobal("fetch", answer("max_tokens", []));

    await expect(suggestTags({ title: "x", topics: [] }, [])).rejects.toThrow(
      "max_tokens",
    );
  });
});
