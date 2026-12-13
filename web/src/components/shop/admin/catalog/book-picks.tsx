"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney } from "@/lib/format";
import { useStaffBooks, type BookFilter } from "@/lib/api/shop/admin-catalog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { StaffCover } from "./staff-file";

const ALL_BOOKS: BookFilter = { q: "", category: "", status: "", stock: "", sale: false, page: 0 };

/**
 * Books picked in order (a section or a set): the picks with up and down buttons and a remove, and a search that adds books.
 * A book's title and cover come from the catalogue page or the search, or from the set itself when it is already there.
 */
export function BookPicks({
  value,
  onChange,
  known,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Books the caller already knows (such as the set's own books), for titles and covers. */
  known?: Map<string, { title: string; coverUrl?: string | null; listPrice?: number }>;
}) {
  const { t, locale } = useLocale();
  const [search, setSearch] = useState("");
  const catalogue = useStaffBooks(ALL_BOOKS);
  const pool = useStaffBooks({ ...ALL_BOOKS, q: search.trim() });

  const lookup = new Map<string, { title: string; coverUrl?: string | null; listPrice?: number }>(known ?? []);
  for (const book of [...(catalogue.data?.items ?? []), ...(pool.data?.items ?? [])]) {
    lookup.set(book.id, { title: book.title, coverUrl: book.coverUrl, listPrice: book.listPrice });
  }
  const options = (pool.data?.items ?? []).filter((book) => !value.includes(book.id));

  function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="grid gap-3">
      {value.length === 0 ? <p className="text-meta text-muted">{t("shopCatalogAdmin.sets.noBooks")}</p> : null}
      <ol className="grid gap-2">
        {value.map((bookId, index) => {
          const book = lookup.get(bookId);
          return (
            <li key={bookId} className="flex items-center gap-2 rounded-control border border-border bg-bg p-2">
              <span className="block w-9 shrink-0">
                <StaffCover path={book?.coverUrl} title={book?.title ?? bookId} />
              </span>
              <span className="min-w-0 flex-1 truncate text-label font-semibold">{book?.title ?? bookId}</span>
              <span className="hidden text-meta tabular-nums text-muted sm:inline">{formatMoney(book?.listPrice ?? null, locale) ?? ""}</span>
              <Button size="sm" variant="ghost" aria-label={t("shopCatalogAdmin.common.moveUp")} disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowUp aria-hidden="true" className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("shopCatalogAdmin.common.moveDown")}
                disabled={index === value.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown aria-hidden="true" className="size-4" />
              </Button>
              <Button size="sm" variant="ghost" aria-label={t("shopCatalogAdmin.common.delete")} onClick={() => onChange(value.filter((id) => id !== bookId))}>
                <X aria-hidden="true" className="size-4" />
              </Button>
            </li>
          );
        })}
      </ol>

      <Field label={t("shopCatalogAdmin.storefront.pickBooksSearch")}>
        <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.storefront.pickBooksSearch")} />
      </Field>
      {options.length > 0 ? (
        <ul className="grid gap-2">
          {options.map((book) => (
            <li key={book.id} className="flex items-center gap-2 rounded-control border border-border px-2 py-2">
              <span className="block w-9 shrink-0">
                <StaffCover path={book.coverUrl} title={book.title} />
              </span>
              <span className="min-w-0 flex-1 truncate text-label">{book.title}</span>
              <Button size="sm" variant="secondary" onClick={() => onChange([...value, book.id])}>
                {t("shopCatalogAdmin.editor.writerAdd")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
