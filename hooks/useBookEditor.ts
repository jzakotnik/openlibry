import { AntolinResultType } from "@/entities/AntolinResultsType";
import { BookType } from "@/entities/BookType";
import { t } from "@/lib/i18n";
import { uploadCoverBlob } from "@/lib/utils/coverutils";
import { today, toStoredDay } from "@/lib/utils/dateutils";
import { useRouter } from "next/router";
import {
  UnsavedChangesGuard,
  useUnsavedChangesGuard,
} from "./useUnsavedChangesGuard";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CoverData {
  blob: Blob;
  previewUrl: string;
}

type BookEditorMode =
  | {
      kind: "new";
      initialIsbn?: string;
      /** Copyable fields from a source book, used to prefill the form when duplicating an entry. */
      initialBookData?: Partial<BookType>;
      /** If set, the existing cover image for this book id is fetched and staged for upload. */
      copyCoverFromId?: number;
    }
  | { kind: "edit"; book: BookType };

/**
 * Everything the BookEditForm (and the thin page wrapper) needs.
 */
export interface UseBookEditorReturn {
  bookData: BookType;
  setBookData: React.Dispatch<React.SetStateAction<BookType>>;
  isSaving: boolean;
  antolinResults: AntolinResultType | null;
  leaveGuard: UnsavedChangesGuard;

  handleSave: () => Promise<void>;
  handleDelete: () => Promise<void>;
  handleReturnBook: (userid: number) => Promise<void>;
  handleCancel: () => void;

  // New-book-specific cover & autofill state
  coverPreviewUrl?: string;
  autofillAttempted: boolean;
  isAutoFilling: boolean;
  handleAutoFill: (isbn: string) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function fetchCoverFromApi(
  isbn: string,
): Promise<{ exists: boolean; blob?: Blob; source?: string }> {
  try {
    const response = await fetch(`/api/book/fetchCover?isbn=${isbn}`);
    if (!response.ok) return { exists: false };
    const blob = await response.blob();
    const source = response.headers.get("X-Cover-Source") || "unknown";
    return { exists: true, blob, source };
  } catch {
    return { exists: false };
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useBookEditor(mode: BookEditorMode): UseBookEditorReturn {
  const router = useRouter();

  // --- Book data state ---------------------------------------------------

  const isNew = mode.kind === "new";
  const bookId = mode.kind === "edit" ? mode.book.id : undefined;

  const [bookData, setBookData] = useState<BookType>(() => {
    if (mode.kind === "edit") return mode.book;
    return {
      title: "",
      subtitle: "",
      author: "",
      renewalCount: 0,
      rentalStatus: "available",
      topics: "",
      rentedDate: toStoredDay(today())!,
      dueDate: toStoredDay(today())!,
      isbn: mode.initialIsbn || "",
      // Copied fields (title, author, isbn, ...) win over the defaults
      // above, but rental state stays fresh for the new physical copy.
      ...mode.initialBookData,
    };
  });

  // Keep local state in sync when the SSR prop changes (edit mode only)
  useEffect(() => {
    if (mode.kind === "edit") {
      setBookData(mode.book);
    }
  }, [mode.kind === "edit" ? mode.book : null]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Saving state ------------------------------------------------------

  const [isSaving, setIsSaving] = useState(false);

  // --- Unsaved changes guard (edit mode only) ---------------------------

  const isDirty =
    mode.kind === "edit" &&
    JSON.stringify(bookData) !== JSON.stringify(mode.book);
  const leaveGuard = useUnsavedChangesGuard(isDirty);
  const { allowNavigation } = leaveGuard;

  // --- Antolin (edit mode only) ------------------------------------------

  const [antolinResults, setAntolinResults] =
    useState<AntolinResultType | null>(null);

  useEffect(() => {
    setAntolinResults(null);
    // Without an ISBN there is nothing to match against.
    if (mode.kind !== "edit" || !mode.book.id || !mode.book.isbn) return;

    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(`/api/antolin/${mode.book.id}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
        });
        if (!res.ok) {
          console.error("ERROR while getting Antolin Data", res.statusText);
          return;
        }
        const antolin = await res.json();
        setAntolinResults(antolin as AntolinResultType);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Antolin fetch failed", err);
        }
      }
    })();

    return () => controller.abort();
  }, [
    mode.kind === "edit" ? mode.book.id : null,
    mode.kind === "edit" ? mode.book.isbn : null,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Cover state (new-book mode) ----------------------------------------

  const [coverData, setCoverData] = useState<CoverData | null>(null);
  const [autofillAttempted, setAutofillAttempted] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const coverPreviewUrlRef = useRef<string | null>(null);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (coverPreviewUrlRef.current) {
        URL.revokeObjectURL(coverPreviewUrlRef.current);
      }
    };
  }, []);

  // --- Copy cover from source book (new-book copy mode) -------------------

  useEffect(() => {
    if (mode.kind !== "new" || !mode.copyCoverFromId) return;

    const controller = new AbortController();
    const sourceId = mode.copyCoverFromId;

    (async () => {
      try {
        const res = await fetch(`/api/images/${sourceId}`, {
          signal: controller.signal,
        });
        if (!res.ok) return; // source book has no cover — nothing to copy
        const blob = await res.blob();
        setCoverPreview(blob);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Failed to copy cover from source book", err);
        }
      }
    })();

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode.kind === "new" ? mode.copyCoverFromId : undefined]);

  // --- Autofill (new-book mode) -------------------------------------------

  const handleAutoFill = useCallback(async (isbn: string) => {
    if (!isbn) {
      toast.info(t("bookEditForm.toastEnterIsbn"));
      return;
    }

    const cleanedIsbn = isbn.replace(/[^0-9X]/gi, "");
    if (!cleanedIsbn) {
      toast.info(t("bookEditForm.toastIsbnInvalid"));
      return;
    }

    setIsAutoFilling(true);

    try {
      const [bookResponse, coverResult] = await Promise.all([
        fetch(`/api/book/FillBookByIsbn?isbn=${cleanedIsbn}`),
        fetchCoverFromApi(cleanedIsbn),
      ]);

      // Always read the body — needed for error details even on non-OK responses
      const data = await bookResponse.json();

      if (bookResponse.ok) {
        setBookData((prev) => ({ ...prev, ...data, isbn: cleanedIsbn }));

        if (coverResult.exists && coverResult.blob) {
          setCoverPreview(coverResult.blob);
          toast.success(t("bookEditForm.toastDataAndCoverLoaded"));
        } else {
          toast.success(t("bookEditForm.toastDataLoaded"));
        }
      } else {
        // Surface the translated error + per-service diagnostic from the API
        const headline = data?.error ?? t("bookEditForm.toastIsbnNotFound");
        const details: { service: string; status: string; reason?: string }[] =
          data?.details ?? [];
        const failLines = details
          .filter((d) => d.status === "error")
          .map((d) => `${d.service}: ${d.reason}`)
          .join(" · ");
        const fullMessage = failLines ? `${headline}\n${failLines}` : headline;

        if (coverResult.exists && coverResult.blob) {
          // Cover found even though metadata lookup failed — still useful
          setCoverPreview(coverResult.blob);
          toast.info(fullMessage);
        } else {
          bookResponse.status === 503
            ? toast.error(fullMessage)
            : toast.info(fullMessage);
        }
      }

      setAutofillAttempted(true);
    } catch (e: any) {
      toast.error(e?.message || t("bookEditForm.toastDataLoadError"));
    } finally {
      setIsAutoFilling(false);
    }
  }, []);

  /** Helper: set cover preview blob, cleaning up the old one. */
  function setCoverPreview(blob: Blob) {
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
    }
    const previewUrl = URL.createObjectURL(blob);
    coverPreviewUrlRef.current = previewUrl;
    setCoverData({ blob, previewUrl });
  }

  // --- Save --------------------------------------------------------------

  const handleSave = useCallback(async () => {
    // Validate required fields (applies to both modes now)
    if (!bookData.title?.trim()) {
      toast.info(t("bookEditForm.toastTitleRequired"));
      return;
    }
    if (!bookData.author?.trim()) {
      toast.info(t("bookEditForm.toastAuthorRequired"));
      return;
    }

    if (
      mode.kind === "edit" &&
      mode.book.rentalStatus !== "rented" &&
      bookData.rentalStatus === "rented" &&
      !bookData.userId
    ) {
      toast.info(t("bookEditForm.borrowerRequired"));
      return;
    }

    setIsSaving(true);

    try {
      if (isNew) {
        await saveNewBook();
      } else {
        await saveExistingBook();
      }
    } finally {
      setIsSaving(false);
    }

    // ------- inner helpers -------

    // the date fields hold "YYYY-MM-DD", the API expects the stored form
    function storedDates() {
      return {
        // not nullable in the database, so leave it untouched if empty
        rentedDate: toStoredDay(bookData.rentedDate) ?? undefined,
        dueDate: toStoredDay(bookData.dueDate),
      };
    }

    async function saveNewBook() {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...bookData, ...storedDates() }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          errorData.message ||
            t("bookEditForm.toastCreateError", {
              status: res.status,
              statusText: res.statusText,
            }),
        );
      }

      const data = await res.json();
      if (!data.id) throw new Error(t("bookEditForm.toastNoBookIdInResponse"));

      // Upload cover if available
      let coverUploaded = false;
      if (coverData?.blob) {
        coverUploaded = await uploadCoverBlob(data.id, coverData.blob);
        if (!coverUploaded) {
          toast.info(t("bookEditForm.toastCoverUploadFailed"));
        }
      }

      const coverInfo = coverUploaded
        ? t("bookEditForm.toastWithCoverSuffix")
        : "";
      toast.success(
        t("bookEditForm.toastBookCreated", {
          title: bookData.title,
          coverInfo,
        }),
      );
      allowNavigation();
      router.push("/book");
    }

    async function saveExistingBook() {
      const { updatedAt, createdAt, userId, ...savingBook } = bookData;
      // Send the borrower only if it was changed here. Otherwise a form that
      // was opened before a return would lend the book out again.
      const changedBorrower =
        mode.kind === "edit" && userId !== mode.book.userId
          ? { userId }
          : {};

      const res = await fetch(`/api/book/${bookId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...savingBook,
          ...changedBorrower,
          ...storedDates(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        console.error("ERROR while saving book", res.statusText, errorData);
        toast.error(errorData.message || t("bookEditForm.toastSaveError"));
        return;
      }

      await res.json();
      toast.success(
        t("bookEditForm.toastBookSaved", { title: bookData.title }),
      );
      allowNavigation();
      router.push("/book");
    }
  }, [bookData, bookId, isNew, mode, coverData, router, allowNavigation]);

  // --- Delete ------------------------------------------------------------

  const handleDelete = useCallback(async () => {
    if (!bookId) return;

    try {
      const res = await fetch(`/api/book/${bookId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      await res.json();
      toast.success(t("bookEditForm.toastBookDeleted"));
      allowNavigation();
      router.push("/book");
    } catch (error) {
      console.error("Failed to delete book:", error);
      toast.error(t("bookEditForm.toastDeleteError"));
    }
  }, [bookId, router, allowNavigation]);

  // --- Return book -------------------------------------------------------

  const handleReturnBook = useCallback(
    async (userid: number) => {
      if (!bookId) return;

      try {
        const res = await fetch(`/api/book/${bookId}/user/${userid}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        });
        await res.json();
        toast.success(t("bookEditForm.toastBookReturned"));
      } catch (error) {
        console.error("Failed to return book:", error);
        toast.error(t("bookEditForm.toastReturnError"), {});
      }
    },
    [bookId],
  );

  // --- Cancel (new-book mode) --------------------------------------------

  const handleCancel = useCallback(() => {
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
    }
    router.push("/book");
  }, [router]);

  // --- Return value -------------------------------------------------------

  return {
    bookData,
    setBookData,
    isSaving,
    antolinResults,
    leaveGuard,

    handleSave,
    handleDelete,
    handleReturnBook,
    handleCancel,

    coverPreviewUrl: coverData?.previewUrl,
    autofillAttempted,
    isAutoFilling,
    handleAutoFill,
  };
}
