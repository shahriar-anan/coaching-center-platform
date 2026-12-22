"use client";

import Link from "next/link";
import { ArrowRight, Clock, FileText, ListChecks, PlayCircle } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatDuration, formatNumber, pickText, pickTitle } from "@/lib/format";
import type { LmsCourseCard } from "@/lib/api/lms/types";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Pill } from "@/components/ui/pill";
import { PriceLine } from "@/components/student/catalog/price-line";
import { priceLabel } from "@/components/student/catalog/price-view";
import { RatingBadge } from "@/components/student/reviews/rating-badge";
import { CourseCover, assetSrc, coursePath, countKey } from "@/components/lms/shared/lms-common";
import { shownCounts } from "./course-view";

/** One fact about what is inside the course, as a small tinted chip with its icon. */
function Fact({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 font-semibold text-text">
      <Icon aria-hidden="true" className="size-3.5 text-text-accent" />
      {children}
    </span>
  );
}

/**
 * A course in the catalogue grid: cover, title, teachers, what is inside (as chips), the rating and the price (as package cards).
 * `tone="inset"` draws the card in the inset colour (white in the light theme, the page colour in the dark), for a homepage section whose own background is the card colour or its light wash.
 */
export function CourseCard({ course, tone = "card" }: { course: LmsCourseCard; tone?: "card" | "inset" }) {
  const { t, locale } = useLocale();
  const title = pickTitle(course, locale);
  const summary = pickText({ ...course }, "summary", locale);
  const teachers = course.instructors.map((i) => (locale === "bn" ? i.nameBn : i.nameEn)).join(", ");
  const isFree = priceLabel(course.pricing).kind === "free";
  const counts = shownCounts(course);
  return (
    <Link
      href={coursePath(course.id)}
      className={cn(
        "group flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-border fx-transition duration-200 ease-out hover:-translate-y-0.5 hover:border-accent",
        tone === "inset" ? "bg-inset" : "bg-card",
        fx.liftCard,
        fx.borderAccent,
        fx.press,
      )}
    >
      <div className="relative">
        <CourseCover src={course.coverUrl} title={title} className="rounded-none" />
        <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
          {course.enrolled ? <Pill tone="ok">✓ {t("courses.card.enrolled")}</Pill> : null}
          {course.popular ? <Pill tone="warn">{t("courses.card.popular")}</Pill> : null}
          {isFree ? <Pill tone="ok">{t("catalog.price.free")}</Pill> : null}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <p className="line-clamp-2 text-card-title font-bold leading-snug text-text group-hover:text-text-accent fx-transition fx:group-hover:text-text-accent">{title}</p>
        {teachers ? (
          <p className="flex min-w-0 items-center gap-2 text-meta text-muted">
            {course.instructors.some((i) => i.photoUrl) ? (
              <span className="flex shrink-0 -space-x-2">
                {course.instructors.filter((i) => i.photoUrl).slice(0, 3).map((i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i.id} src={assetSrc(i.photoUrl ?? "")} alt="" className="size-6 rounded-full border border-card object-cover" />
                ))}
              </span>
            ) : null}
            <span className="line-clamp-1 font-semibold text-text">{teachers}</span>
          </p>
        ) : null}
        {summary ? <p className="line-clamp-2 text-body leading-relaxed text-muted">{summary}</p> : null}
        <RatingBadge average={course.ratingAverage} count={course.ratingCount} />
        <p className="flex flex-wrap items-center gap-1.5 text-meta">
          <Fact icon={PlayCircle}>
            {t(countKey("courses.card.classes", counts.classes), { count: formatNumber(counts.classes, locale) })}
          </Fact>
          {course.totalMinutes > 0 ? <Fact icon={Clock}>{formatDuration(course.totalMinutes, locale)}</Fact> : null}
          {counts.exams > 0 ? (
            <Fact icon={ListChecks}>{t(countKey("courses.card.exams", counts.exams), { count: formatNumber(counts.exams, locale) })}</Fact>
          ) : null}
          {course.materialCount > 0 ? (
            <Fact icon={FileText}>
              {t(countKey("courses.card.materials", course.materialCount), { count: formatNumber(course.materialCount, locale) })}
            </Fact>
          ) : null}
        </p>
        <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3 text-meta">
          <span className="font-semibold text-text-accent">{course.instalments ? t("courses.card.instalments") : null}</span>
          <span className="min-w-0 max-w-full text-end">
            <PriceLine label={priceLabel(course.pricing)} endOnOwnLine />
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-meta font-semibold text-text-accent">
        <span>{t("catalog.card.details")}</span>
        <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0", fx.arrowSlide)} />
      </div>
    </Link>
  );
}
