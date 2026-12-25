import { t } from "@/lib/i18n";
import { Camera, Trash2, User } from "lucide-react";
import { ChangeEvent, useEffect, useState } from "react";

interface UserImageUploadProps {
  userId: number;
  disabled?: boolean;
}

/** Photo for the printed user ID card: shows it, uploads and removes it. */
export default function UserImageUpload({
  userId,
  disabled = false,
}: UserImageUploadProps) {
  const [version, setVersion] = useState(1);
  const [image, setImage] = useState<"loading" | "present" | "missing">(
    "loading",
  );
  // The image and the controls are only rendered in the browser: before React
  // has hydrated, the <img> error event and file selections would get lost.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/user/${userId}/image`;

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const formData = new FormData();
      formData.set("userimage", file);
      const res = await fetch(url, { method: "POST", body: formData });
      // 413 may also come from a reverse proxy, 400 means "not JPG/PNG/WebP"
      if (res.status === 413) {
        setError(t("userEditForm.imageTooLarge"));
        return;
      }
      if (res.status === 400) {
        setError(t("userEditForm.imageWrongType"));
        return;
      }
      if (!res.ok) throw new Error(res.statusText);
      setImage("loading");
      setVersion((v) => v + 1);
    } catch {
      setError(t("userEditForm.imageError"));
    }
  };

  const remove = async () => {
    setError(null);
    try {
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) throw new Error(res.statusText);
      setImage("missing");
    } catch {
      setError(t("userEditForm.imageError"));
    }
  };

  return (
    <div className="flex items-center gap-4" data-cy="user-image">
      <div className="flex h-24 w-[72px] items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
        {mounted && image !== "missing" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={version}
            src={`${url}?v=${version}`}
            alt=""
            data-cy={image === "present" ? "user-image-preview" : undefined}
            className="h-full w-full object-cover"
            onLoad={() => setImage("present")}
            onError={() => setImage("missing")}
          />
        ) : (
          <User
            className="h-8 w-8 text-gray-300"
            data-cy="user-image-placeholder"
          />
        )}
      </div>
      {mounted && !disabled && (
        <div className="flex flex-col items-start gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50">
            <Camera className="h-4 w-4" />
            <span>{t("userEditForm.imageChange")}</span>
            <input
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={upload}
              data-cy="user-image-input"
            />
          </label>
          {image === "present" && (
            <button
              type="button"
              onClick={remove}
              className="inline-flex items-center gap-1.5 px-1 text-sm text-gray-500 hover:text-destructive"
              data-cy="user-image-delete"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("userEditForm.imageRemove")}</span>
            </button>
          )}
          {error && (
            <span
              className="text-xs text-destructive"
              data-cy="user-image-error"
            >
              {error}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
