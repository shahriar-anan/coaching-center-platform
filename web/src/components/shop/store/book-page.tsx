"use client";

import { useEffect } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { isNotFoundError } from "@/lib/api/errors";
import { useBook, useRelated } from "@/lib/api/shop/store";
import { BookGallery } from "./book-gallery";
import { BookInfo } from "./book-info";
import { BookShelves } from "./book-shelves";
import { BookTabs } from "./book-tabs";
import { BuyCard, MobileBuyBar } from "./book-buy-card";
import { cardOf, rememberRecent } from "./recent-books";

function BookSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,18rem)]">
      <Skeleton variant="card" height="h-96" />
      <Skeleton variant="rows" count={4} />
      <Skeleton variant="card" height="h-72" />
    </div>
  );
}

/**
 * A book's page (PLAN 3.3). Three columns on a desktop: the pictures and "Look inside", the facts, and the buy card. On a phone the
 * price and stock sit under the title and a fixed bar holds the buy button. Below: the tabs, then the shelves. A book that is gone or
 * not on sale shows a not-found panel, not an error.
 */
export function BookPage({ id }: { id: string }) {
  const { t } = useLocale();
  const book = useBook(id);
  // The tab title carries the book's name once it is known.
  const title = book.data?.title;
  useEffect(() => {
    if (title) document.title = `${title} · SYMAM LAW`;
  }, [title]);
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
    <article className="grid gap-12 pb-28 lg:pb-0">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,18rem)] lg:items-start lg:gap-10">
        <BookGallery book={data} />
        <BookInfo book={data} />
        <BuyCard book={data} />
      </div>
      <BookTabs book={data} />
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
