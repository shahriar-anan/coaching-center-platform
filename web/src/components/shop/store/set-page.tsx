"use client";

import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { BookCard } from "@/components/shop/kit/book-card";
import { BookCover } from "@/components/shop/kit/book-cover";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { isNotFoundError } from "@/lib/api/errors";
import { useSet } from "@/lib/api/shop/store";
import { useTabTitle } from "@/lib/shop/use-tab-title";
import { formatMoney, formatNumber } from "@/lib/format";

/**
 * A book set (PLAN 3.4): the covers fanned in the header, the set price against the single prices, what the set saves, the books and
 * Add to cart. A set with a book that is not available says so and cannot be bought.
 */
export function SetPage({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const set = useSet(id);
  useTabTitle(set.data ? titleOf(set.data, locale) : null);

  if (set.isPending) {
    return <Skeleton variant="card" count={3} height="h-64" />;
  }
  if (set.isError) {
    if (isNotFoundError(set.error)) {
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
    return <ErrorState message={t("shopCommon.loadFailed")} error={set.error} onRetry={() => void set.refetch()} />;
  }
  if (!set.data) return null;

  const data = set.data;
  const title = titleOf(data, locale);
  const description = locale === "bn" ? data.descriptionBn || data.descriptionEn : data.descriptionEn || data.descriptionBn;
  const covers = data.books.slice(0, 3);

  return (
    <article className="grid gap-8">
      <div className="grid gap-6 rounded-card border border-border bg-card p-5 sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)] sm:p-8">
        <div className="flex justify-center sm:justify-start">
          <div className="flex items-end -space-x-8">
            {covers.map((book, index) => (
              <div key={book.id} className={index === 0 ? "w-28 -rotate-3" : index === 2 ? "w-28 rotate-3" : "z-10 w-28"}>
                <BookCover src={book.coverUrl} title={book.title} />
              </div>
            ))}
          </div>
        </div>
        <div className="grid content-start gap-3">
          <p className="text-pill font-semibold uppercase tracking-widest text-muted">{t("shopCommon.set.label")}</p>
          <h1 className="text-title font-extrabold leading-tight text-text">{title}</h1>
          <p className="text-meta text-muted">{t("shopCommon.set.books", { count: formatNumber(data.books.length, locale) })}</p>
          {description ? <p className="max-w-prose whitespace-pre-line text-body text-text">{description}</p> : null}
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-title font-extrabold tabular-nums text-text-accent">{formatMoney(data.price, locale)}</span>
            {data.save > 0 ? (
              <s className="text-meta tabular-nums text-muted">{formatMoney(data.listTotal, locale)}</s>
            ) : null}
          </p>
          {data.save > 0 ? (
            <p className="text-meta text-ok-text">
              {t("shopStore.set.compare", {
                listTotal: formatMoney(data.listTotal, locale) ?? "",
                save: formatMoney(data.save, locale) ?? "",
              })}
            </p>
          ) : null}
          {data.available ? (
            <div className="max-w-sm">
              <AddToCart item={{ kind: "SET", id: data.id }} available variant="page" />
            </div>
          ) : (
            <p role="status" className="text-meta font-semibold text-danger">
              {t("shopStore.set.unavailable")}
            </p>
          )}
        </div>
      </div>

      <section aria-label={t("shopStore.set.booksHeading")} className="grid gap-4">
        <h2 className="text-card-title font-extrabold text-text">{t("shopStore.set.booksHeading")}</h2>
        {data.booksFull.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
            {data.booksFull.map((book) => (
              <li key={book.id}>
                <BookCard book={book} showAdd={false} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("shopCommon.empty")} />
        )}
      </section>
    </article>
  );
}
