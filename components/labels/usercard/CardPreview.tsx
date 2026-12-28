/**
 * Live PDF preview with a sample user. Waits for a pause in editing before it
 * asks the server, to keep the load low on a Raspberry Pi.
 */

import { t } from "@/lib/i18n";
import type { UserCardLayout } from "@/lib/labels/userCard";
import { useEffect, useState } from "react";

interface CardPreviewProps {
  layout: UserCardLayout;
}

export default function CardPreview({ layout }: CardPreviewProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const body = JSON.stringify(layout);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const res = await fetch("/api/labels/usercard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        setPdfUrl(URL.createObjectURL(blob));
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 800);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [body]);

  // Free the previous PDF when a new one arrives or the page is left
  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  if (failed) {
    return (
      <p className="text-sm text-destructive">
        {t("userCardEditor.previewError")}
      </p>
    );
  }

  return pdfUrl ? (
    <iframe
      src={pdfUrl}
      className="w-full h-[520px] rounded-lg border"
      title={t("userCardEditor.preview")}
      data-cy="user-card-preview"
    />
  ) : (
    <p className="text-sm text-muted-foreground">
      {t("userCardEditor.previewLoading")}
    </p>
  );
}
