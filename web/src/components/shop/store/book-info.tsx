"use client";

import Link from "next/link";
import { WishlistHeart } from "@/components/shop/buy/wishlist-heart";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { BookBadges } from "@/components/shop/kit/book-badges";
import { PriceTag } from "@/components/shop/kit/price-tag";
import { RatingStars } from "@/components/shop/kit/rating-stars";
import { SetCard } from "@/components/shop/kit/set-card";
import { writerName } from "@/components/shop/kit/shop-text";
import { RichTextView } from "@/components/ui/rich-text-view";
import { useLocale } from "@/i18n/locale-context";
import type { BookDetail } from "@/lib/api/shop/types";
import { formatNumber } from "@/lib/format";
import { ShareButton } from "./book-buy-card";

/**
 * The middle column of the book page (PLAN 3.3): badges, the title and subtitle, the writers (each a link), the publisher, the edition
 * line and "Updated up to", the rating, a short description, the sets the book is in, and the wishlist and share row. On a phone the
 * price and the stock sit here too, because the buy card is replaced by the bottom bar.
 */
export function BookInfo({ book }: { book: BookDetail }) {
  const { t, locale } = useLocale();
  const edition = [
    book.edition,
    book.publishedYear ? formatNumber(book.publishedYear, locale).replace(/,/g, "") : null,
    book.pages ? t("shopStore.book.pagesCount", { count: formatNumber(book.pages, locale) }) : null,
  ].filter(Boolean);

  return (
    <div className="grid min-w-0 content-start gap-5">
      <div className="grid gap-3">
        <BookBadges badges={book.badges} limit={5} />
        <h1 className="text-title font-extrabold leading-tight text-text">{book.title}</h1>
        {book.subtitle ? <p className="text-body text-muted">{book.subtitle}</p> : null}
        {book.writers.length > 0 ? (
          <p className="flex flex-wrap gap-x-1 text-body font-semibold">
            {book.writers.map((writer, index) => (
              <span key={writer.id}>
                <Link href={`/books/writers/${writer.id}`} className="text-text-accent underline-offset-4 hover:underline">
                  {writerName(writer, locale)}
                </Link>
                {index < book.writers.length - 1 ? "," : null}
              </span>
            ))}
          </p>
        ) : null}
        {book.publisher ? <p className="text-meta text-muted">{book.publisher}</p> : null}
        {edition.length > 0 ? <p className="text-meta text-muted">{edition.join(" · ")}</p> : null}
        {book.updatedUpto ? (
          <p className="w-fit rounded-control bg-accent/10 px-3 py-2 text-label">
            <span className="text-muted">{t("shopStore.book.updatedUpto")} </span>
            <strong className="text-text">{book.updatedUpto}</strong>
          </p>
        ) : null}
        <RatingStars rating={book.rating} />
      </div>

      <div className="grid gap-3 lg:hidden">
        <PriceTag price={book.price} size="detail" />
        <AvailabilityLine availability={book.availability} stockLeft={book.stockLeft} />
      </div>

      {book.description ? (
        <div className="line-clamp-6 text-body text-text">
          <RichTextView value={book.description} />
        </div>
      ) : null}

      {book.sets.length > 0 ? (
        <section aria-label={t("shopStore.book.partOfSet")} className="grid gap-3">
          <h2 className="text-label font-bold text-text">{t("shopStore.book.partOfSet")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {book.sets.map((set) => (
              <li key={set.id}>
                <SetCard set={set} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <WishlistHeart bookId={book.id} />
        <ShareButton title={book.title} />
      </div>
    </div>
  );
}
