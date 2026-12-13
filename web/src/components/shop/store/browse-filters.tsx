"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { TextInput } from "@/components/ui/text-input";
import { useLocale } from "@/i18n/locale-context";
import { writerName } from "@/components/shop/kit/shop-text";
import type { BookFilters } from "@/lib/api/shop/store";
import type { Facets, Lang } from "@/lib/api/shop/types";
import { formatMoney, formatNumber } from "@/lib/format";

/** The list length before "Show all" appears. */
const SHORT_LIST = 8;

export type Choice = { value: string; label: string; count?: number };

const pressed = (active: boolean) =>
  cn(
    "flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3 text-left text-label fx-transition duration-150",
    active ? "bg-accent/15 font-bold text-text" : "text-text hover:bg-bg",
  );

/** A single choice from a list with counts. Pressing the chosen one again clears it. A long list can be searched and opened in full. */
function ChoiceList({
  label,
  choices,
  selected,
  onSelect,
  searchable = false,
}: {
  label: string;
  choices: Choice[];
  selected?: string;
  onSelect: (value: string | undefined) => void;
  searchable?: boolean;
}) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const matching = query.trim() ? choices.filter((choice) => choice.label.toLowerCase().includes(query.trim().toLowerCase())) : choices;
  const shown = all || matching.length <= SHORT_LIST ? matching : matching.slice(0, SHORT_LIST);
  if (choices.length === 0 && !selected) return null;
  return (
    <div className="grid gap-2">
      <p className="text-meta font-bold uppercase tracking-wide text-muted">{label}</p>
      {searchable && choices.length > SHORT_LIST ? (
        <TextInput
          type="search"
          aria-label={t("shopStore.browse.find", { label })}
          placeholder={t("shopStore.browse.find", { label })}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      ) : null}
      <ul className="grid gap-0.5">
        {shown.map((choice) => (
          <li key={choice.value}>
            <button type="button" aria-pressed={selected === choice.value} onClick={() => onSelect(selected === choice.value ? undefined : choice.value)} className={pressed(selected === choice.value)}>
              <span className="min-w-0 truncate">{choice.label}</span>
              {choice.count !== undefined ? <span className="shrink-0 text-meta tabular-nums text-muted">{formatNumber(choice.count, locale)}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {!all && matching.length > SHORT_LIST && !query.trim() ? (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 justify-self-start px-3 text-meta font-semibold text-text-accent">
          {t("shopStore.browse.showAll", { count: formatNumber(matching.length, locale) })}
        </button>
      ) : null}
    </div>
  );
}

/** A switch with a count: "In stock only", "On sale", "SYMAM LAW publications". */
function ToggleRow({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: (checked: boolean) => void }) {
  const { locale } = useLocale();
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 text-label text-text hover:bg-bg">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 shrink-0 accent-accent" />
      <span className="min-w-0 flex-1">{label}</span>
      {count !== undefined ? <span className="text-meta tabular-nums text-muted">{formatNumber(count, locale)}</span> : null}
    </label>
  );
}

/** The price: three quick ranges and the lowest and highest boxes, which take effect when the form is sent. */
function PriceFilter({ filters, onChange }: { filters: BookFilters; onChange: (patch: Partial<BookFilters>) => void }) {
  const { t, locale } = useLocale();
  const money = (value: number) => formatMoney(value, locale) ?? "";
  const quick: { key: "under" | "between" | "above"; min?: number; max?: number; label: string }[] = [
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
    <div className="grid gap-3">
      <p className="text-meta font-bold uppercase tracking-wide text-muted">{t("shopStore.browse.price")}</p>
      <div className="flex flex-wrap gap-2">
        {quick.map((range) => (
          <button
            key={range.key}
            type="button"
            aria-pressed={isActive(range.min, range.max)}
            onClick={() => onChange({ min: isActive(range.min, range.max) ? undefined : range.min, max: isActive(range.min, range.max) ? undefined : range.max })}
            className={cn(
              "min-h-11 rounded-full border px-3 text-meta font-semibold fx-transition",
              isActive(range.min, range.max) ? "border-accent bg-accent/15 text-text" : "border-border-control bg-card text-text hover:border-accent",
            )}
          >
            {range.label}
          </button>
        ))}
      </div>
      <form key={boxes} onSubmit={submit} className="grid grid-cols-2 items-end gap-2">
        <label className="grid gap-1 text-meta text-muted">
          {t("shopStore.browse.lowest")}
          <TextInput name="min" type="number" inputMode="numeric" min={0} defaultValue={filters.min ?? ""} />
        </label>
        <label className="grid gap-1 text-meta text-muted">
          {t("shopStore.browse.highest")}
          <TextInput name="max" type="number" inputMode="numeric" min={0} defaultValue={filters.max ?? ""} />
        </label>
        <div className="col-span-2">
          <Button type="submit" variant="secondary" fullWidth>
            {t("shopStore.browse.applyPrice")}
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Every filter of the browse page (PLAN 3.2). It shows the counts the server gives, and every change goes straight to the list: the list
 * is kept in the address. The same panel serves the desktop column and the phone sheet.
 */
export function FilterPanel({
  filters,
  facets,
  onChange,
}: {
  filters: BookFilters;
  facets: Facets | undefined;
  onChange: (next: BookFilters) => void;
}) {
  const { t, locale } = useLocale();
  const set = (patch: Partial<BookFilters>) => onChange({ ...filters, ...patch });
  const langLabel = (value: Lang) => t(`shopStore.browse.lang.${value}`);

  return (
    <div className="grid gap-6">
      <ChoiceList
        label={t("shopStore.browse.category")}
        choices={(facets?.categories ?? []).map((item) => ({ value: item.id, label: locale === "bn" ? item.titleBn || item.titleEn : item.titleEn || item.titleBn, count: item.count }))}
        selected={filters.category}
        onSelect={(category) => set({ category })}
      />
      <ChoiceList
        label={t("shopStore.browse.tag")}
        choices={(facets?.tags ?? []).map((item) => ({ value: item.id, label: locale === "bn" ? item.titleBn || item.titleEn : item.titleEn || item.titleBn, count: item.count }))}
        selected={filters.tag}
        onSelect={(tag) => set({ tag })}
      />
      <ChoiceList
        label={t("shopStore.browse.writer")}
        searchable
        choices={(facets?.writers ?? []).map((item) => ({ value: item.id, label: writerName(item, locale), count: item.count }))}
        selected={filters.writer}
        onSelect={(writer) => set({ writer })}
      />
      <ChoiceList
        label={t("shopStore.browse.publisher")}
        searchable
        choices={(facets?.publishers ?? []).map((item) => ({ value: item.name, label: item.name, count: item.count }))}
        selected={filters.publisher}
        onSelect={(publisher) => set({ publisher })}
      />
      <PriceFilter filters={filters} onChange={(patch) => set(patch)} />
      <div className="grid gap-1">
        <ToggleRow label={t("shopStore.browse.inStock")} count={facets?.inStock} checked={Boolean(filters.inStock)} onChange={(inStock) => set({ inStock: inStock || undefined })} />
        <ToggleRow label={t("shopStore.browse.onSale")} count={facets?.onSale} checked={Boolean(filters.sale)} onChange={(sale) => set({ sale: sale || undefined })} />
        <ToggleRow label={t("shopStore.browse.own")} count={facets?.own} checked={Boolean(filters.own)} onChange={(own) => set({ own: own || undefined })} />
      </div>
      <ChoiceList
        label={t("shopStore.browse.language")}
        choices={(facets?.languages ?? []).map((item) => ({ value: item.value, label: langLabel(item.value), count: item.count }))}
        selected={filters.lang}
        onSelect={(lang) => set({ lang: lang as Lang | undefined })}
      />
    </div>
  );
}
