"use client";

import { BookCard } from "@/components/shop/kit/book-card";
import { ShelfRow } from "@/components/shop/kit/shelf-row";
import { useLocale } from "@/i18n/locale-context";
import type { Related } from "@/lib/api/shop/types";
import { bookParams } from "@/lib/api/shop/store";
import { useRecentBooks } from "./recent-books";

/**
 * The rows under a book: often bought together, more by the writer, more in the subject, and the books the visitor opened lately. A row
 * with no books is left out. "See all" opens the browse page with that filter.
 */
export function BookShelves({ bookId, related, categoryId, writerIds }: { bookId: string; related?: Related; categoryId?: string | null; writerIds: string[] }) {
  const { t } = useLocale();
  const recent = useRecentBooks(bookId);
  const rows: { key: string; title: string; books: Related["boughtTogether"]; seeAll: string | null }[] = [
    { key: "bought", title: t("shopStore.book.shelves.boughtTogether"), books: related?.boughtTogether ?? [], seeAll: null },
    {
      key: "writer",
      title: t("shopStore.book.shelves.byWriter"),
      books: related?.byWriter ?? [],
      seeAll: writerIds[0] ? `/books/browse?${bookParams({ writer: [writerIds[0]] }).toString()}` : null,
    },
    {
      key: "category",
      title: t("shopStore.book.shelves.inCategory"),
      books: related?.inCategory ?? [],
      seeAll: categoryId ? `/books/browse?${bookParams({ category: [categoryId] }).toString()}` : null,
    },
  ];

  return (
    <div className="grid gap-6">
      {rows.filter((row) => row.books.length > 0).map((row, position) => (
        <ShelfRow key={row.key} title={row.title} seeAllHref={row.seeAll} tone={position % 2 === 1 ? "tint" : "plain"}>
          {row.books.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </ShelfRow>
      ))}
      <ShelfRow title={t("shopStore.book.shelves.recent")}>
        {recent.map((book) => (
          <BookCard key={book.id} book={book} />
        ))}
      </ShelfRow>
    </div>
  );
}
