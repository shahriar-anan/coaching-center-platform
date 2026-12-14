"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { useStaffBooks, type BookFilter } from "@/lib/api/shop/admin-catalog";
import type { StaffBookRow } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";

const ANY_BOOK: BookFilter = { q: "", category: "", status: "", stock: "", sale: false, page: 0 };

/**
 * Finds one book by title, writer, publisher or ISBN, to filter a list. The caller gives the caption shown under the search
 * (for example "All books" or the picked book's moves) and the label of the button that shows all books again.
 */
export function BookFinder({
  picked,
  onPick,
  onClear,
  caption,
  clearLabel,
}: {
  picked: StaffBookRow | null;
  onPick: (row: StaffBookRow) => void;
  onClear: () => void;
  caption: string;
  clearLabel: string;
}) {
  const { t } = useLocale();
  const [search, setSearch] = useState("");
  const query = search.trim();
  const found = useStaffBooks({ ...ANY_BOOK, q: query });

  return (
    <div className="grid gap-3">
      <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.books.search")} />
      {query ? (
        <ul className="grid gap-1" aria-label={t("shopCatalogAdmin.books.search")}>
          {(found.data?.items ?? []).map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(row);
                  setSearch("");
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-left hover:bg-bg"
              >
                <span className="font-semibold">{row.title}</span>
                <span className="text-meta text-muted">{row.writers}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label font-semibold">{caption}</p>
        {picked ? (
          <Button variant="ghost" onClick={onClear}>
            {clearLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
