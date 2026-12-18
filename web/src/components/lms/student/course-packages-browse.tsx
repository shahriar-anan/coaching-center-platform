"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatNumber, pickTitle } from "@/lib/format";
import { useLmsCategories, useLmsPackages } from "@/lib/api/lms/hooks";
import { childrenOf, subtreeIds, treeRows } from "@/lib/api/lms/category-tree";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { fx } from "@/components/ui/fx";
import { Reveal } from "@/components/ui/reveal";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CoursePackageCard } from "./course-package-card";

const CATEGORY_INDENT = "    ";

export type CoursePackageFilter = { categoryId: string | null; q: string };

/**
 * The course packages of `/packages?kind=course`: a search by name, a course category (its subcategories count too), the top
 * categories beside the grid from lg up, and the grid of cards. Laid out as the exam package list, so the switch keeps the page still.
 */
export function CoursePackagesBrowse({ filter, onChange }: { filter: CoursePackageFilter; onChange: (next: CoursePackageFilter) => void }) {
  const { t, locale } = useLocale();
  const categories = useLmsCategories();
  const packages = useLmsPackages({ category: filter.categoryId });
  const everyPackage = useLmsPackages({});
  const all = categories.data ?? [];
  // Only the categories that hold a package, here or in a subcategory, are offered.
  const used = new Set((everyPackage.data ?? []).map((pack) => pack.categoryId).filter((id): id is string => !!id));
  const holds = (id: string) => [...subtreeIds(all, id)].some((x) => used.has(x));
  const roots = childrenOf(all, null).filter((c) => holds(c.id));
  const q = filter.q.trim().toLowerCase();
  const rows = (packages.data ?? []).filter((pack) => !q || `${pack.titleEn} ${pack.titleBn}`.toLowerCase().includes(q));
  const active = filter.categoryId !== null || q !== "";
  const entries = [{ id: null as string | null, label: t("catalog.list.all") }, ...roots.map((c) => ({ id: c.id as string | null, label: pickTitle(c, locale) }))];

  return (
    <>
      <div className="grid gap-3">
        <SearchInput id="packages-search" value={filter.q} onChange={(value) => onChange({ ...filter, q: value })} placeholder={t("catalog.packages.searchPlaceholder")} />
        <label className="grid min-w-0 gap-1.5 text-meta font-medium text-muted sm:max-w-xs">
          {t("catalog.packages.category")}
          <Select value={filter.categoryId ?? ""} onChange={(event) => onChange({ ...filter, categoryId: event.target.value || null })}>
            <option value="">{t("catalog.packages.allCategories")}</option>
            {treeRows(all).filter(({ category }) => holds(category.id)).map(({ category, depth }) => (
              <option key={category.id} value={category.id}>
                {CATEGORY_INDENT.repeat(depth)}
                {pickTitle(category, locale)}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <div className="mt-5 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav aria-label={t("catalog.list.categories")} className="hidden lg:block">
          <ul className="grid gap-1">
            {entries.map((entry) => {
              const on = entry.id === filter.categoryId;
              return (
                <li key={entry.id ?? "all"}>
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => onChange({ ...filter, categoryId: entry.id })}
                    className={cn(
                      "flex min-h-11 w-full items-center rounded-control px-4 text-start text-body fx-transition",
                      on ? cn("font-bold text-text", fx.rowBarOn) : cn("text-muted fx:hover:text-text", fx.rowBar, fx.tint),
                    )}
                  >
                    {entry.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="grid gap-5">
          {packages.isPending ? (
            <Skeleton variant="card" count={4} />
          ) : packages.isError ? (
            <ErrorState error={packages.error} onRetry={() => void packages.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={active ? t("catalog.packages.empty") : t("catalog.packages.none")}
              body={active ? t("catalog.packages.courseEmptyBody") : t("catalog.packages.noneBody")}
              action={
                active ? (
                  <Button variant="secondary" onClick={() => onChange({ categoryId: null, q: "" })}>
                    {t("catalog.packages.clear")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="text-meta tabular-nums text-muted">{t(rows.length === 1 ? "catalog.countModuleOne" : "catalog.countModules", { n: formatNumber(rows.length, locale) })}</p>
              <ul className="grid gap-4 sm:grid-cols-2">
                {rows.map((pack, index) => (
                  <Reveal key={pack.id} as="li" index={index} className="min-w-0">
                    <CoursePackageCard pack={pack} />
                  </Reveal>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
