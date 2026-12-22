import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseCard } from "@/components/lms/student/course-card";
import { priceLabel } from "@/components/student/catalog/price-view";
import { coursesEnabled } from "@/lib/config";
import { pickTitle } from "@/lib/format";
import { useLmsCategories, useLmsCourses } from "@/lib/api/lms/hooks";
import type { LmsCategory, LmsCourseCard } from "@/lib/api/lms/types";
import { useLocale } from "@/i18n/locale-context";
import { SEE_ALL_LINK, Section } from "@/components/student/landing/section";

type PriceFilter = "free" | "paid";
/** The tabs on top: All, then at most this many main categories. */
const TAB_LIMIT = 4;
/** Two rows of four on a wide screen. */
const CARD_LIMIT = 8;

const isFree = (course: LmsCourseCard) => priceLabel(course.pricing).kind === "free";

/** The main (top-level) category a category sits under, or the category itself when it is one. Null for no category. */
export function topCategoryOf(categories: LmsCategory[]): (id: string | null) => string | null {
  const parentOf = new Map(categories.map((category) => [category.id, category.parentId]));
  return (id) => {
    let current = id;
    // A guard against a loop in bad data: no tree is this deep.
    for (let step = 0; current && step < 50; step += 1) {
      const parent = parentOf.get(current);
      if (!parent) return current;
      current = parent;
    }
    return current;
  };
}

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
  const topOf = topCategoryOf(categories);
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

/** One category tab: a box, filled when it is the chosen one. Pressed state is announced with aria-pressed. */
function Tab({ label, on, onClick, wide }: { label: string; on: boolean; onClick: () => void; wide?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-control border px-4 py-2 text-center text-label font-semibold leading-snug fx-transition duration-150 md:py-0",
        wide && "col-span-2 md:col-span-1",
        fx.press,
        on
          ? "border-action bg-action text-on-action fx:shadow-elev-1"
          : "border-border bg-card text-muted hover:border-accent hover:text-text",
      )}
    >
      {label}
    </button>
  );
}

/** A Free or Paid toggle: it shows a tick when on, and a second press turns it off. */
function PriceToggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border px-4 text-label font-semibold fx-transition duration-150 md:w-auto",
        fx.press,
        on ? "border-accent bg-accent/10 text-text" : "border-border bg-card text-muted hover:border-accent hover:text-text",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-4 place-items-center rounded-full border fx-transition duration-150",
          on ? "border-accent bg-accent text-on-action" : "border-border",
        )}
      >
        {on ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      {label}
    </button>
  );
}

/**
 * The courses after the packages. The tabs on top are All and the main course categories (at most four, never their
 * subcategories); the Free and Paid toggles sit at the other end of the same bar. Whatever is chosen, the matching course
 * cards show underneath, newest first, up to two rows, with a link to the whole list. Paid takes discounted and full-price
 * courses alike. The section hides itself when the courses switch is off or nothing is published.
 */
export function LandingCourses() {
  const { t, locale } = useLocale();
  const [selected, setSelected] = useState<string | null>(null);
  const [price, setPrice] = useState<PriceFilter | null>(null);
  // The hooks run before the switch check so the hook order never changes.
  const courses = useLmsCourses(null, "", coursesEnabled);
  const categories = useLmsCategories(coursesEnabled);
  if (!coursesEnabled) return null;

  const title = t("landing.coursesTitle");
  const subtitle = t("landing.coursesSubtitle");

  if (courses.isPending || categories.isPending) {
    return (
      <Section id="landing-courses" title={title} subtitle={subtitle} align="center">
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  // The API lists the courses oldest first, so the reversed list starts with the newest.
  const newest = [...(courses.data ?? [])].reverse();
  if (newest.length === 0) return null;

  const tabs = courseCategoryCards(categories.data ?? [], newest)
    .slice(0, TAB_LIMIT)
    .map((card) => card.category);
  // A tab that no longer exists (the list changed under the page) falls back to All.
  const active = tabs.some((tab) => tab.id === selected) ? selected : null;
  const topOf = topCategoryOf(categories.data ?? []);
  const shown = newest
    .filter((course) => active === null || topOf(course.categoryId) === active)
    .filter((course) => (price === null ? true : price === "free" ? isFree(course) : !isFree(course)));

  const seeAllHref = active ? `/courses/c/${active}` : "/courses";
  const empty = price === "free" ? t("landing.coursesEmptyFree") : price === "paid" ? t("landing.coursesEmptyPaid") : t("landing.coursesEmptyFilter");

  return (
    <Section id="landing-courses" title={title} subtitle={subtitle} align="center" tone="gradient">
      <div className="mb-6 flex flex-col gap-3 rounded-card border border-border bg-card p-3 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
        {/* An empty first column keeps the tabs centred while the Free and Paid toggles stay at the far end. */}
        <div aria-hidden="true" className="hidden md:block" />
        {/* On a phone the tabs are a grid, All across the full width and the categories two by two, so nothing scrolls. From 768 px they sit in one row and wrap if a name is long. */}
        <div
          role="group"
          aria-label={t("landing.courseCategoryLabel")}
          className="grid grid-cols-2 gap-2 md:flex md:min-w-0 md:flex-wrap md:justify-center"
        >
          <Tab wide label={t("landing.courseViewAll")} on={active === null} onClick={() => setSelected(null)} />
          {tabs.map((tab) => (
            <Tab key={tab.id} label={pickTitle(tab, locale)} on={active === tab.id} onClick={() => setSelected(tab.id)} />
          ))}
        </div>
        <div
          role="group"
          aria-label={t("landing.courseViewLabel")}
          className="grid grid-cols-2 gap-2 border-t border-border pt-3 md:flex md:shrink-0 md:items-center md:justify-self-end md:border-s md:border-t-0 md:ps-4 md:pt-0"
        >
          <PriceToggle label={t("landing.courseViewFree")} on={price === "free"} onClick={() => setPrice(price === "free" ? null : "free")} />
          <PriceToggle label={t("landing.courseViewPaid")} on={price === "paid"} onClick={() => setPrice(price === "paid" ? null : "paid")} />
        </div>
      </div>

      {shown.length > 0 ? (
        // One column on phones, two from 640 px, four from 1024 px. The cards take the inset colour (white in the light theme, the page colour in the dark) so they stand off the section.
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {shown.slice(0, CARD_LIMIT).map((course) => (
            <li key={course.id} className="min-w-0">
              <CourseCard course={course} tone="inset" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-body text-muted">{empty}</p>
      )}

      <div className="mt-8 flex justify-center">
        <Link href={seeAllHref} className={cn(SEE_ALL_LINK, "group gap-2")}>
          {t("landing.seeAll")}
          <ArrowRight aria-hidden="true" className={cn("size-4 rtl:rotate-180", fx.arrowSlide)} />
        </Link>
      </div>
    </Section>
  );
}
