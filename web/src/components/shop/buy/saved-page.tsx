"use client";

import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useWishlist } from "@/lib/api/shop/buy";
import { BookCard } from "@/components/shop/kit/book-card";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";
import { WishlistHeart } from "./wishlist-heart";

/**
 * The student's Wish List of books: the book cards, each with its heart to take the book off. It is the page `/books/saved`, and
 * the "Books" tab of the Wish List page when `embedded` (the tab already has its heading).
 */
export function SavedBooks({ embedded = false }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const wishlist = useWishlist();
  const books = wishlist.data ?? [];

  return (
    <div className="grid gap-5">
      {embedded ? null : (
        <header className="grid gap-1">
          <h1 className="text-title font-extrabold text-text">{t("shopBuy.saved.title")}</h1>
          {wishlist.data ? <p className="text-meta text-muted">{t("shopBuy.saved.count", { count: formatNumber(books.length, locale) })}</p> : null}
        </header>
      )}

      {wishlist.isError ? <ErrorState onRetry={() => void wishlist.refetch()} error={wishlist.error} /> : null}
      {wishlist.isPending ? <Skeleton variant="card" count={3} /> : null}

      {wishlist.data && books.length === 0 ? (
        <ShopEmpty message={t("shopBuy.saved.empty")}>
          <p className="max-w-prose text-meta text-muted">{t("shopBuy.saved.emptyBody")}</p>
          <Button variant="secondary" href="/books/browse">
            {t("shopBuy.saved.browse")}
          </Button>
        </ShopEmpty>
      ) : null}

      {books.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {books.map((book) => (
            <li key={book.id} className="relative min-w-0">
              <BookCard book={book} />
              <WishlistHeart bookId={book.id} className="absolute end-3 top-3 z-10 bg-card" />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
