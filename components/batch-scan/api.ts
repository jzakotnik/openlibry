import { BookType } from "@/entities/BookType";

export const checkCoverExists = async (
  isbn: string,
): Promise<{ exists: boolean; blob?: Blob; source?: string }> => {
  try {
    const response = await fetch(`/api/book/fetchCover?isbn=${isbn}`);
    if (!response.ok) return { exists: false };
    const blob = await response.blob();
    const source = response.headers.get("X-Cover-Source") || "unknown";
    return { exists: true, blob, source };
  } catch {
    return { exists: false };
  }
};

export const fetchBookDataByIsbn = async (
  isbn: string,
): Promise<Partial<BookType> | null> => {
  const cleanedIsbn = isbn.replace(/\D/g, "");
  if (!cleanedIsbn) return null;
  try {
    const response = await fetch(
      `/api/book/FillBookByIsbn?isbn=${cleanedIsbn}`,
    );
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
};

export const uploadCover = async (
  bookId: number,
  coverBlob: Blob,
): Promise<boolean> => {
  try {
    const formData = new FormData();
    formData.set("cover", coverBlob, "cover.jpg");
    const response = await fetch(`/api/book/cover/${bookId}`, {
      method: "POST",
      body: formData,
    });
    return response.ok;
  } catch {
    return false;
  }
};

const SUGGEST_TAGS_API = "/api/book/suggestTags";

export const fetchAiTaggingEnabled = async (): Promise<boolean> => {
  try {
    const response = await fetch(SUGGEST_TAGS_API);
    return (await response.json()).enabled === true;
  } catch {
    return false;
  }
};

/** Keywords the book does not have yet, or null if the request failed. */
export const fetchAiTags = async (
  book: Partial<BookType>,
): Promise<string[] | null> => {
  const { title, subtitle, author, summary, topics } = book;
  try {
    const response = await fetch(SUGGEST_TAGS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, subtitle, author, summary, topics }),
    });
    if (!response.ok) return null;
    return (await response.json()).tags;
  } catch {
    return null;
  }
};
