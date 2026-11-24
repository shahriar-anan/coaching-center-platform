"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber, pickTitle } from "@/lib/format";
import { useLmsCategories, useLmsCourses } from "@/lib/api/lms/hooks";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { PreviewBar } from "@/components/lms/shared/lms-common";
import { CourseCard } from "./course-card";

/** `/courses`: every published course, by category, with a search (plan section 10). */
export function CourseCatalogPage() {
  const { t, locale } = useLocale();
  const [category, setCategory] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const categories = useLmsCategories();
  const courses = useLmsCourses(category, q);
  const rows = courses.data ?? [];
  const filtered = category !== null || q.trim() !== "";

  return (
    <>
      <PreviewBar audience="student" />
      <PageHeader title={t("courses.catalog.title")} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: t("courses.catalog.title") }]} />
      <p className="-mt-2 mb-4 text-body text-muted">{t("courses.catalog.lead")}</p>

      <div className="grid gap-3">
        <SearchInput id="courses-search" value={q} onChange={setQ} placeholder={t("courses.catalog.search")} />
        {categories.data && categories.data.length > 0 ? (
          <Tabs
            variant="pill"
            wrap
            ariaLabel={t("courses.catalog.categories")}
            value={category ?? "all"}
            onChange={(value) => setCategory(value === "all" ? null : value)}
            tabs={[
              { value: "all", label: t("courses.catalog.all") },
              ...categories.data.map((c) => ({ value: c.id, label: pickTitle(c, locale), badge: c.courseCount })),
            ]}
          />
        ) : null}
      </div>

      <div className="mt-5 grid gap-4">
        {courses.isPending ? (
          <Skeleton variant="card" count={4} />
        ) : courses.isError && !courses.data ? (
          <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? t("courses.catalog.empty") : t("courses.catalog.none")}
            body={filtered ? t("courses.catalog.emptyBody") : undefined}
            action={
              filtered ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCategory(null);
                    setQ("");
                  }}
                >
                  {t("courses.catalog.clear")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p className="text-meta tabular-nums text-muted">{t("courses.catalog.count", { count: formatNumber(rows.length, locale) })}</p>
            <ul className="grid gap-4 sm:grid-cols-2">
              {rows.map((course) => (
                <li key={course.id} className="min-w-0">
                  <CourseCard course={course} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
