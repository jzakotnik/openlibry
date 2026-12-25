import { BookType } from "@/entities/BookType";
import { t } from "@/lib/i18n";
import { Camera } from "lucide-react";
import { ChangeEvent, useCallback } from "react";
import Resizer from "react-image-file-resizer";
import { toast } from "sonner";

interface BookImageUploadButtonProps {
  book: BookType;
  setLoadingImage: (value: number) => void;
}

const BookImageUploadButton = ({
  book,
  setLoadingImage,
}: BookImageUploadButtonProps) => {
  const resizeFile = (file: File): Promise<Blob> =>
    new Promise((resolve) => {
      Resizer.imageFileResizer(
        file,
        600,
        300,
        "JPEG",
        90,
        0,
        (uri) => resolve(uri as Blob),
        "blob",
        200,
        200,
      );
    });

  const handleChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = ""; // so the same file can be picked again
      if (!file || !book.id) return;

      // The resizer never answers for files the browser cannot decode
      try {
        (await createImageBitmap(file)).close();
      } catch {
        toast.error(t("bookEditForm.toastCoverWrongType"));
        return;
      }

      try {
        const resizedImage = await resizeFile(file);
        const formData = new FormData();
        formData.set("cover", resizedImage);

        const response = await fetch(`/api/book/cover/${book.id}`, {
          method: "POST",
          headers: { "Content-Length": file.size.toString() },
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Upload failed: ${response.statusText}`);
        }

        setLoadingImage(Math.floor(Math.random() * 10000));
      } catch (error) {
        console.warn("Error uploading image:", error); // the toast tells the user
        toast.error(t("bookEditForm.toastCoverReplaceFailed"));
      }
    },
    [book.id, setLoadingImage],
  );

  return (
    <label
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50 hover:border-gray-300 transition-colors"
      data-cy="upload-image-button"
    >
      <Camera className="w-4 h-4" />
      <span>Bild ändern</span>
      <input
        id="upload-image"
        hidden
        accept="image/*"
        type="file"
        onChange={handleChange}
        data-cy="upload-image-input"
      />
    </label>
  );
};

export default BookImageUploadButton;
