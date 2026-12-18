"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { WishlistHeart } from "@/components/shop/buy/wishlist-heart";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { shopSrc } from "@/lib/api/shop/client";
import type { BookCard as Book } from "@/lib/api/shop/types";
import { AvailabilityLine } from "./availability-line";
import { BookCover } from "./book-cover";
import { CardBadge } from "./card-badge";
import { PriceTag } from "./price-tag";
import { RatingStars } from "./rating-stars";
import { bookPath, writerNames } from "./shop-text";

/**
 * A book in a grid or a shelf (PLAN K5, L5), shaped like the site's course cards: a wide picture frame with the cover standing in it
 * over a blurred copy of itself, then the title, writers and rating, and a footer line with the price and a cart button. One badge
 * and the save heart sit on the frame. Stock shows only when it is low or gone; a sold-out book dims and its button (a bell) opens
 * the book's page, where the visitor can ask to be told when it is back. `variant="row"` is the compact horizontal form for narrow
 * lists.
 */
export function BookCard({
  book,
  variant = "tile",
  showAdd = true,
  className,
}: {
  book: Book;
  variant?: "tile" | "row";
  showAdd?: boolean;
  className?: string;
}) {
  const { t, locale } = useLocale();
  const writers = writerNames(book.writers, locale);
  const row = variant === "row";
  const out = book.availability === "OUT_OF_STOCK";
  const stock = book.availability === "IN_STOCK" ? null : <AvailabilityLine availability={book.availability} stockLeft={book.stockLeft} />;

  let buy: React.ReactNode = null;
  if (showAdd && out) {
    buy = (
      <Link
        href={bookPath(book.id)}
        aria-label={t("shopCommon.notifyMe")}
        title={t("shopCommon.notifyMe")}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-control border border-border-control bg-bg text-muted fx-transition hover:border-accent hover:text-text-accent"
      >
        <Bell aria-hidden="true" className="size-5" />
      </Link>
    );
  } else if (showAdd) {
    buy = <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="icon" />;
  }

  if (row) {
    return (
      <article className={cn("group relative flex min-w-0 gap-3 overflow-hidden rounded-card border border-border bg-card p-3 fx-transition duration-200", fx.borderAccent, className)}>
        <Link href={bookPath(book.id)} className={cn("block w-20 shrink-0", out && "opacity-70 grayscale-[60%]")}>
          <BookCover src={book.coverUrl} title={book.title} writers={writers} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link href={bookPath(book.id)} className="grid min-w-0 gap-0.5">
            <span className="line-clamp-2 text-body font-bold leading-snug text-text group-hover:text-text-accent">{book.title}</span>
            {writers ? <span className="line-clamp-1 text-meta text-muted">{writers}</span> : null}
          </Link>
          {stock}
          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
            <PriceTag price={book.price} size="tile" />
            {buy}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card fx-transition duration-200 ease-out",
        fx.liftCard,
        fx.borderAccent,
        className,
      )}
    >
      <div className="relative">
        <Link
          href={bookPath(book.id)}
          tabIndex={-1}
          aria-hidden="true"
          className={cn(
            "relative block aspect-square overflow-hidden bg-[color-mix(in_oklab,var(--accent)_14%,var(--card))] sm:aspect-[5/4]",
            out && "opacity-70 grayscale-[60%]",
          )}
        >
          {book.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a decorative, blurred copy of the cover behind it.
            <img src={shopSrc(book.coverUrl)} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover opacity-55 blur-2xl" />
          ) : null}
          <span className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent" />
          <span className="absolute inset-y-[7%] left-1/2 aspect-[2/3] -translate-x-1/2 fx-transition duration-300 group-hover:-translate-y-1">
            <BookCover src={book.coverUrl} title={book.title} writers={writers} className="h-full shadow-elev-3" />
          </span>
        </Link>
        <CardBadge book={book} className="pointer-events-none absolute start-2.5 top-2.5" />
        <WishlistHeart bookId={book.id} compact className="absolute end-2 top-2" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
        <Link href={bookPath(book.id)} className="grid min-w-0 gap-0.5">
          <span className="line-clamp-2 text-body font-bold leading-snug text-text group-hover:text-text-accent">{book.title}</span>
          {writers ? <span className="line-clamp-1 text-meta text-muted">{writers}</span> : null}
        </Link>
        <RatingStars rating={book.rating} className="hidden sm:flex" />
        {stock}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2.5">
          <PriceTag price={book.price} size="tile" />
          {buy}
        </div>
      </div>
    </article>
  );
}
