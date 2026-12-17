import Link from "next/link";
import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentClasses, segmentGroupClasses } from "@/components/ui/segmented-control";
import { CourseCard } from "@/components/lms/student/course-card";
import { priceLabel } from "@/components/student/catalog/price-view";
import { coursesEnabled } from "@/lib/config";
import { formatMoney, formatNumber, pickTitle } from "@/lib/format";
import { useLmsCategories, useLmsCourses } from "@/lib/api/lms/hooks";
import type { LmsCategory, LmsCourseCard } from "@/lib/api/lms/types";
import { useLocale } from "@/i18n/locale-context";
import { CategoryRow } from "@/components/student/landing/categories";
import { SEE_ALL_LINK, Section } from "@/components/student/landing/section";

type CourseView = "all" | "free" | "paid";
const VIEWS: { value: CourseView; key: string }[] = [
  { value: "all", key: "landing.courseViewAll" },
  { value: "free", key: "landing.courseViewFree" },
  { value: "paid", key: "landing.courseViewPaid" },
];
/** Two rows of four on a wide screen. */
const CARD_LIMIT = 8;

const isFree = (course: LmsCourseCard) => priceLabel(course.pricing).kind === "free";

export interface CourseCategoryCard {
  category: LmsCategory;
  courseCount: number;
  /** Lowest price a paid course in the branch sells for (the discounted price when a discount runs), or null. */
  fromPrice: number | null;
  hasFree: boolean;
}

/**
 * The top-level course categories that hold a published course in their branch, in their set order, each with its course count
 * and the lowest course price in the branch.
 */
export function courseCategoryCards(categories: LmsCategory[], courses: LmsCourseCard[]): CourseCategoryCard[] {
  const parentOf = new Map(categories.map((category) => [category.id, category.parentId]));
  const topOf = (id: string | null): string | null => {
    let current = id;
    // A guard against a loop in bad data: no tree is this deep.
    for (let step = 0; current && step < 50; step += 1) {
      const parent = parentOf.get(current);
      if (!parent) return current;
      current = parent;
    }
    return current;
  };
  return categories
    .filter((category) => category.parentId === null)
    .sort((a, b) => a.position - b.position)
    .map((category) => {
      const inBranch = courses.filter((course) => topOf(course.categoryId) === category.id);
      const prices = inBranch
        .filter((course) => !isFree(course))
        .map((course) => course.pricing.effectivePrice ?? course.pricing.price)
        .filter((price): price is number => typeof price === "number");
      return {
        category,
        courseCount: category.branchCourseCount ?? inBranch.length,
        fromPrice: prices.length ? Math.min(...prices) : null,
        hasFree: inBranch.some(isFree),
      };
    })
    .filter((card) => card.courseCount > 0);
}

/** All / Free / Paid, under the section title. Pressed state is announced with aria-pressed. */
function ViewSwitch({ value, onChange }: { value: CourseView; onChange: (next: CourseView) => void }) {
  const { t } = useLocale();
  return (
    <div role="group" aria-label={t("landing.courseViewLabel")} className={segmentGroupClasses}>
      {VIEWS.map((view) => (
        <button
          key={view.value}
          type="button"
          aria-pressed={view.value === value}
          onClick={() => onChange(view.value)}
          className={segmentClasses(view.value === value)}
        >
          {t(view.key)}
        </button>
      ))}
    </div>
  );
}

/**
 * The courses after the packages. "All" (the default) lists the course categories as rows, the same as the exam section; "Free"
 * and "Paid" list the course cards themselves, newest first, up to two rows. Paid takes discounted and full-price courses alike.
 * With no categories set up, "All" shows the newest cards instead. The section hides itself when the courses switch is off or
 * nothing is published.
 */
export function LandingCourses() {
  const { t, locale } = useLocale();
  const [view, setView] = useState<CourseView>("all");
  // The hooks run before the switch check so the hook order never changes.
  const courses = useLmsCourses(null, "", coursesEnabled);
  const categories = useLmsCategories(coursesEnabled);
  if (!coursesEnabled) return null;

  const title = t("landing.coursesTitle");
  const subtitle = t("landing.coursesSubtitle");
  const action = (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
      <ViewSwitch value={view} onChange={setView} />
      <Link href="/courses" className={SEE_ALL_LINK}>
        {t("landing.seeAll")}
      </Link>
    </div>
  );

  if (courses.isPending || (view === "all" && categories.isPending)) {
    return (
      <Section id="landing-courses" title={title} subtitle={subtitle} action={action} align="center">
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  // The API lists the courses oldest first, so the reversed list starts with the newest.
  const newest = [...(courses.data ?? [])].reverse();
  if (newest.length === 0) return null;

  const rows = view === "all" ? courseCategoryCards(categories.data ?? [], newest) : [];
  const cards =
    view === "free" ? newest.filter(isFree) : view === "paid" ? newest.filter((course) => !isFree(course)) : rows.length ? [] : newest;

  let body: React.ReactNode;
  if (rows.length > 0) {
    body = (
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((row) => {
          const money = formatMoney(row.fromPrice, locale);
          const count = t(row.courseCount === 1 ? "courses.catalog.countOne" : "courses.catalog.count", {
            count: formatNumber(row.courseCount, locale),
          });
          return (
            <li key={row.category.id} className="flex">
              <CategoryRow
                href={`/courses/c/${row.category.id}`}
                icon={GraduationCap}
                title={pickTitle(row.category, locale)}
                counts={[count]}
                price={
                  money
                    ? { text: t("landing.categoryFrom", { price: money }), free: false }
                    : row.hasFree
                      ? { text: t("catalog.price.free"), free: true }
                      : null
                }
              />
            </li>
          );
        })}
      </ul>
    );
  } else if (cards.length > 0) {
    // One column on phones, two from 640 px, four from 1024 px. The cards take the inset colour (white in the light theme, the page colour in the dark) so they stand off the section.
    body = (
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.slice(0, CARD_LIMIT).map((course) => (
          <li key={course.id} className="min-w-0">
            <CourseCard course={course} tone="inset" />
          </li>
        ))}
      </ul>
    );
  } else {
    body = <p className="text-body text-muted">{t(view === "free" ? "landing.coursesEmptyFree" : "landing.coursesEmptyPaid")}</p>;
  }

  return (
    <Section id="landing-courses" title={title} subtitle={subtitle} action={action} align="center">
      {body}
    </Section>
  );
}
