"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { BookCover } from "@/components/shop/kit/book-cover";
import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useLocale } from "@/i18n/locale-context";
import { apiBlob } from "@/lib/api/client";
import type { BookDetail } from "@/lib/api/shop/types";
import { PdfViewer } from "@/components/pdf/pdf-viewer";

/**
 * The cover and the pictures of the book, with thumbnails when there are more than one. "Look inside" opens the sample PDF in the
 * site's viewer, in a dialog; the file is fetched only when that happens.
 */
export function BookGallery({ book }: { book: BookDetail }) {
  const { t } = useLocale();
  const [picked, setPicked] = useState(0);
  const [looking, setLooking] = useState(false);
  const pictures = [
    { id: "cover", url: book.coverUrl ?? null },
    ...book.images.map((image) => ({ id: image.id, url: image.url })),
  ];
  const current = pictures[Math.min(picked, pictures.length - 1)];
  const writers = book.writers.map((writer) => writer.nameEn || writer.nameBn).join(", ");

  return (
    <div className="grid content-start gap-4">
      <BookCover src={current.url} title={book.title} writers={writers} className="mx-auto w-full max-w-64 lg:mx-0" />
      {pictures.length > 1 ? (
        <ul aria-label={t("shopStore.book.pictures")} className="flex flex-wrap gap-2">
          {pictures.map((picture, position) => (
            <li key={picture.id}>
              <button
                type="button"
                aria-label={t("shopStore.book.showPicture", { number: position + 1 })}
                aria-pressed={position === picked}
                onClick={() => setPicked(position)}
                className={cn("block w-14 rounded-control border-2 fx-transition", position === picked ? "border-accent" : "border-transparent hover:border-border-control")}
              >
                <BookCover src={picture.url} title={book.title} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {book.sampleUrl ? (
        <>
          <Button variant="secondary" fullWidth trailingIcon={<BookOpen aria-hidden="true" className="size-4" />} onClick={() => setLooking(true)}>
            {t("shopStore.book.lookInside")}
          </Button>
          <Dialog open={looking} onOpenChange={setLooking} title={book.title} className="sm:max-w-5xl">
            {looking && book.sampleUrl ? (
              <PdfViewer load={(options) => apiBlob(book.sampleUrl ?? "", options)} cacheKey={book.sampleUrl} fileKind="other" label={book.title} />
            ) : null}
          </Dialog>
        </>
      ) : null}
    </div>
  );
}
