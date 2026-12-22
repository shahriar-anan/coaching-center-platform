"use client";

import { useEffect } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { useTabTitle } from "@/lib/shop/use-tab-title";
import { isNotFoundError } from "@/lib/api/errors";
import { useBook, useRelated } from "@/lib/api/shop/store";
import type { BookDetail } from "@/lib/api/shop/types";
import { BookGallery } from "./book-gallery";
import { BookInfo } from "./book-info";
import { BookShelves } from "./book-shelves";
import { BookTabs } from "./book-tabs";
import { BuyCard, MobileBuyBar } from "./book-buy-card";
import { cardOf, rememberRecent } from "./recent-books";

function BookSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <Skeleton variant="card" height="h-96" />
      <div className="grid content-start gap-4">
        <Skeleton variant="rows" count={4} />
        <Skeleton variant="card" height="h-32" />
      </div>
    </div>
  );
}

/**
 * The book's head and body, shared by the book page and the staff preview (PLAN 3.3, L6). Two columns on a laptop: the pictures and
 * "Look Inside", which stay in view; and the title block, the buy panel and the tabs, one after the other. In `preview` the buy panel
 * is inert, so it shows but does not take a tap.
 */
export function BookPageView({ book, preview = false }: { book: BookDetail; preview?: boolean }) {
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:items-start md:gap-8 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:gap-10">
      <div className="mx-auto w-full max-w-60 fx:animate-rise-in md:sticky md:top-24 md:max-w-none">
        <BookGallery book={book} />
      </div>
      <div className="grid min-w-0 content-start gap-6">
        <div className="fx:animate-rise-in [animation-delay:60ms]">
          <BookInfo book={book} />
        </div>
        <div className="fx:animate-rise-in [animation-delay:120ms]" inert={preview}>
          <BuyCard book={book} />
        </div>
        <div className="fx:animate-rise-in [animation-delay:180ms]">
          <BookTabs book={book} />
        </div>
      </div>
    </div>
  );
}

/**
 * A book's page (PLAN 3.3, L6). The parts rise in on load. On a phone the columns stack and a fixed bar holds the buy button. Below:
 * the shelves. A book that is gone or not on sale shows a not-found panel, not an error.
 */
export function BookPage({ id }: { id: string }) {
  const { t } = useLocale();
  const book = useBook(id);
  useTabTitle(book.data?.title);
  const related = useRelated(id);
  const data = book.data;

  useEffect(() => {
    if (data) rememberRecent(cardOf(data));
  }, [data]);

  if (book.isPending) return <BookSkeleton />;
  if (book.isError) {
    if (isNotFoundError(book.error)) {
      return (
        <EmptyState
          title={t("shopStore.book.notFound.title")}
          body={t("shopStore.book.notFound.body")}
          action={
            <Button variant="secondary" href="/books/browse">
              {t("shopStore.home.browseAll")}
            </Button>
          }
        />
      );
    }
    return <ErrorState message={t("shopCommon.loadFailed")} error={book.error} onRetry={() => void book.refetch()} />;
  }
  if (!data) return null;

  return (
    <article className="grid gap-10 pb-28 lg:pb-0">
      <BookPageView book={data} />
      <BookShelves
        bookId={data.id}
        related={related.data}
        categoryId={data.categoryId}
        writerIds={data.writers.map((writer) => writer.id)}
      />
      <MobileBuyBar book={data} />
    </article>
  );
}
