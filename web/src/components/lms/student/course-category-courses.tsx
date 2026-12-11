"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { segmentClasses, segmentGroupClasses } from "@/components/ui/segmented-control";
import { useLocale } from "@/i18n/locale-context";
import { useLmsCourses } from "@/lib/api/lms/hooks";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { ComingSoonCard } from "@/components/student/catalog/category-exams";
import { CourseCard } from "./course-card";
import { COURSE_VIEWS, matchesCourseView, parseCourseView, withCourseView, type CourseView } from "./course-view";

/**
 * The courses of one category, below its subcategory cards (as the exam category page). A switch takes in the subcategories' courses
 * (only shown when there are subcategories); the tabs All, Free and Enrolled read `?view=`. From lg the tabs and the switch are a
 * left column, and the grid sits beside them.
 */
export function CategoryCourses(props: { categoryId: string; hasChildren: boolean }) {
  return (
    <Suspense fallback={<Skeleton variant="card" count={2} />}>
      <CategoryCoursesList {...props} />
    </Suspense>
  );
}

function CategoryCoursesList({ categoryId, hasChildren }: { categoryId: string; hasChildren: boolean }) {
  const { t } = useLocale();
  // Off by default: the category's own courses. Without subcategories the switch is hidden and makes no difference.
  const [branch, setBranch] = useState(false);
  const [view, setView] = useCourseViewParam();
  const courses = useLmsCourses(categoryId, "", true, branch);
  const rows = (courses.data ?? []).filter((course) => matchesCourseView(course, view));

  if (courses.isError && !courses.data) {
    return <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />;
  }
  const empty = !courses.isPending && rows.length === 0;
  // Nothing to show, here or below: the coming-soon note, as an empty exam category does.
  if (empty && !hasChildren && view === "ALL") {
    return <ComingSoonCard />;
  }
  const emptyText =
    view === "ALL"
      ? { title: t("courses.catalog.categoryEmpty"), body: t("courses.catalog.categoryEmptyBody") }
      : { title: t(view === "FREE" ? "courses.catalog.emptyFree" : "courses.catalog.emptyEnrolled"), body: t("courses.catalog.emptyViewBody") };

  return (
    <section className="grid gap-3 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-x-6">
      <h2 className="sr-only">{t("courses.catalog.coursesHeading")}</h2>
      <div className="lg:sticky lg:top-20 lg:col-start-1 lg:row-start-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 lg:flex-col lg:items-stretch lg:gap-3">
          <CourseViewTabs value={view} onChange={setView} />
          {hasChildren ? (
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-body text-muted">
              <input
                type="checkbox"
                role="switch"
                checked={branch}
                onChange={(event) => setBranch(event.target.checked)}
                className="size-4 accent-current"
              />
              {t("courses.catalog.includeSub")}
            </label>
          ) : null}
        </div>
      </div>

      <div className="grid min-w-0 gap-3 lg:col-start-2 lg:row-start-1">
        {courses.isPending ? (
          <Skeleton variant="card" count={2} />
        ) : empty ? (
          <EmptyState title={emptyText.title} body={emptyText.body} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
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
      </div>
    </section>
  );
}

/** The tab and a setter that writes it to the URL, keeping the other query values. */
function useCourseViewParam(): [CourseView, (next: CourseView) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const value = parseCourseView(searchParams.get("view"));
  const change = (next: CourseView) => {
    const query = withCourseView(new URLSearchParams(searchParams.toString()), next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return [value, change];
}

/** All · Free · Enrolled as one segmented control, the look of the exam tabs. Pressed state is aria-pressed. */
function CourseViewTabs({ value, onChange }: { value: CourseView; onChange: (next: CourseView) => void }) {
  const { t } = useLocale();
  const labels: Record<CourseView, string> = {
    ALL: t("courses.catalog.view.all"),
    FREE: t("courses.catalog.view.free"),
    ENROLLED: t("courses.catalog.view.enrolled"),
  };
  return (
    <div
      role="group"
      aria-label={t("courses.catalog.view.label")}
      className={cn(
        segmentGroupClasses,
        "items-center self-start lg:flex lg:w-full lg:flex-col lg:items-stretch lg:rounded-card lg:p-2",
      )}
    >
      {COURSE_VIEWS.map((option) => {
        const active = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={cn(
              "inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:min-h-10 lg:rounded-control lg:text-left",
              segmentClasses(active),
            )}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}
