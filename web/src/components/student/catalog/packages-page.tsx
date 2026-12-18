"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCategoryTree,
  usePackages,
  type CategoryNode,
  type ExamType,
  type PackageFilter,
  type PublicModule,
} from "@/lib/api/exam/catalog";
import { formatNumber, pickText, pickTitle } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { fx } from "@/components/ui/fx";
import { PackageCard } from "@/components/ui/package/package-card";
import { coverSrc } from "@/components/ui/package/package-cover";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/ui/reveal";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { coursesEnabled } from "@/lib/config";
import { CoursePackagesBrowse, type CoursePackageFilter } from "@/components/lms/student/course-packages-browse";
import { Skeleton } from "@/components/ui/skeleton";
import { firstLine, modulePath, typeDoor, type Door } from "./catalog-helpers";
import { TypeFilter } from "./type-filter";
import { flattenCategories, parsePackageFilter, withPackageFilter } from "./packages-filter";

/** Indent for a subcategory in the select. Native options ignore padding, so non-breaking spaces stand in. */
const CATEGORY_INDENT = "    ";

const NO_FILTER: PackageFilter = { categoryId: null, examType: null, q: "" };

/**
 * One package in the grid. Its door is the type the list shows; with no type chosen, the first type the package holds
 * (the same rule as the landing page). The cover is a plain placeholder when the package holds both types.
 */
function PackageItem({ module, examType }: { module: PublicModule; examType: ExamType | null }) {
  const { locale } = useLocale();
  const mcq = module.mcqCount ?? 0;
  const written = module.writtenCount ?? 0;
  const door: Door = examType ? typeDoor(examType) : mcq > 0 ? "mcq" : "written";
  const type = mcq > 0 && written > 0 ? null : mcq > 0 ? "MCQ" : written > 0 ? "WRITTEN" : null;
  const summary = firstLine(pickText({ ...module }, "description", locale));
  return (
    <PackageCard
      href={modulePath(door, module.id)}
      cover={coverSrc(module.coverUrl)}
      type={type}
      title={pickTitle(module, locale)}
      summary={summary || null}
      examCount={mcq + written}
      price={module.price}
      pricing={module.pricing}
    />
  );
}

/**
 * The top-level categories as a list beside the grid, from lg up (the phone and tablet keep the filters above). The current entry
 * has a bar and bold text, and aria-current; "All" clears the category.
 */
function CategoryList({
  roots,
  current,
  onPick,
}: {
  roots: CategoryNode[];
  current: string | null;
  onPick: (id: string | null) => void;
}) {
  const { t, locale } = useLocale();
  const entries = [{ id: null, label: t("catalog.list.all") }, ...roots.map((node) => ({ id: node.id, label: pickTitle(node, locale) }))];
  return (
    <nav aria-label={t("catalog.list.categories")} className="hidden lg:block">
      <ul className="grid gap-1">
        {entries.map((entry) => {
          const on = entry.id === current;
          return (
            <li key={entry.id ?? "all"}>
              <button
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => onPick(entry.id)}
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
  );
}

/**
 * The public package list with its filters (PKG-1). The category, type and search text live in the URL, so a filtered list can
 * be shared and Back returns to it.
 */
export function PackagesPage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filter = parsePackageFilter(searchParams);
  const active = filter.categoryId !== null || filter.examType !== null || filter.q !== "";

  // Replaces the URL rather than pushing a history entry for each change. Other query values are kept.
  const update = useCallback(
    (next: PackageFilter) => {
      const query = withPackageFilter(new URLSearchParams(searchParams.toString()), next).toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const tree = useCategoryTree(null);
  const categories = flattenCategories(tree.data ?? []);
  // The top-level categories of the type shown, for the list beside the grid.
  const topTree = useCategoryTree(filter.examType);
  const roots = [...(topTree.data ?? [])].sort((a, b) => a.position - b.position);
  const packages = usePackages(filter);
  const rows = packages.data?.pages.flatMap((page) => page.content) ?? [];
  const total = packages.data?.pages[0]?.totalElements ?? 0;

  const title = t("catalog.packages.title");
  const breadcrumbs = [{ label: t("catalog.home"), href: "/" }, { label: title }];

  // Exam packages or course packages (?kind=course). The switch shows only while courses are on; a switch clears the filters.
  const kind = coursesEnabled && searchParams.get("kind") === "course" ? "course" : "exam";
  const setKind = (next: string) => router.replace(next === "course" ? `${pathname}?kind=course` : pathname, { scroll: false });
  const courseFilter: CoursePackageFilter = { categoryId: searchParams.get("category"), q: searchParams.get("q") ?? "" };
  const updateCourse = (next: CoursePackageFilter) => {
    const params = new URLSearchParams({ kind: "course" });
    if (next.categoryId) params.set("category", next.categoryId);
    if (next.q) params.set("q", next.q);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const kindSwitch = coursesEnabled ? (
    <div className="mb-4">
      <SegmentedControl
        ariaLabel={t("catalog.packages.kindLabel")}
        value={kind}
        onChange={setKind}
        options={[
          { value: "exam", label: t("catalog.packages.kindExam") },
          { value: "course", label: t("catalog.packages.kindCourse") },
        ]}
      />
    </div>
  ) : null;

  if (kind === "course") {
    return (
      <>
        <PageHeader title={title} breadcrumbs={breadcrumbs} band />
        {kindSwitch}
        <CoursePackagesBrowse filter={courseFilter} onChange={updateCourse} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={title} breadcrumbs={breadcrumbs} band />
      {kindSwitch}

      <div className="grid gap-3">
        <SearchInput
          id="packages-search"
          value={filter.q}
          onChange={(q) => update({ ...filter, q })}
          placeholder={t("catalog.packages.searchPlaceholder")}
        />
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 flex-1 gap-1.5 text-meta font-medium text-muted sm:max-w-xs">
            {t("catalog.packages.category")}
            <Select
              value={filter.categoryId ?? ""}
              onChange={(event) => update({ ...filter, categoryId: event.target.value || null })}
            >
              <option value="">{t("catalog.packages.allCategories")}</option>
              {categories.map(({ node, depth }) => (
                <option key={node.id} value={node.id}>
                  {CATEGORY_INDENT.repeat(depth)}
                  {pickTitle(node, locale)}
                </option>
              ))}
            </Select>
          </label>
          <TypeFilter value={filter.examType} onChange={(examType) => update({ ...filter, examType })} />
        </div>
      </div>

      <div className="mt-5 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <CategoryList roots={roots} current={filter.categoryId} onPick={(categoryId) => update({ ...filter, categoryId })} />
        <div className="grid gap-5">
          {packages.isPending ? (
            <Skeleton variant="card" count={4} />
          ) : packages.isError && !packages.data ? (
            <ErrorState error={packages.error} onRetry={() => void packages.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={active ? t("catalog.packages.empty") : t("catalog.packages.none")}
              body={active ? t("catalog.packages.emptyBody") : t("catalog.packages.noneBody")}
              action={
                active ? (
                  <Button variant="secondary" onClick={() => update(NO_FILTER)}>
                    {t("catalog.packages.clear")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="text-meta tabular-nums text-muted">
                {t(total === 1 ? "catalog.countModuleOne" : "catalog.countModules", { n: formatNumber(total, locale) })}
              </p>
              <ul className="grid gap-4 sm:grid-cols-2">
                {rows.map((module, index) => {
                  const item = <PackageItem module={module} examType={filter.examType} />;
                  // A list of more than 60 is not revealed on scroll: one observer per item would be too many.
                  return rows.length <= 60 ? (
                    <Reveal key={module.id} as="li" index={index} className="min-w-0">
                      {item}
                    </Reveal>
                  ) : (
                    <li key={module.id} className="min-w-0">
                      {item}
                    </li>
                  );
                })}
              </ul>
              {packages.hasNextPage ? (
                <div className="flex justify-center">
                  <Button
                    variant="secondary"
                    loading={packages.isFetchingNextPage}
                    onClick={() => void packages.fetchNextPage()}
                  >
                    {t("catalog.packages.more")}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
