"use client";

import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import type { SetCard as BookSet } from "@/lib/api/shop/types";
import { BookCover } from "./book-cover";
import { titleOf } from "./shop-text";

/** A book set: up to three covers fanned over the band, the set price against the single prices, and what it saves. */
export function SetCard({ set, className }: { set: BookSet; className?: string }) {
  const { t, locale } = useLocale();
  const title = titleOf(set, locale);
  const covers = set.books.slice(0, 3);
  return (
    <Link
      href={`/books/sets/${set.id}`}
      className={cn("group flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card fx-transition duration-200", fx.liftCard, fx.borderAccent, className)}
    >
      <div className="flex justify-center bg-band/10 px-4 pt-4">
        <div className="flex items-end -space-x-6">
          {covers.map((book, index) => (
            <div key={book.id} className={cn("w-24 shrink-0 translate-y-1", index === 0 ? "-rotate-3" : index === 2 ? "rotate-3" : "z-10")}>
              <BookCover src={book.coverUrl} title={book.title} />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-pill font-semibold uppercase tracking-widest text-muted">{t("shopCommon.set.label")}</p>
        <p className="line-clamp-2 text-card-title font-bold text-text group-hover:text-text-accent">{title}</p>
        <p className="text-meta text-muted">{t("shopCommon.set.books", { count: formatNumber(set.books.length, locale) })}</p>
        <p className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-1">
          <span className="text-card-title font-extrabold tabular-nums text-text-accent">{formatMoney(set.price, locale)}</span>
          {set.save > 0 ? (
            <>
              <s className="text-meta tabular-nums text-muted">{formatMoney(set.listTotal, locale)}</s>
              <span className="rounded-control bg-ok/10 px-1.5 py-0.5 text-pill font-bold text-ok-text">{t("shopCommon.set.save", { amount: formatMoney(set.save, locale) ?? "" })}</span>
            </>
          ) : null}
        </p>
        {!set.available ? <p className="text-meta font-semibold text-danger">{t("shopCommon.availability.out")}</p> : null}
      </div>
    </Link>
  );
}
