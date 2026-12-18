"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { TextInput } from "@/components/ui/text-input";
import { useLocale } from "@/i18n/locale-context";
import { writerName } from "@/components/shop/kit/shop-text";
import { toggled, type BookFilters } from "@/lib/api/shop/store";
import type { Facets, Lang } from "@/lib/api/shop/types";
import { formatMoney, formatNumber } from "@/lib/format";

/** The list length before "Show all" appears. */
const SHORT_LIST = 6;

export type Choice = { value: string; label: string; count?: number };

/**
 * One fold-out group of the filter (PLAN L3): its name, how many of its values are ticked, and "Clear" while any are. It starts open
 * when `open` is set or something in it is ticked. The native details element keeps it keyboard-usable with no script.
 */
function Group({ label, picked = 0, open = false, onClear, children }: { label: string; picked?: number; open?: boolean; onClear?: () => void; children: ReactNode }) {
  const { t, locale } = useLocale();
  return (
    <details open={open || picked > 0} className="group/filter min-w-0 border-b border-border py-1 last:border-b-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-control text-label font-bold text-text [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {label}
          {picked > 0 ? (
            <span className="rounded-full bg-action px-2 py-0.5 text-pill font-bold tabular-nums text-on-action">{formatNumber(picked, locale)}</span>
          ) : null}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-muted fx-transition duration-200 group-open/filter:rotate-180" />
      </summary>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 pb-3 pt-1">
        {children}
        {picked > 0 && onClear ? (
          <button type="button" onClick={onClear} className="min-h-9 justify-self-start text-meta font-semibold text-text-accent underline-offset-4 hover:underline">
            {t("shopStore.browse.clearGroup")}
          </button>
        ) : null}
      </div>
    </details>
  );
}

/** A tick box with its name and count. */
function Tick({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: (checked: boolean) => void }) {
  const { locale } = useLocale();
  return (
    <label className={cn("flex min-h-10 cursor-pointer items-center gap-3 rounded-control px-2 text-label fx-transition hover:bg-bg", checked ? "font-semibold text-text" : "text-text")}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-[18px] shrink-0 rounded accent-[var(--action)]" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined ? <span className="shrink-0 text-meta tabular-nums text-muted">{formatNumber(count, locale)}</span> : null}
    </label>
  );
}

/** Tick boxes for one list (subjects, writers…). A long list can be searched and opened in full; ticked values stay on top. */
function TickList({ label, choices, picked, onToggle, searchable = false }: { label: string; choices: Choice[]; picked: string[]; onToggle: (value: string) => void; searchable?: boolean }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const needle = query.trim().toLowerCase();
  const ordered = [...choices].sort((a, b) => Number(picked.includes(b.value)) - Number(picked.includes(a.value)));
  const matching = needle ? ordered.filter((choice) => choice.label.toLowerCase().includes(needle)) : ordered;
  const shown = all || needle || matching.length <= SHORT_LIST ? matching : matching.slice(0, Math.max(SHORT_LIST, picked.length));
  return (
    <>
      {searchable && choices.length > SHORT_LIST ? (
        <TextInput type="search" aria-label={t("shopStore.browse.find", { label })} placeholder={t("shopStore.browse.find", { label })} value={query} onChange={(event) => setQuery(event.target.value)} />
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {shown.map((choice) => (
          <Tick key={choice.value} label={choice.label} count={choice.count} checked={picked.includes(choice.value)} onChange={() => onToggle(choice.value)} />
        ))}
        {matching.length === 0 ? <p className="px-2 text-meta text-muted">{t("shopStore.browse.noneMatch")}</p> : null}
      </div>
      {!all && !needle && matching.length > shown.length ? (
        <button type="button" onClick={() => setAll(true)} className="min-h-9 justify-self-start px-2 text-meta font-semibold text-text-accent">
          {t("shopStore.browse.showAll", { count: formatNumber(matching.length, locale) })}
        </button>
      ) : null}
    </>
  );
}

/** The price: quick ranges as chips and the lowest and highest boxes, which take effect when the form is sent. */
function PriceFilter({ filters, facets, onChange }: { filters: BookFilters; facets?: Facets; onChange: (patch: Partial<BookFilters>) => void }) {
  const { t, locale } = useLocale();
  const money = (value: number) => (Number.isInteger(value) ? `৳${formatNumber(value, locale)}` : (formatMoney(value, locale) ?? ""));
  const quick: { key: string; min?: number; max?: number; label: string }[] = [
    { key: "under", max: 300, label: t("shopStore.browse.quick.under", { amount: money(300) }) },
    { key: "between", min: 300, max: 500, label: t("shopStore.browse.quick.between", { from: money(300), to: money(500) }) },
    { key: "above", min: 500, label: t("shopStore.browse.quick.above", { amount: money(500) }) },
  ];
  const isActive = (min?: number, max?: number) => filters.min === min && filters.max === max;
  // The boxes are reset by their key when the address changes, so they never hold a stale value.
  const boxes = `${filters.min ?? ""}-${filters.max ?? ""}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => {
      const value = String(form.get(name) ?? "").trim();
      const number = Number(value);
      return value === "" || !Number.isFinite(number) || number < 0 ? undefined : number;
    };
    onChange({ min: read("min"), max: read("max") });
  }

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {quick.map((range) => {
          const on = isActive(range.min, range.max);
          return (
            <button
              key={range.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ min: on ? undefined : range.min, max: on ? undefined : range.max })}
              className={cn(
                "min-h-9 rounded-full border px-3 text-meta font-semibold fx-transition",
                on ? "border-action bg-action text-on-action" : "border-border-control bg-card text-text hover:border-accent",
              )}
            >
              {range.label}
            </button>
          );
        })}
      </div>
      <form key={boxes} onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 text-meta text-muted">
          {t("shopStore.browse.lowest")}
          <TextInput className="w-full min-w-0" name="min" type="number" inputMode="numeric" min={0} placeholder={facets ? String(Math.floor(facets.priceMin)) : undefined} defaultValue={filters.min ?? ""} />
        </label>
        <label className="grid min-w-0 flex-1 gap-1 text-meta text-muted">
          {t("shopStore.browse.highest")}
          <TextInput className="w-full min-w-0" name="max" type="number" inputMode="numeric" min={0} placeholder={facets ? String(Math.ceil(facets.priceMax)) : undefined} defaultValue={filters.max ?? ""} />
        </label>
        <Button type="submit" variant="secondary" aria-label={t("shopStore.browse.applyPrice")} className="shrink-0 px-3">
          {t("shopStore.browse.go")}
        </Button>
      </form>
    </>
  );
}

/**
 * The browse filter (PLAN L3), as book stores lay it out: fold-out groups of tick boxes with counts, the price, the language, and the
 * stock and offer switches. Ticks in one group widen the list; groups narrow it. Every change goes straight to the list, which lives
 * in the address. The same panel serves the desktop column, the phone sheet and the home's Filters sheet.
 */
export function FilterPanel({ filters, facets, onChange }: { filters: BookFilters; facets: Facets | undefined; onChange: (next: BookFilters) => void }) {
  const { t, locale } = useLocale();
  const set = (patch: Partial<BookFilters>) => onChange({ ...filters, ...patch });
  const name = (item: { titleEn: string; titleBn: string }) => (locale === "bn" ? item.titleBn || item.titleEn : item.titleEn || item.titleBn);
  const langLabel = (value: Lang) => t(`shopStore.browse.lang.${value}`);
  const priceSet = filters.min !== undefined || filters.max !== undefined;
  const offers = Number(Boolean(filters.sale)) + Number(Boolean(filters.own));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      {(facets?.categories.length ?? 0) > 0 || filters.category ? (
        <Group label={t("shopStore.browse.category")} picked={filters.category?.length} open onClear={() => set({ category: undefined })}>
          <TickList
            label={t("shopStore.browse.category")}
            searchable
            choices={(facets?.categories ?? []).map((item) => ({ value: item.id, label: name(item), count: item.count }))}
            picked={filters.category ?? []}
            onToggle={(value) => set({ category: toggled(filters.category, value) })}
          />
        </Group>
      ) : null}
      {(facets?.tags.length ?? 0) > 0 || filters.tag ? (
        <Group label={t("shopStore.browse.tag")} picked={filters.tag?.length} open onClear={() => set({ tag: undefined })}>
          <TickList
            label={t("shopStore.browse.tag")}
            choices={(facets?.tags ?? []).map((item) => ({ value: item.id, label: name(item), count: item.count }))}
            picked={filters.tag ?? []}
            onToggle={(value) => set({ tag: toggled(filters.tag, value) })}
          />
        </Group>
      ) : null}
      <Group label={t("shopStore.browse.price")} picked={priceSet ? 1 : 0} open onClear={() => set({ min: undefined, max: undefined })}>
        <PriceFilter filters={filters} facets={facets} onChange={(patch) => set(patch)} />
      </Group>
      {(facets?.writers.length ?? 0) > 0 || filters.writer ? (
        <Group label={t("shopStore.browse.writer")} picked={filters.writer?.length} onClear={() => set({ writer: undefined })}>
          <TickList
            label={t("shopStore.browse.writer")}
            searchable
            choices={(facets?.writers ?? []).map((item) => ({ value: item.id, label: writerName(item, locale), count: item.count }))}
            picked={filters.writer ?? []}
            onToggle={(value) => set({ writer: toggled(filters.writer, value) })}
          />
        </Group>
      ) : null}
      {(facets?.publishers.length ?? 0) > 0 || filters.publisher ? (
        <Group label={t("shopStore.browse.publisher")} picked={filters.publisher?.length} onClear={() => set({ publisher: undefined })}>
          <TickList
            label={t("shopStore.browse.publisher")}
            searchable
            choices={(facets?.publishers ?? []).map((item) => ({ value: item.name, label: item.name, count: item.count }))}
            picked={filters.publisher ?? []}
            onToggle={(value) => set({ publisher: toggled(filters.publisher, value) })}
          />
        </Group>
      ) : null}
      <Group label={t("shopStore.browse.language")} picked={filters.lang ? 1 : 0} onClear={() => set({ lang: undefined })}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {(facets?.languages ?? [])
            .filter((item) => item.count > 0 || filters.lang === item.value)
            .map((item) => (
              <Tick key={item.value} label={langLabel(item.value)} count={item.count} checked={filters.lang === item.value} onChange={(on) => set({ lang: on ? item.value : undefined })} />
            ))}
        </div>
      </Group>
      <Group label={t("shopStore.browse.availability")} picked={filters.inStock ? 1 : 0} open onClear={() => set({ inStock: undefined })}>
        <Tick label={t("shopStore.browse.inStock")} count={facets?.inStock} checked={Boolean(filters.inStock)} onChange={(on) => set({ inStock: on || undefined })} />
      </Group>
      <Group label={t("shopStore.browse.offers")} picked={offers} open onClear={() => set({ sale: undefined, own: undefined })}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          <Tick label={t("shopStore.browse.onSale")} count={facets?.onSale} checked={Boolean(filters.sale)} onChange={(on) => set({ sale: on || undefined })} />
          <Tick label={t("shopStore.browse.own")} count={facets?.own} checked={Boolean(filters.own)} onChange={(on) => set({ own: on || undefined })} />
        </div>
      </Group>
    </div>
  );
}
