"use client";

import { useQueries } from "@tanstack/react-query";
import { BookPageView } from "@/components/shop/store/book-page";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { loadStaffFile, useStaffTaxonomy, useStaffWriters } from "@/lib/api/shop/admin-catalog";
import { shopKeys } from "@/lib/api/shop/keys";
import { useShopInfo } from "@/lib/api/shop/store";
import type { BookDetail, NamedRef, StaffBook, WriterRef } from "@/lib/api/shop/types";
import { dhakaToday, numberOrNull, previewAvailability, previewPrice, type BookForm } from "./book-form";
import { useStaffImageUrl } from "./staff-file";

/** The saved pictures as object URLs, since staff files need the sign-in token. Each is null until it has loaded. */
function useStaffPictures(paths: string[]): (string | null)[] {
  return useQueries({
    queries: paths.map((path) => ({
      queryKey: shopKeys.staffItem("file", path),
      queryFn: async () => URL.createObjectURL(await loadStaffFile(path)),
      staleTime: Infinity,
      retry: 1,
    })),
  }).map((query) => query.data ?? null);
}

/**
 * The student's book page, built from the form as it is now (PLAN F13.3). The cover and pictures are the saved ones, so a new cover
 * shows after a save. The buy panel shows but does not take taps, and there are no reviews, shelves or recent books.
 */
export function BookPreviewDialog({
  open,
  onOpenChange,
  form,
  book,
  dirty,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: BookForm;
  book: StaffBook | null;
  /** The form has changes that are not saved yet. */
  dirty: boolean;
}) {
  const { t } = useLocale();
  const info = useShopInfo();
  const categories = useStaffTaxonomy("categories");
  const tags = useStaffTaxonomy("tags");
  const writers = useStaffWriters("");
  const cover = useStaffImageUrl(book?.coverUrl);
  const savedImages = book?.images ?? [];
  const pictures = useStaffPictures(savedImages.map((image) => image.url));

  const price = previewPrice(form, dhakaToday());
  const stock = previewAvailability(form, book?.stockQty ?? null);
  const category = categories.data?.find((item) => item.id === form.categoryId);
  const writerList: WriterRef[] = form.writerIds.flatMap((id) => {
    const writer = writers.data?.find((item) => item.id === id);
    return writer ? [{ id: writer.id, nameEn: writer.nameEn, nameBn: writer.nameBn }] : [];
  });
  const tagList: NamedRef[] = form.tagIds.flatMap((id) => {
    const tag = tags.data?.find((item) => item.id === id);
    return tag ? [{ id: tag.id, titleEn: tag.titleEn, titleBn: tag.titleBn }] : [];
  });

  const detail: BookDetail | null = info.data
    ? {
        id: book?.id ?? "preview",
        title: form.title.trim() || t("shopCatalogAdmin.editor.untitled"),
        subtitle: form.subtitle.trim() || null,
        language: form.language,
        writers: writerList,
        publisher: form.publisher.trim() || null,
        coverUrl: cover,
        price,
        availability: stock.availability,
        stockLeft: stock.stockLeft,
        badges: [],
        rating: null,
        own: form.own,
        categoryId: form.categoryId || null,
        category: category ? { id: category.id, titleEn: category.titleEn, titleBn: category.titleBn } : null,
        tags: tagList,
        edition: form.edition.trim() || null,
        publishedYear: numberOrNull(form.publishedYear),
        updatedUpto: form.updatedUpto.trim() || null,
        pages: numberOrNull(form.pages),
        isbn: form.isbn.trim() || null,
        description: form.description.trim() ? form.description : null,
        contents: form.contents.trim() || null,
        images: savedImages.map((image, index) => ({ id: image.id, url: pictures[index] ?? "" })),
        sampleUrl: book?.sampleUrl ?? null,
        sets: [],
        delivery: info.data,
        reviewsEnabled: false,
      }
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("shopCatalogAdmin.editor.previewTitle")} className="sm:max-w-6xl">
      {dirty ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.previewSaveNote")}</p> : null}
      {info.isError ? (
        <ErrorState error={info.error} onRetry={() => void info.refetch()} />
      ) : detail ? (
        <article className="grid gap-10">
          <BookPageView book={detail} preview />
        </article>
      ) : (
        <Skeleton variant="card" height="h-96" />
      )}
    </Dialog>
  );
}
