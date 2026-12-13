"use client";

import { useState } from "react";
import { useFavourites } from "@/lib/api/exam/favourites";
import { useLocale } from "@/i18n/locale-context";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { CatalogExamRow } from "./exam-row";
import { PackageLinkCard } from "./exam-packages";
import { modulePath } from "./catalog-helpers";
import { CourseCard } from "@/components/lms/student/course-card";
import { useLmsCourses } from "@/lib/api/lms/hooks";
import { coursesEnabled, shopEnabled } from "@/lib/config";
import { SavedBooks } from "@/components/shop/buy/saved-page";

type Tab = "exams" | "packages" | "courses" | "books";

/**
 * The student's favourite exams and packages, on two tabs (plan S3.4). Each tab has its own empty state. A favourite is removed with
 * the same star as everywhere else.
 */
export function FavouritesPage() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>("exams");
  const favourites = useFavourites(true);
  const exams = favourites.data?.exams ?? [];
  const packages = favourites.data?.packages ?? [];
  const courseList = useLmsCourses(null, "", coursesEnabled);
  const courses = (courseList.data ?? []).filter((course) => course.favourite);
  const crumbs = [{ label: t("catalog.home"), href: "/" }, { label: t("catalog.favourites.title") }];

  if (favourites.isPending) {
    return (
      <>
        <PageHeader title={t("catalog.favourites.title")} breadcrumbs={crumbs} band />
        <Skeleton variant="card" count={3} />
      </>
    );
  }
  if (favourites.isError && !favourites.data) {
    return (
      <>
        <PageHeader title={t("catalog.favourites.title")} breadcrumbs={crumbs} band />
        <ErrorState error={favourites.error} onRetry={() => void favourites.refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t("catalog.favourites.title")} breadcrumbs={crumbs} band />
      <Tabs
        ariaLabel={t("catalog.favourites.title")}
        tabs={[
          { value: "exams", label: t("catalog.favourites.tabExams"), badge: exams.length },
          { value: "packages", label: t("catalog.favourites.tabPackages"), badge: packages.length },
          ...(coursesEnabled ? [{ value: "courses", label: t("catalog.favourites.tabCourses"), badge: courses.length }] : []),
          ...(shopEnabled ? [{ value: "books", label: t("catalog.favourites.tabBooks") }] : []),
        ]}
        value={tab}
        onChange={(value) => setTab(value as Tab)}
      />

      <div className="mt-4" role="tabpanel">
        {tab === "books" ? (
          <SavedBooks />
        ) : tab === "exams" ? (
          exams.length === 0 ? (
            <EmptyState title={t("catalog.favourites.emptyExams")} body={t("catalog.favourites.emptyExamsBody")} />
          ) : (
            <ul className="grid gap-2">
              {exams.map((exam, index) => (
                <Reveal key={exam.id} as="li" index={index}>
                  <CatalogExamRow exam={exam} />
                </Reveal>
              ))}
            </ul>
          )
        ) : tab === "courses" ? (
          courses.length === 0 ? (
            <EmptyState title={t("catalog.favourites.emptyCourses")} body={t("catalog.favourites.emptyCoursesBody")} />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {courses.map((course, index) => (
                <Reveal key={course.id} as="li" index={index}>
                  <CourseCard course={course} />
                </Reveal>
              ))}
            </ul>
          )
        ) : packages.length === 0 ? (
          <EmptyState title={t("catalog.favourites.emptyPackages")} body={t("catalog.favourites.emptyPackagesBody")} />
        ) : (
          <ul className="grid gap-2">
            {packages.map((pkg, index) => (
              <Reveal key={pkg.id} as="li" index={index}>
                <PackageLinkCard
                  href={modulePath("mcq", pkg.id)}
                  pkg={pkg}
                  fallback={{ id: pkg.id, titleEn: pkg.titleEn, titleBn: pkg.titleBn }}
                  popular={pkg.popular}
                />
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
