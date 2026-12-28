import { Button } from "@/components/ui/button";
import { BookType } from "@/entities/BookType";
import { t } from "@/lib/i18n";
import { Loader2, Sparkles } from "lucide-react";
import { Dispatch, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type AiTagButtonProps = {
  book: BookType;
  setBookData: Dispatch<BookType>;
};

const API = "/api/book/suggestTags";

/** Renders nothing unless an API key is configured on the server. */
export default function AiTagButton({ book, setBookData }: AiTagButtonProps) {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  // The request takes seconds: merge into the book as it is when the answer
  // arrives, so that edits made in the meantime survive.
  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(() => {
    fetch(API)
      .then((res) => res.json())
      .then((data) => setEnabled(data.enabled === true))
      .catch(() => {});
  }, []);

  if (!enabled) return null;

  const suggest = async () => {
    const { id, isbn, title, subtitle, author, summary, topics } = book;
    setLoading(true);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, subtitle, author, summary, topics }),
      });
      if (!res.ok) throw new Error();
      const { tags } = (await res.json()) as { tags: string[] };

      const current = bookRef.current;
      // the form shows another book by now
      if (current.id !== id || current.isbn !== isbn) return;

      const existing = (current.topics ?? "").split(";").filter(Boolean);
      const added = tags.filter((tag) => !existing.includes(tag));
      if (added.length === 0) {
        toast.info(t("bookEditForm.aiTagsNone"));
        return;
      }
      setBookData({ ...current, topics: [...existing, ...added].join(";") });
    } catch {
      toast.error(t("bookEditForm.aiTagsError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="mt-2"
      onClick={suggest}
      disabled={loading || !book.title?.trim()}
      data-cy="ai-suggest-tags-button"
    >
      {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {t("bookEditForm.aiSuggestTags")}
    </Button>
  );
}
