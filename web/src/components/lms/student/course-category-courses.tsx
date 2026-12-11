"use client";

import { useLocale } from "@/i18n/locale-context";
import { useLmsCourses } from "@/lib/api/lms/hooks";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { ComingSoonCard } from "@/components/student/catalog/category-exams";
import { CourseCard } from "./course-card";

/**
 * The courses of one category, below its subcategory cards (as the exam category page). Only the category's own courses are
 * listed: the subcategories are the cards above, and each opens its own courses.
 */
export function CategoryCourses({ categoryId, hasChildren }: { categoryId: string; hasChildren: boolean }) {
  const { t } = useLocale();
  const courses = useLmsCourses(categoryId, "", true, false);
  const rows = courses.data ?? [];

  if (courses.isError && !courses.data) {
    return <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />;
  }
  const empty = !courses.isPending && rows.length === 0;
  // Nothing to show, here or below: the coming-soon note, as an empty exam category does.
  if (empty && !hasChildren) {
    return <ComingSoonCard />;
  }

  return (
    <section className="grid gap-3">
      <h2 className="sr-only">{t("courses.catalog.coursesHeading")}</h2>
      {courses.isPending ? (
        <Skeleton variant="card" count={2} />
      ) : empty ? (
        <EmptyState title={t("courses.catalog.categoryEmpty")} body={t("courses.catalog.categoryEmptyBody")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((course, index) => {
            const item = <CourseCard course={course} />;
            // A list of more than 60 is not revealed on scroll: one observer per item would be too many.
            return rows.length <= 60 ? (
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
  );
}
