"use client";

import Link from "next/link";
import { useState } from "react";
import { BookMarked, LayoutGrid } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { SearchInput } from "@/components/ui/search-input";
import { titleOf } from "@/components/shop/kit/shop-text";
import { useLocale } from "@/i18n/locale-context";
import { bookParams } from "@/lib/api/shop/store";
import type { CategoryCount } from "@/lib/api/shop/types";
import { formatNumber } from "@/lib/format";

const subjectHref = (id: string) => `/books/browse?${bookParams({ category: [id] }).toString()}`;

/** Every subject in a dialog, with a search, each with its book count. */
function AllSubjects({ categories, open, onOpenChange }: { categories: CategoryCount[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle ? categories.filter((category) => titleOf(category, locale).toLowerCase().includes(needle)) : categories;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("shopStore.home.allCategories")} className="sm:max-w-2xl">
      <div className="grid gap-4">
        {categories.length > 8 ? <SearchInput value={query} onChange={setQuery} placeholder={t("shopStore.browse.find", { label: t("shopStore.browse.category") })} /> : null}
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map((category) => (
            <li key={category.id}>
              <Link
                href={subjectHref(category.id)}
                onClick={() => onOpenChange(false)}
                className="flex min-h-12 items-center gap-3 rounded-control border border-border bg-card px-3 py-2 fx-transition hover:border-accent"
              >
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-control bg-accent/12 text-text-accent">
                  <BookMarked className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-label font-semibold text-text">{titleOf(category, locale)}</span>
                <span className="text-meta tabular-nums text-muted">{formatNumber(category.count, locale)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {shown.length === 0 ? <p className="text-meta text-muted">{t("shopStore.browse.noneMatch")}</p> : null}
      </div>
    </Dialog>
  );
}

/**
 * The subjects in one line (PLAN L4): "All Subjects" first, which opens the full list, then each subject as a chip with its book count.
 * The line never wraps, so many subjects never push the shelves down; on a phone it swipes, on a laptop the chips that do not fit are
 * reached through "All Subjects".
 */
export function CategoryTiles({ categories }: { categories: CategoryCount[] }) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  if (categories.length === 0) return null;
  return (
    <nav aria-label={t("shopStore.home.categories")} className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-action px-4 text-label font-bold text-on-action shadow-[inset_0_-2px_0_var(--accent)] fx-transition hover:brightness-110"
      >
        <LayoutGrid aria-hidden="true" className="size-4" />
        {t("shopStore.home.allCategories")}
      </button>
      <ul className="-me-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pe-4 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] sm:me-0 sm:flex-wrap sm:overflow-hidden sm:pe-0 sm:[mask-image:none] sm:h-10 [&::-webkit-scrollbar]:hidden">
        {categories.map((category) => (
          <li key={category.id} className="shrink-0">
            <Link
              href={subjectHref(category.id)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border-control bg-card px-3.5 text-meta font-semibold text-text fx-transition hover:border-accent hover:text-text-accent"
            >
              {titleOf(category, locale)}
              <span className="rounded-full bg-bg px-1.5 text-pill tabular-nums text-muted">{formatNumber(category.count, locale)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <AllSubjects categories={categories} open={open} onOpenChange={setOpen} />
    </nav>
  );
}
