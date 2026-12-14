"use client";

import Link from "next/link";
import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import type { BookCard as Book } from "@/lib/api/shop/types";
import { AvailabilityLine } from "./availability-line";
import { BookBadges } from "./book-badges";
import { BookCover } from "./book-cover";
import { PriceTag } from "./price-tag";
import { RatingStars } from "./rating-stars";
import { bookPath, writerNames } from "./shop-text";

/**
 * A book in a grid or a shelf: cover, title, writers, rating, price, stock and "Add to cart". The cover and title open the book;
 * the button sits outside the link. `variant="row"` is the compact horizontal form for narrow lists.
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
  const { locale } = useLocale();
  const writers = writerNames(book.writers, locale);
  const row = variant === "row";
  const add =
    showAdd ? (
      <AddToCart item={{ kind: "BOOK", id: book.id }} available={book.availability !== "OUT_OF_STOCK"} variant="card" />
    ) : null;
  return (
    <article
      className={cn(
        "group flex min-w-0 overflow-hidden rounded-card border border-border bg-card fx-transition duration-200 ease-out",
        fx.liftCard,
        fx.borderAccent,
        row ? "gap-3 p-3" : "h-full flex-col",
        className,
      )}
    >
      <Link href={bookPath(book.id)} className={cn("relative block", row ? "w-20 shrink-0" : "bg-inset p-3")}>
        <BookCover src={book.coverUrl} title={book.title} writers={writers} />
        {row ? null : <BookBadges badges={book.badges} className="absolute start-4 top-4" />}
      </Link>
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5", row ? "" : "p-3")}>
        <Link href={bookPath(book.id)} className="grid min-w-0 gap-0.5">
          <span className="line-clamp-2 text-body font-bold leading-snug text-text group-hover:text-text-accent">{book.title}</span>
          {writers ? <span className="line-clamp-1 text-meta text-muted">{writers}</span> : null}
        </Link>
        <RatingStars rating={book.rating} />
        <div className="mt-auto grid gap-1.5 pt-1">
          <PriceTag price={book.price} />
          <AvailabilityLine availability={book.availability} stockLeft={book.stockLeft} />
          {add}
        </div>
      </div>
    </article>
  );
}
