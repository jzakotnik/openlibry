import dynamic from "next/dynamic";
import type { ScannedEntry } from "@/components/batch-scan";
import {
  BatchScanEntryCard,
  StatChip,
  checkCoverExists,
  fetchAiTaggingEnabled,
  fetchAiTags,
  fetchBookDataByIsbn,
  uploadCover,
} from "@/components/batch-scan";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BookType } from "@/entities/BookType";
import { prisma } from "@/entities/db";
import { isIsbnLike } from "@/lib/isbn-services/types";
import { t } from "@/lib/i18n";
import { playSound } from "@/lib/utils/audioutils";
import { today, toStoredDay } from "@/lib/utils/dateutils";
import { getUniqueTopics } from "@/lib/utils/getUniqueTopics";
import { generateId } from "@/lib/utils/id";
import {
  AlertTriangle,
  CheckCircle,
  Image,
  Loader2,
  PlusCircle,
  Save,
  ScanBarcode,
  Sparkles,
} from "lucide-react";
import Head from "next/head";
import { useRouter } from "next/router";
import {
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

// The scanner pulls in the whole zxing decoder, a 469 KB chunk. Imported
// statically it would hold up navigation to this page, as the Pages Router
// waits for every chunk of a page before it changes the URL.
const CameraScanner = dynamic(
  () => import("@/components/scan/CameraScanner"),
  { ssr: false },
);

// Each request is one call to the AI provider, which limits the rate.
const PARALLEL_SUGGESTIONS = 3;

export default function BatchScan({
  libraryTopics,
}: {
  libraryTopics: string[];
}) {
  const router = useRouter();

  const [isbnInput, setIsbnInput] = useState("");
  const [entries, setEntries] = useState<ScannedEntry[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [batchShelf, setBatchShelf] = useState("");
  const [aiEnabled, setAiEnabled] = useState(false);
  const [isTagging, setIsTagging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    fetchAiTaggingEnabled().then(setAiEnabled);
  }, []);

  useEffect(() => {
    return () => {
      entries.forEach((entry) => {
        if (entry.coverUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(entry.coverUrl);
        }
      });
    };
  }, []);

  // ── Core ISBN processing (shared by manual input and camera) ─────────────

  const processIsbn = useCallback(
    async (rawIsbn: string) => {
      const cleanedIsbn = rawIsbn.trim().replace(/\D/g, "");

      if (!cleanedIsbn) return;

      const existingEntry = entries.find((e) => e.isbn === cleanedIsbn);

      if (existingEntry) {
        setEntries((prev) =>
          prev.map((entry) =>
            entry.isbn === cleanedIsbn
              ? { ...entry, quantity: entry.quantity + 1 }
              : entry,
          ),
        );
        playSound("scan");
        toast.success(
          `"${existingEntry.bookData.title || cleanedIsbn}" - jetzt ${existingEntry.quantity + 1} Exemplare`,
        );
        return;
      }

      playSound("scan");

      const newEntry: ScannedEntry = {
        id: generateId(),
        isbn: cleanedIsbn,
        status: "loading",
        bookData: { isbn: cleanedIsbn },
        quantity: 1,
      };

      setEntries((prev) => [newEntry, ...prev]);

      const [bookData, coverResult] = await Promise.all([
        fetchBookDataByIsbn(cleanedIsbn),
        checkCoverExists(cleanedIsbn),
      ]);

      const coverUrl =
        coverResult.exists && coverResult.blob
          ? URL.createObjectURL(coverResult.blob)
          : undefined;

      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === newEntry.id
            ? {
              ...entry,
              status: bookData ? "found" : "not_found",
              bookData: bookData
                ? { ...bookData, isbn: cleanedIsbn }
                : {
                  isbn: cleanedIsbn,
                  title: "",
                  author: "",
                  rentalStatus: "available",
                  renewalCount: 0,
                },
              coverUrl,
              hasCover: coverResult.exists,
              coverBlob: coverResult.blob,
              coverSource: coverResult.source,
            }
            : entry,
        ),
      );

      if (bookData) {
        playSound("success");
        const coverInfo = coverResult.exists
          ? ` (Cover von ${coverResult.source})`
          : "";
        toast.success(`"${bookData.title}" gefunden${coverInfo}`);
      } else {
        playSound("error");
        toast.warning(
          "ISBN nicht in Datenbank gefunden - manuelle Eingabe möglich",
        );
      }
    },
    [entries],
  );

  // ── Camera handler ────────────────────────────────────────────────────────

  const handleCameraDetected = useCallback(
    (isbn: string) => {
      inputRef.current?.focus();
      processIsbn(isbn);
    },
    [processIsbn],
  );

  // ── Scan handler ──────────────────────────────────────────────────────────

  const handleScan = useCallback(async () => {
    // Warn (and keep the input) when nothing usable was entered, instead of
    // silently clearing — processIsbn strips non-digits and returns quietly.
    if (!isbnInput.trim().replace(/\D/g, "")) {
      toast.warning(t("batchScan.toastIsbnRequired"));
      return;
    }
    setIsbnInput("");
    inputRef.current?.focus();
    await processIsbn(isbnInput);
  }, [isbnInput, processIsbn]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleScan();
    }
  };

  // ── Entry actions ─────────────────────────────────────────────────────────

  const handleDelete = useCallback(
    (id: string) => {
      const entry = entries.find((e) => e.id === id);
      if (entry?.coverUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(entry.coverUrl);
      }
      setEntries((prev) => prev.filter((e) => e.id !== id));
      toast.info("Eintrag gelöscht");
      inputRef.current?.focus();
    },
    [entries],
  );

  const handleToggleEdit = useCallback((id: string) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === id
          ? { ...entry, isEditing: !entry.isEditing, status: "edited" }
          : entry,
      ),
    );
  }, []);

  const handleUpdateBookData = useCallback(
    (id: string, field: keyof BookType, value: string | number) => {
      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === id
            ? {
              ...entry,
              bookData: { ...entry.bookData, [field]: value },
              status: "edited",
            }
            : entry,
        ),
      );
    },
    [],
  );

  const handleUpdateQuantity = useCallback((id: string, delta: number) => {
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== id) return entry;
        return { ...entry, quantity: Math.max(1, entry.quantity + delta) };
      }),
    );
  }, []);

  const handleSetQuantity = useCallback((id: string, quantity: number) => {
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== id) return entry;
        return { ...entry, quantity: Math.max(1, quantity) };
      }),
    );
  }, []);

  const handleRetry = useCallback(
    async (id: string, isbn: string) => {
      const oldEntry = entries.find((e) => e.id === id);
      if (oldEntry?.coverUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(oldEntry.coverUrl);
      }

      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === id ? { ...entry, status: "loading" } : entry,
        ),
      );

      const [bookData, coverResult] = await Promise.all([
        fetchBookDataByIsbn(isbn),
        checkCoverExists(isbn),
      ]);

      const coverUrl =
        coverResult.exists && coverResult.blob
          ? URL.createObjectURL(coverResult.blob)
          : undefined;

      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === id
            ? {
              ...entry,
              status: bookData ? "found" : "not_found",
              bookData: bookData
                ? { ...bookData, isbn }
                : { ...entry.bookData },
              coverUrl,
              hasCover: coverResult.exists,
              coverBlob: coverResult.blob,
              coverSource: coverResult.source,
            }
            : entry,
        ),
      );

      if (bookData) {
        playSound("success");
        const coverInfo = coverResult.exists
          ? ` (Cover von ${coverResult.source})`
          : "";
        toast.success(`"${bookData.title}" gefunden${coverInfo}`);
      } else {
        playSound("error");
        toast.warning("Weiterhin nicht gefunden");
      }
    },
    [entries],
  );

  // ── AI keywords ───────────────────────────────────────────────────────────

  // Books that already got suggestions are left out, so that the button can be
  // used again after scanning more.
  const untaggedEntries = entries.filter(
    (e) => e.status !== "loading" && e.bookData.title?.trim() && !e.aiTagged,
  );

  const handleSuggestAll = async () => {
    const total = untaggedEntries.length;
    const queue = [...untaggedEntries];
    let added = 0;
    let failed = 0;

    const worker = async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        const { id, bookData } = entry;
        const tags = await fetchAiTags(bookData);
        if (!tags) {
          failed++;
          continue;
        }
        if (tags.length > 0) added++;
        // Merge into the entry as it is now, it may have been edited meanwhile.
        setEntries((prev) =>
          prev.map((e) => {
            if (e.id !== id) return e;
            const existing = (e.bookData.topics ?? "")
              .split(";")
              .filter(Boolean);
            const topics = [...new Set([...existing, ...tags])].join(";");
            return {
              ...e,
              aiTagged: true,
              bookData: { ...e.bookData, topics },
            };
          }),
        );
      }
    };

    setIsTagging(true);
    await Promise.all(Array.from({ length: PARALLEL_SUGGESTIONS }, worker));
    setIsTagging(false);

    if (added > 0) {
      toast.success(t("batchScan.toastAiTagsAdded", { count: added, total }));
    }
    if (failed > 0) {
      toast.error(t("batchScan.toastAiTagsFailed", { count: failed, total }));
    } else if (added === 0) {
      toast.info(t("bookEditForm.aiTagsNone"));
    }
  };

  // ── Import ────────────────────────────────────────────────────────────────

  const handleImport = useCallback(async () => {
    const validEntries = entries.filter(
      (e) =>
        (e.status === "found" || e.status === "edited") && e.bookData.title,
    );

    if (validEntries.length === 0) {
      toast.warning(
        "Keine gültigen Einträge zum Importieren (Titel erforderlich)",
      );
      return;
    }

    const totalBooks = validEntries.reduce((sum, e) => sum + e.quantity, 0);

    setIsImporting(true);
    setImportProgress(0);

    const results = {
      success: 0,
      failed: 0,
      coversUploaded: 0,
      ids: [] as number[],
    };
    let processedBooks = 0;

    for (const entry of validEntries) {
      for (let copyIndex = 0; copyIndex < entry.quantity; copyIndex++) {
        const book: BookType = {
          title: entry.bookData.title || "",
          subtitle: entry.bookData.subtitle || "",
          author: entry.bookData.author || "",
          renewalCount: 0,
          rentalStatus: "available",
          topics: entry.bookData.topics || ";",
          rentedDate: toStoredDay(today())!,
          dueDate: toStoredDay(today())!,
          isbn: entry.bookData.isbn,
          publisherName: entry.bookData.publisherName,
          publisherLocation: entry.bookData.publisherLocation,
          publisherDate: entry.bookData.publisherDate,
          pages: entry.bookData.pages,
          summary: entry.bookData.summary,
          minAge: entry.bookData.minAge,
          maxAge: entry.bookData.maxAge,
          price: entry.bookData.price,
          externalLinks: entry.bookData.externalLinks,
          physicalSize: entry.bookData.physicalSize,
          shelf: entry.bookData.shelf || batchShelf.trim() || undefined,
          otherPhysicalAttributes: entry.bookData.otherPhysicalAttributes,
          editionDescription: entry.bookData.editionDescription,
        };

        try {
          const response = await fetch("/api/book", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(book),
          });

          if (response.ok) {
            const data = await response.json();
            results.success++;
            results.ids.push(data.id);
            if (entry.hasCover && entry.coverBlob && data.id) {
              const coverUploaded = await uploadCover(data.id, entry.coverBlob);
              if (coverUploaded) results.coversUploaded++;
            }
          } else {
            results.failed++;
          }
        } catch {
          results.failed++;
        }

        processedBooks++;
        setImportProgress((processedBooks / totalBooks) * 100);
      }

      if (entry.coverUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(entry.coverUrl);
      }
      if (results.failed === 0 || results.success > 0) {
        setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      }
    }

    setIsImporting(false);

    if (results.success > 0) {
      playSound("success");
      const coverInfo =
        results.coversUploaded > 0
          ? ` (${results.coversUploaded} Cover hochgeladen)`
          : "";
      toast.success(
        `${results.success} Buch/Bücher erfolgreich importiert!${coverInfo}`,
        { duration: 10000 },
      );
      // the imported keywords now belong to the library: reload libraryTopics
      router.replace(router.asPath, undefined, { scroll: false });
    }

    if (results.failed > 0) {
      toast.error(
        `${results.failed} Buch/Bücher konnten nicht importiert werden`,
      );
    }

    inputRef.current?.focus();
  }, [entries, batchShelf, router]);

  // ── Clear all ─────────────────────────────────────────────────────────────

  const handleClearAll = useCallback(() => {
    if (entries.length === 0) return;
    if (window.confirm("Alle Einträge löschen?")) {
      entries.forEach((entry) => {
        if (entry.coverUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(entry.coverUrl);
        }
      });
      setEntries([]);
      toast.info("Alle Einträge gelöscht");
      inputRef.current?.focus();
    }
  }, [entries]);

  // ── Stats ─────────────────────────────────────────────────────────────────

  const stats = useMemo(() => {
    const totalEntries = entries.length;
    const totalBooks = entries.reduce((sum, e) => sum + e.quantity, 0);
    const found = entries.filter(
      (e) => e.status === "found" || e.status === "edited",
    ).length;
    const foundBooks = entries
      .filter((e) => e.status === "found" || e.status === "edited")
      .reduce((sum, e) => sum + e.quantity, 0);
    const notFound = entries.filter((e) => e.status === "not_found").length;
    const loading = entries.filter((e) => e.status === "loading").length;
    const withCover = entries.filter((e) => e.hasCover).length;
    const readyToImportBooks = entries
      .filter(
        (e) =>
          (e.status === "found" || e.status === "edited") && e.bookData.title,
      )
      .reduce((sum, e) => sum + e.quantity, 0);

    return {
      totalEntries,
      totalBooks,
      found,
      foundBooks,
      notFound,
      loading,
      withCover,
      readyToImportBooks,
    };
  }, [entries]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Layout>
      <Head>
        <title>Batch-Scan | OpenLibry</title>
      </Head>

      <TooltipProvider>
        <div className="max-w-5xl mx-auto px-4 py-6">
          {/* Scanner Input */}
          <Card className="mb-4">
            <CardContent className="pt-5">
              <h2 className="text-base font-semibold mb-3">
                ISBN scannen oder eingeben
              </h2>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1">
                  <div className="relative">
                    <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
                    <Input
                      ref={inputRef}
                      value={isbnInput}
                      onChange={(e) => setIsbnInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      autoFocus
                      placeholder="ISBN hier scannen oder eingeben…"
                      data-cy="batch-scan-isbn-input"
                      className="pl-10 pr-10 h-11"
                    />
                    <div className="absolute right-2.5 bottom-3">
                      <CameraScanner
                        onDetected={handleCameraDetected}
                        accept={isIsbnLike}
                        stopAfterScan
                        overlay
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5 ml-1">
                    Gleiche ISBN mehrfach scannen erhöht die Anzahl
                  </p>
                </div>
                <Button
                  onClick={handleScan}
                  data-cy="batch-scan-add-button"
                  className="h-11 shrink-0"
                >
                  <PlusCircle />
                  Hinzufügen
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Stats Bar */}
          {entries.length > 0 && (
            <Card className="mb-4">
              <CardContent className="py-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <StatChip
                      label={`Einträge: ${stats.totalEntries} (${stats.totalBooks} Bücher)`}
                    />
                    <StatChip
                      icon={CheckCircle}
                      label={`Gefunden: ${stats.found} (${stats.foundBooks} Bücher)`}
                      variant="success"
                    />
                    <StatChip
                      icon={AlertTriangle}
                      label={`Nicht gefunden: ${stats.notFound}`}
                      variant="warning"
                    />
                    {stats.withCover > 0 && (
                      <StatChip
                        icon={Image}
                        label={`Mit Cover: ${stats.withCover}`}
                        variant="info"
                      />
                    )}
                    {stats.loading > 0 && (
                      <StatChip
                        icon={Loader2}
                        label={`Wird geladen: ${stats.loading}`}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={batchShelf}
                      onChange={(e) => setBatchShelf(e.target.value)}
                      placeholder="Regal für alle (optional)"
                      aria-label="Regal für alle Bücher"
                      disabled={isImporting}
                      className="h-8 w-48"
                      data-cy="batch-scan-shelf-input"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleClearAll}
                      disabled={isImporting}
                      className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    >
                      Alle löschen
                    </Button>
                    {aiEnabled && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSuggestAll}
                        disabled={
                          isTagging ||
                          isImporting ||
                          untaggedEntries.length === 0
                        }
                        data-cy="batch-scan-suggest-tags-button"
                      >
                        {isTagging ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Sparkles />
                        )}
                        {t("batchScan.aiSuggestAll", {
                          count: untaggedEntries.length,
                        })}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={handleImport}
                      // keywords still on their way would be lost
                      disabled={
                        isImporting ||
                        isTagging ||
                        stats.readyToImportBooks === 0
                      }
                      data-cy="batch-scan-import-button"
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="animate-spin" />
                          Importiere…
                        </>
                      ) : (
                        <>
                          <Save />
                          {stats.readyToImportBooks} Bücher importieren
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {isImporting && (
                  <div className="mt-3 w-full h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: `${importProgress}%` }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Entries List */}
          {entries.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <ScanBarcode className="size-20 text-muted-foreground/20 mx-auto mb-4" />
                <h3 className="text-base font-semibold text-muted-foreground mb-1">
                  Noch keine Bücher gescannt
                </h3>
                <p className="text-sm text-muted-foreground">
                  Scannen Sie einen ISBN-Barcode oder geben Sie eine ISBN
                  manuell ein
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {entries.map((entry) => (
                <BatchScanEntryCard
                  key={entry.id}
                  entry={entry}
                  onDelete={handleDelete}
                  onToggleEdit={handleToggleEdit}
                  onUpdateBookData={handleUpdateBookData}
                  onUpdateQuantity={handleUpdateQuantity}
                  onSetQuantity={handleSetQuantity}
                  onRetry={handleRetry}
                  libraryTopics={libraryTopics}
                />
              ))}
            </div>
          )}
        </div>
      </TooltipProvider>
    </Layout>
  );
}

export async function getServerSideProps() {
  return { props: { libraryTopics: await getUniqueTopics(prisma) } };
}
