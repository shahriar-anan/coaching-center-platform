"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { WishlistHeart } from "@/components/shop/buy/wishlist-heart";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import type { BookCard as Book } from "@/lib/api/shop/types";
import { AvailabilityLine } from "./availability-line";
import { BookCover } from "./book-cover";
import { CardBadge } from "./card-badge";
import { PriceTag } from "./price-tag";
import { RatingStars } from "./rating-stars";
import { bookPath, writerNames } from "./shop-text";

/**
 * A book in a grid or a shelf (PLAN K5): the cover with one badge and the save heart, the title, writers and rating, then the price
 * and the buy button at the foot, so a row of cards lines up. Stock shows only when it is low or gone. A laptop gets a full-width
 * "Add to Cart"; a phone gets a cart button beside the price. A sold-out book dims and links to its page, where the visitor can ask
 * to be told when it is back. `variant="row"` is the compact horizontal form for narrow lists.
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
  let phoneBuy: React.ReactNode = null;
  if (showAdd && out) {
    buy = (
      <Button variant="secondary" size="sm" fullWidth href={bookPath(book.id)} className={row ? "" : "hidden sm:inline-flex"}>
        <Bell aria-hidden="true" className="size-4" />
        {t("shopCommon.notifyMe")}
      </Button>
    );
    phoneBuy = row ? null : (
      <Link
        href={bookPath(book.id)}
        aria-label={t("shopCommon.notifyMe")}
        title={t("shopCommon.notifyMe")}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-control border border-border-control bg-bg text-muted sm:hidden"
      >
        <Bell aria-hidden="true" className="size-5" />
      </Link>
    );
  } else if (showAdd) {
    buy = (
      <div className={row ? "" : "hidden sm:block"}>
        <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="card" />
      </div>
    );
    phoneBuy = row ? null : (
      <span className="sm:hidden">
        <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="icon" />
      </span>
    );
  }

  return (
    <article
      className={cn(
        "group relative flex min-w-0 overflow-hidden rounded-card border border-border bg-card fx-transition duration-200 ease-out",
        fx.liftCard,
        fx.borderAccent,
        row ? "gap-3 p-3" : "h-full flex-col",
        className,
      )}
    >
      <div className={cn("relative", row ? "w-20 shrink-0" : "bg-inset p-2.5 sm:p-3")}>
        <Link href={bookPath(book.id)} className={cn("block", out && "opacity-70 grayscale-[60%]")}>
          <BookCover src={book.coverUrl} title={book.title} writers={writers} />
        </Link>
        {row ? null : <CardBadge book={book} className="pointer-events-none absolute start-4 top-4 sm:start-5 sm:top-5" />}
        {row ? null : <WishlistHeart bookId={book.id} compact className="absolute end-3.5 top-3.5 sm:end-4.5 sm:top-4.5" />}
      </div>
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1", row ? "" : "p-3 pt-2.5")}>
        <Link href={bookPath(book.id)} className="grid min-w-0 gap-0.5">
          <span className="line-clamp-2 text-body font-bold leading-snug text-text group-hover:text-text-accent">{book.title}</span>
          {writers ? <span className="line-clamp-1 text-meta text-muted">{writers}</span> : null}
        </Link>
        <RatingStars rating={book.rating} className="hidden sm:flex" />
        {stock}
        <div className="mt-auto grid gap-2 pt-1.5">
          <div className="flex items-center justify-between gap-2">
            <PriceTag price={book.price} size="tile" />
            {phoneBuy}
          </div>
          {buy}
        </div>
      </div>
    </article>
  );
}
