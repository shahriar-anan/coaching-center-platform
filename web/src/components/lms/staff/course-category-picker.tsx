"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { categoryChain, categoryPathLabel, childrenOf, treeRows } from "@/lib/api/lms/category-tree";
import type { LmsCategory } from "@/lib/api/lms/types";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

type Props = {
  categories: LmsCategory[];
  /** The chosen category (any depth), or null for no category. */
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
};

/**
 * Picks a course category at any depth, two ways. Type in the search box to list matching categories with their full path
 * ("Okay › Hey"); a pick there sets every level at once. Or choose level by level: one dropdown for the top categories, then one
 * for the subcategories of the chosen one, and so on while there are subcategories below.
 */
export function CourseCategoryPicker({ categories, value, onChange, disabled = false }: Props) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const results = q
    ? treeRows(categories).filter(({ category }) => `${category.titleEn} ${category.titleBn}`.toLowerCase().includes(q))
    : [];

  // The chosen path, top level first. Each row is one dropdown: its options, and the chosen id in it ("" when none is chosen yet).
  const chain = (value && categoryChain(categories, value)) || [];
  const rows: { parentId: string | null; selected: string }[] = [];
  let parentId: string | null = null;
  for (const category of chain) {
    rows.push({ parentId, selected: category.id });
    parentId = category.id;
  }
  // The level under the last chosen one, shown while there is something to choose in it; the top level when nothing is chosen.
  if (chain.length === 0 || childrenOf(categories, parentId).length > 0) {
    rows.push({ parentId, selected: "" });
  }

  return (
    <div className="grid gap-3">
      <SearchInput value={query} onChange={setQuery} placeholder={t("courses.staff.categorySearch")} />

      {q ? (
        <ul role="listbox" aria-label={t("courses.staff.category")} className="max-h-60 overflow-y-auto rounded-control border border-border bg-card">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-meta text-muted">{t("courses.staff.noCategoryMatch")}</li>
          ) : (
            results.map(({ category }) => (
              <li key={category.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={category.id === value}
                  disabled={disabled}
                  onClick={() => {
                    onChange(category.id);
                    setQuery("");
                  }}
                  className={cn("w-full px-3 py-2 text-start text-text fx-transition hover:bg-bg focus-visible:bg-bg disabled:opacity-60", !disabled && fx.tint, !disabled && fx.rowBar)}
                >
                  {categoryPathLabel(categories, category.id, locale)}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : (
        rows.map((row, index) => {
          const options = childrenOf(categories, row.parentId);
          const topLevel = row.parentId === null;
          return (
            <Select
              key={`${row.parentId ?? "top"}-${index}`}
              aria-label={t("courses.staff.category")}
              value={row.selected}
              disabled={disabled}
              onChange={(event) => onChange(event.target.value || null)}
            >
              {topLevel ? (
                <option value="">{t("courses.staff.noCategory")}</option>
              ) : (
                <option value="" disabled>
                  {t("courses.staff.chooseSubcategory")}
                </option>
              )}
              {options.map((category) => (
                <option key={category.id} value={category.id}>
                  {locale === "bn" ? category.titleBn : category.titleEn}
                </option>
              ))}
            </Select>
          );
        })
      )}
    </div>
  );
}
