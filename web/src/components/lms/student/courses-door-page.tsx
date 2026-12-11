"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber, pickTitle } from "@/lib/format";
import { childrenOf, coursesCategoryHref } from "@/lib/api/lms/category-tree";
import { useLmsCategories, useLmsCourses } from "@/lib/api/lms/hooks";
import type { LmsCategory } from "@/lib/api/lms/types";
import { useListParams } from "@/lib/url/list-params";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { fx } from "@/components/ui/fx";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/ui/reveal";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { ComingSoonCard } from "@/components/student/catalog/category-exams";
import { CourseCard } from "./course-card";

/**
 * `/courses` (the Courses door): search, then the top-level course categories as cards with their counts, as the exam door shows
 * its categories. A search lists the matching courses above them.
 */
export function CoursesDoorPage() {
  return (
    <Suspense fallback={null}>
      <CoursesDoor />
    </Suspense>
  );
}

function CoursesDoor() {
  const { t } = useLocale();
  const [params, setParams] = useListParams({ q: "" });
  const term = params.q.trim();
  const categories = useLmsCategories();
  const results = useLmsCourses(null, term, term !== "");
  const all = categories.data ?? [];
  const roots = childrenOf(all, null);
  const crumbs = [{ label: t("catalog.home"), href: "/" }, { label: t("courses.catalog.title") }];

  return (
    <>
      <PageHeader title={t("courses.catalog.title")} breadcrumbs={crumbs} band />
      <p className="-mt-2 mb-4 text-body text-muted">{t("courses.catalog.lead")}</p>

      <div className="mb-5 grid gap-5">
        <SearchInput id="courses-search" value={params.q} onChange={(q) => setParams({ q })} placeholder={t("courses.catalog.search")} />

        {term ? (
          <section aria-labelledby="courses-search-results" className="grid gap-3">
            <h2 id="courses-search-results" className="text-card-title font-bold">
              {t("courses.catalog.results")}
            </h2>
            {results.isPending ? (
              <Skeleton variant="card" count={2} />
            ) : results.isError && !results.data ? (
              <ErrorState error={results.error} onRetry={() => void results.refetch()} />
            ) : (results.data ?? []).length === 0 ? (
              <EmptyState title={t("courses.catalog.empty")} body={t("courses.catalog.emptyBody")} />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {(results.data ?? []).map((course, index, list) => {
                  const item = <CourseCard course={course} />;
                  // A list of more than 60 is not revealed on scroll: one observer per item would be too many.
                  return list.length <= 60 ? (
                    <Reveal key={course.id} as="li" index={index} className="min-w-0">
                      {item}
                    </Reveal>
                  ) : (
                    <li key={course.id} className="min-w-0">
                      {item}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {categories.isPending ? (
          <Skeleton variant="card" count={3} />
        ) : categories.isError && !categories.data ? (
          <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
        ) : roots.length === 0 ? (
          <ComingSoonCard />
        ) : (
          <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
            <CategoryList roots={roots} />
            <section aria-label={t("courses.catalog.categories")} className="grid gap-3">
              {roots.map((category, index) => (
                <Reveal key={category.id} index={index}>
                  <CategoryCard category={category} all={all} />
                </Reveal>
              ))}
            </section>
          </div>
        )}
      </div>
    </>
  );
}

/**
 * The top-level course categories as a list beside the cards, from lg up. The courses page itself is "All", so that entry is the
 * current one, and each category links to its own page.
 */
function CategoryList({ roots }: { roots: LmsCategory[] }) {
  const { t, locale } = useLocale();
  const linkClass = "flex min-h-11 w-full items-center rounded-control px-4 text-start text-body fx-transition";
  return (
    <nav aria-label={t("catalog.list.categories")} className="hidden lg:block">
      <ul className="grid gap-1">
        <li>
          <Link href="/courses" aria-current="true" className={cn(linkClass, "font-bold text-text", fx.rowBarOn)}>
            {t("catalog.list.all")}
          </Link>
        </li>
        {roots.map((category) => (
          <li key={category.id}>
            <Link href={coursesCategoryHref(category.id)} className={cn(linkClass, "text-muted fx:hover:text-text", fx.rowBar, fx.tint)}>
              {pickTitle(category, locale)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A category card: its name, and its counts in one line ("2 subcategories · 12 courses"), or "Coming soon" for an empty one. */
export function CategoryCard({ category, all }: { category: LmsCategory; all: LmsCategory[] }) {
  const { t, locale } = useLocale();
  const subcategories = childrenOf(all, category.id).length;
  const courses = category.branchCourseCount ?? category.courseCount;
  const parts = [
    subcategories === 1 ? t("courses.catalog.countSubcategoriesOne") : subcategories > 1 ? t("courses.catalog.countSubcategories", { n: formatNumber(subcategories, locale) }) : null,
    courses === 1 ? t("courses.catalog.countOne") : courses > 1 ? t("courses.catalog.count", { count: formatNumber(courses, locale) }) : null,
  ].filter((part): part is string => part !== null);
  return (
    <Card href={coursesCategoryHref(category.id)}>
      <p className="text-card-title font-bold">{pickTitle(category, locale)}</p>
      <p className="text-body text-muted">{parts.length ? parts.join(" · ") : t("courses.catalog.comingSoon")}</p>
    </Card>
  );
}
