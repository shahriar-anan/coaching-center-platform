"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";
import { BookCard } from "@/components/shop/kit/book-card";
import { ShelfRow } from "@/components/shop/kit/shelf-row";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";
import { FREE_BOOKS, titleOf, writerName } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ErrorState } from "@/components/ui/error-state";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import {
  BOOK_SORTS,
  bookParams,
  filterCount,
  parseBookFilters,
  toggled,
  useBooks,
  useShopCategories,
  type BookFilters,
  type BookSort,
} from "@/lib/api/shop/store";
import type { Facets } from "@/lib/api/shop/types";
import { formatMoney, formatNumber } from "@/lib/format";
import { MaterialsList } from "@/components/content/materials/materials-page";
import { FilterPanel } from "./browse-filters";

const BROWSE = "/books/browse";

const showButton = (active: boolean) =>
  cn(
    "flex min-h-11 w-full items-center rounded-control px-3 text-left text-label fx-transition duration-150",
    active ? "bg-accent/15 font-bold text-text" : "text-text hover:bg-bg",
  );

/** The filter column on a laptop: a card that stays in view while the list scrolls, scrolling on its own when it is taller. */
const PANEL =
  "hidden lg:sticky lg:top-24 lg:grid lg:max-h-[calc(100dvh-7rem)] lg:content-start lg:gap-3 lg:grid-cols-[minmax(0,1fr)] lg:overflow-y-auto lg:overflow-x-hidden lg:rounded-card lg:border lg:border-border lg:bg-card lg:p-4 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden";

/** The head of the filter column: its name and "Clear all" while anything is chosen. */
function PanelHead({ inUse, onClear }: { inUse: number; onClear: () => void }) {
  const { t } = useLocale();
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
      <p className="text-card-title font-extrabold text-text">{t("shopStore.browse.filters")}</p>
      {inUse > 0 ? (
        <button type="button" onClick={onClear} className="min-h-9 text-meta font-semibold text-text-accent underline-offset-4 hover:underline">
          {t("shopStore.browse.clearAll")}
        </button>
      ) : null}
    </div>
  );
}

/** The first filter: books for sale, or the free PDFs. Changing it starts the list afresh. */
function ShowChoice({ free, onChange }: { free: boolean; onChange: (free: boolean) => void }) {
  const { t } = useLocale();
  return (
    <div role="group" aria-label={t("shopStore.browse.show")} className="grid gap-1 border-b border-border pb-3">
      <p className="text-label font-bold text-text">{t("shopStore.browse.show")}</p>
      <div className="grid gap-0.5">
        <button type="button" aria-pressed={!free} onClick={() => onChange(false)} className={showButton(!free)}>
          {t("shopStore.browse.forSale")}
        </button>
        <button type="button" aria-pressed={free} onClick={() => onChange(true)} className={showButton(free)}>
          {t("shopStore.browse.free")}
        </button>
      </div>
    </div>
  );
}

function addressFor(filters: BookFilters): string {
  const query = bookParams(filters).toString();
  return query ? `${BROWSE}?${query}` : BROWSE;
}

/** The filters in use, each with a remove button. The labels come from the facets, so they read as the names do. */
function ActiveFilters({ filters, facets, onChange }: { filters: BookFilters; facets: Facets | undefined; onChange: (next: BookFilters) => void }) {
  const { t, locale } = useLocale();
  const name = (value: { titleEn: string; titleBn: string }) => titleOf(value, locale);
  const chips: { key: string; label: string; remove: BookFilters }[] = [];
  const without = (patch: Partial<BookFilters>) => ({ ...filters, ...patch });

  if (filters.q) chips.push({ key: "q", label: `“${filters.q}”`, remove: without({ q: undefined }) });
  for (const id of filters.category ?? []) {
    const found = facets?.categories.find((item) => item.id === id);
    chips.push({ key: `category-${id}`, label: found ? name(found) : t("shopStore.browse.category"), remove: without({ category: toggled(filters.category, id) }) });
  }
  for (const id of filters.tag ?? []) {
    const found = facets?.tags.find((item) => item.id === id);
    chips.push({ key: `tag-${id}`, label: found ? name(found) : t("shopStore.browse.tag"), remove: without({ tag: toggled(filters.tag, id) }) });
  }
  for (const id of filters.writer ?? []) {
    const found = facets?.writers.find((item) => item.id === id);
    chips.push({ key: `writer-${id}`, label: found ? writerName(found, locale) : t("shopStore.browse.writer"), remove: without({ writer: toggled(filters.writer, id) }) });
  }
  for (const value of filters.publisher ?? []) {
    chips.push({ key: `publisher-${value}`, label: value, remove: without({ publisher: toggled(filters.publisher, value) }) });
  }
  if (filters.min !== undefined || filters.max !== undefined) {
    const from = formatMoney(filters.min ?? 0, locale) ?? "";
    const to = formatMoney(filters.max ?? 0, locale) ?? "";
    const label =
      filters.min !== undefined && filters.max !== undefined
        ? t("shopStore.browse.quick.between", { from, to })
        : filters.max !== undefined
          ? t("shopStore.browse.quick.under", { amount: to })
          : t("shopStore.browse.quick.above", { amount: from });
    chips.push({ key: "price", label, remove: without({ min: undefined, max: undefined }) });
  }
  if (filters.lang) chips.push({ key: "lang", label: t(`shopStore.browse.lang.${filters.lang}`), remove: without({ lang: undefined }) });
  if (filters.inStock) chips.push({ key: "inStock", label: t("shopStore.browse.inStock"), remove: without({ inStock: undefined }) });
  if (filters.sale) chips.push({ key: "sale", label: t("shopStore.browse.onSale"), remove: without({ sale: undefined }) });
  if (filters.own) chips.push({ key: "own", label: t("shopStore.browse.own"), remove: without({ own: undefined }) });

  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onChange(chip.remove)}
          aria-label={t("shopStore.browse.remove", { label: chip.label })}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 text-meta font-semibold text-text fx-transition hover:bg-accent/20"
        >
          <span>{chip.label}</span>
          <X aria-hidden="true" className="size-4" />
        </button>
      ))}
      <Button variant="ghost" onClick={() => onChange({})}>
        {t("shopStore.browse.clearAll")}
      </Button>
    </div>
  );
}

/** When the search finds nothing: a close title if there is one, then the subjects and the best sellers (PLAN 3.2). */
function NoResults({ didYouMean, onSearch }: { didYouMean?: string | null; onSearch: (q: string) => void }) {
  const { t, locale } = useLocale();
  const categories = useShopCategories();
  const best = useBooks({ sort: "BEST" });
  const bestBooks = best.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="grid gap-6">
      <ShopEmpty message={t("shopStore.browse.noResults")}>
        <p className="text-meta text-muted">{t("shopStore.browse.noResultsBrowse")}</p>
      </ShopEmpty>
      {didYouMean ? (
        <div>
          <Button variant="secondary" onClick={() => onSearch(didYouMean)}>
            {t("shopStore.browse.didYouMean", { title: didYouMean })}
          </Button>
        </div>
      ) : null}
      {categories.data && categories.data.length > 0 ? (
        <section aria-label={t("shopStore.browse.tryHere")} className="grid gap-3">
          <h2 className="text-card-title font-extrabold text-text">{t("shopStore.browse.tryHere")}</h2>
          <ul className="flex flex-wrap gap-2">
            {categories.data.map((category) => (
              <li key={category.id}>
                <Link
                  href={`${BROWSE}?${bookParams({ category: [category.id] }).toString()}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-border-control bg-card px-4 text-meta font-semibold text-text fx-transition hover:border-accent"
                >
                  {titleOf(category, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {bestBooks.length > 0 ? (
        <ShelfRow title={t("shopStore.home.bestHeading")} seeAllHref={`${BROWSE}?sort=BEST`}>
          {bestBooks.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </ShelfRow>
      ) : null}
    </div>
  );
}

/**
 * The browse page (PLAN 3.2). Every filter is kept in the address, so a link or Back returns to the same list. A desktop shows the
 * filters in a column; a phone opens them in a sheet that ends with "Show N books". The list comes 24 at a time.
 */
export function BrowsePage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const filters = parseBookFilters(params);
  const free = params.get("type") === "free";
  const [sheetOpen, setSheetOpen] = useState(false);
  const books = useBooks(filters);

  const first = books.data?.pages[0];
  const facets = first?.facets;
  const total = first?.total ?? 0;
  const items = books.data?.pages.flatMap((page) => page.items) ?? [];
  const sort: BookSort = filters.sort ?? (filters.q ? "RELEVANCE" : "NEWEST");
  const sortChoices = BOOK_SORTS.filter((value) => value !== "RELEVANCE" || Boolean(filters.q));
  const inUse = filterCount(filters);

  function update(next: BookFilters) {
    router.replace(addressFor(next), { scroll: false });
  }

  function choose(nextFree: boolean) {
    if (nextFree === free) return;
    router.replace(nextFree ? FREE_BOOKS : BROWSE, { scroll: false });
  }

  if (free) {
    return (
      <div className="grid gap-6">
        <header className="grid gap-1">
          <h1 className="text-title font-extrabold text-text">{t("shopStore.browse.freeTitle")}</h1>
          <p className="text-body text-muted">{t("shopStore.browse.freeLead")}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <aside aria-label={t("shopStore.browse.filters")} className={PANEL}>
            <PanelHead inUse={0} onClear={() => undefined} />
            <ShowChoice free onChange={choose} />
          </aside>
          <div className="grid min-w-0 content-start gap-4">
            <div className="lg:hidden">
              <Button variant="secondary" onClick={() => setSheetOpen(true)}>
                {t("shopStore.browse.filters")}
              </Button>
            </div>
            <MaterialsList wide={false} />
          </div>
        </div>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={t("shopStore.browse.filters")}>
          <div className="grid gap-6">
            <ShowChoice
              free
              onChange={(next) => {
                setSheetOpen(false);
                choose(next);
              }}
            />
            <Button fullWidth variant="secondary" onClick={() => setSheetOpen(false)}>
              {t("shopStore.browse.close")}
            </Button>
          </div>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-4">
        <h1 className="text-title font-extrabold text-text">{t("shopStore.browse.title")}</h1>
        <SearchInput
          value={filters.q ?? ""}
          placeholder={t("shopStore.search.placeholder")}
          onChange={(value) => update({ ...filters, q: value.trim() || undefined })}
        />
      </header>

      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label={t("shopStore.browse.filters")} className={PANEL}>
          <PanelHead inUse={inUse} onClear={() => update({ sort: filters.sort })} />
          <ShowChoice free={false} onChange={choose} />
          <FilterPanel filters={filters} facets={facets} onChange={update} />
        </aside>

        <div className="grid min-w-0 content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" className="lg:hidden" onClick={() => setSheetOpen(true)}>
                {inUse > 0 ? `${t("shopStore.browse.filters")} (${formatNumber(inUse, locale)})` : t("shopStore.browse.filters")}
              </Button>
              <p aria-live="polite" className="text-label font-semibold text-text">
                {total === 1 ? t("shopStore.browse.countOne") : t("shopStore.browse.count", { count: total })}
              </p>
            </div>
            <label className="flex items-center gap-2 text-meta text-muted">
              <span>{t("shopStore.browse.sort")}</span>
              <Select value={sort} onChange={(event) => update({ ...filters, sort: event.target.value as BookSort })}>
                {sortChoices.map((value) => (
                  <option key={value} value={value}>
                    {t(`shopStore.browse.sortOptions.${value}`)}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <ActiveFilters filters={filters} facets={facets} onChange={update} />

          {books.isPending ? <Skeleton variant="card" count={6} height="h-64" /> : null}
          {books.isError ? <ErrorState message={t("shopCommon.loadFailed")} error={books.error} onRetry={() => void books.refetch()} /> : null}

          {books.isSuccess && items.length === 0 ? <NoResults didYouMean={first?.didYouMean} onSearch={(q) => update({ ...filters, q })} /> : null}

          {items.length > 0 ? (
            <>
              <ul aria-busy={books.isFetching} className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4", books.isPlaceholderData && "opacity-60")}>
                {items.map((book) => (
                  <li key={book.id}>
                    <BookCard book={book} />
                  </li>
                ))}
              </ul>
              {books.hasNextPage ? (
                <div className="flex justify-center">
                  <Button variant="secondary" loading={books.isFetchingNextPage} onClick={() => void books.fetchNextPage()}>
                    {t("shopStore.browse.loadMore")}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={t("shopStore.browse.filters")}>
        <div className="grid gap-6">
          <ShowChoice
            free={false}
            onChange={(next) => {
              setSheetOpen(false);
              choose(next);
            }}
          />
          <FilterPanel filters={filters} facets={facets} onChange={update} />
          <Button fullWidth onClick={() => setSheetOpen(false)}>
            {t("shopStore.browse.showBooks", { count: total })}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
