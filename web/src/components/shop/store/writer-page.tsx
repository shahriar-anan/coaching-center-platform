"use client";

import { BookCard } from "@/components/shop/kit/book-card";
import { writerName } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { isNotFoundError } from "@/lib/api/errors";
import { useTabTitle } from "@/lib/shop/use-tab-title";
import { useWriter } from "@/lib/api/shop/store";

/** A writer's page (PLAN 3.4): the name in both languages, an optional short note, and the books by this writer as a grid. */
export function WriterPage({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const writer = useWriter(id);
  useTabTitle(writer.data ? writerName(writer.data.writer, locale) : null);

  if (writer.isPending) {
    return <Skeleton variant="card" count={4} height="h-64" />;
  }
  if (writer.isError) {
    if (isNotFoundError(writer.error)) {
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
    return <ErrorState message={t("shopCommon.loadFailed")} error={writer.error} onRetry={() => void writer.refetch()} />;
  }
  if (!writer.data) return null;

  const { writer: person, books } = writer.data;
  const name = writerName(person, locale);
  const about = locale === "bn" ? person.aboutBn || person.aboutEn : person.aboutEn || person.aboutBn;

  return (
    <article className="grid gap-8">
      <header className="grid gap-3">
        <h1 className="text-title font-extrabold text-text">{t("shopStore.writer.title", { name })}</h1>
        {about ? <p className="max-w-prose whitespace-pre-line text-body text-muted">{about}</p> : null}
      </header>

      {books.length > 0 ? (
        <ul aria-label={t("shopStore.writer.books")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
          {books.map((book) => (
            <li key={book.id}>
              <BookCard book={book} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t("shopStore.writer.none")} />
      )}
    </article>
  );
}
