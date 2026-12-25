import { t } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";

const DEFAULT_COVER = "/coverimages/default.jpg";

/**
 * Cover of a saved book in the edit form, with the default image as fallback.
 * Pass a new `key` after an upload so the cover is requested again.
 */
export default function BookCoverImage({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [missing, setMissing] = useState(false);

  // The server-rendered image may have failed before React attached onError.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setMissing(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={missing ? DEFAULT_COVER : src}
      width="200"
      height="200"
      alt={t("bookEditForm.coverImageAlt")}
      data-cy="book-cover-image"
      className="border border-border rounded-lg"
      style={{ width: "auto" }}
      onError={() => setMissing(true)}
    />
  );
}
