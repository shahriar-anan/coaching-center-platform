"use client";

import { useState } from "react";
import { Clock, Heart, MessageCircle, PlayCircle } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { isNotFoundError } from "@/lib/api/errors";
import { categoryChain, coursesCategoryHref } from "@/lib/api/lms/category-tree";
import { useCourseFavourite, useEnrolFree, useLmsCategories, useLmsCourse } from "@/lib/api/lms/hooks";
import type { LmsCourseDetail, LmsItemView } from "@/lib/api/lms/types";
import { formatDate, formatDateTime, formatDuration, formatMoney, formatNumber, pickText, pickTitle } from "@/lib/format";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { fx } from "@/components/ui/fx";
import { ErrorState } from "@/components/ui/error-state";
import { NotFoundState } from "@/components/ui/not-found-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { RichTextView } from "@/components/ui/rich-text-view";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DetailLayout, detailFrame } from "@/components/student/catalog/detail-layout";
import { IncludedList } from "@/components/student/catalog/included-list";
import { SectionCard } from "@/components/student/catalog/lms-blocks";
import { PriceLine } from "@/components/student/catalog/price-line";
import { priceLabel } from "@/components/student/catalog/price-view";
import { RatingBadge } from "@/components/student/reviews/rating-badge";
import { CourseCover, assetSrc, learnPath, useErrorText, countKey } from "@/components/lms/shared/lms-common";
import { CourseContents } from "./course-contents";
import { CourseProgress, EnrolmentPanel, EnrolmentStatusLine } from "./enrolment-panel";
import { CourseReviews } from "./course-reviews";
import { CourseRoutine } from "./course-routine";
import { CoursePackagesBlock } from "./course-package-card";
import { shownCounts } from "./course-view";

type CourseTab = "contents" | "about" | "routine" | "reviews";

export function accessLine(course: Pick<LmsCourseDetail, "access">, t: (key: string, params?: Record<string, string | number>) => string, locale: "en" | "bn") {
  const rule = course.access;
  if (rule.kind === "FIXED_DATE" && rule.endsOn) return t("courses.access.until", { date: formatDate(rule.endsOn, locale) });
  if (rule.kind === "DAYS" && rule.days) return t("courses.access.days", { count: formatNumber(rule.days, locale) });
  return t("courses.access.lifetime");
}

/** The first item a student can open and has not finished: the "Continue" button. */
function continueItem(course: LmsCourseDetail): LmsItemView | null {
  const all = course.sections.flatMap((s) => s.items);
  return all.find((i) => i.state === "OPEN" && !i.done && i.kind !== "EXAM") ?? all.find((i) => i.state === "OPEN") ?? null;
}

function FavouriteToggle({ course }: { course: LmsCourseDetail }) {
  const { t } = useLocale();
  const favourite = useCourseFavourite(course.id);
  if (!course.signedIn) return null;
  const on = course.favourite;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t("courses.page.unfavourite") : t("courses.page.favourite")}
      onClick={() => favourite.mutate(!on)}
      className={cn(
        "absolute end-0 top-0 flex size-11 items-center justify-center rounded-full border border-border bg-card text-muted fx-transition hover:text-accent",
        fx.tint,
        fx.pressIcon,
      )}
    >
      <Heart aria-hidden="true" className={cn("size-5", on && "fill-accent text-accent")} />
    </button>
  );
}

/** The purchase card on the right (desktop) or under the details (phone): what it costs and the next step, or the student's state. */
function BuyCard({ course }: { course: LmsCourseDetail }) {
  const { t, locale } = useLocale();
  const enrolFree = useEnrolFree(course.id);
  const { toast } = useToast();
  const errorText = useErrorText();
  const loginHref = `/login?next=${encodeURIComponent(`/courses/${course.id}`)}`;
  const enrolment = course.enrolment;
  const next = continueItem(course);
  const free = course.pricing.free;
  const cheapest = course.options.length ? Math.min(...course.options.map((o) => o.parts[0]?.amount ?? 0)) : null;

  const counts = shownCounts(course);
  const included = [
    t(countKey("courses.card.classes", counts.classes), { count: formatNumber(counts.classes, locale) }) + (course.totalMinutes ? ` · ${formatDuration(course.totalMinutes, locale)}` : ""),
    ...(counts.exams ? [t(countKey("courses.page.includedExams", counts.exams), { count: formatNumber(counts.exams, locale) })] : []),
    ...(course.materialCount ? [t(countKey("courses.page.includedMaterials", course.materialCount), { count: formatNumber(course.materialCount, locale) })] : []),
    t("courses.page.includedQa"),
    accessLine(course, t, locale),
  ];

  if (enrolment && enrolment.status !== "REVOKED") {
    const ended = enrolment.status === "ENDED";
    return (
      <section aria-label={t("courses.page.yourCourse")} className="grid gap-4 rounded-card border border-border border-t-4 border-t-accent bg-card p-5 fx:shadow-elev-2">
        <EnrolmentStatusLine enrolment={enrolment} />
        <CourseProgress done={enrolment.progress.done} total={enrolment.progress.total} />
        {next && !ended && enrolment.status !== "LOCKED" ? (
          <Button fullWidth href={learnPath(course.id, next.id)}>
            <PlayCircle aria-hidden="true" className="size-4" />
            {enrolment.progress.done > 0 ? t("courses.page.continue") : t("courses.page.start")}
          </Button>
        ) : null}
        <EnrolmentPanel courseId={course.id} enrolment={enrolment} />
        {ended && !free ? <Button fullWidth variant="secondary" href={`/courses/${course.id}/checkout`}>{t("courses.page.buyAgain")}</Button> : null}
      </section>
    );
  }

  return (
    <section aria-label={t("courses.page.buy")} className="grid gap-4 rounded-card border border-border border-t-4 border-t-accent bg-card p-5 fx:shadow-elev-2">
      <div className="grid gap-1">
        <span className="text-meta font-semibold uppercase tracking-wide text-muted">{free ? t("courses.page.freeCourse") : t("courses.page.fullCourse")}</span>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <PriceLine label={priceLabel(course.pricing)} size="detail" />
          {course.options.length && priceLabel(course.pricing).kind === "discounted" ? (
            <span className="text-meta font-semibold text-muted">{t("courses.page.ifPaidInFull")}</span>
          ) : null}
        </div>
        {cheapest !== null && !free ? (
          <p className="text-body text-muted">{t("courses.page.orInstalments", { amount: formatMoney(cheapest, locale) ?? "" })}</p>
        ) : null}
      </div>
      <IncludedList items={included} />
      {!course.signedIn ? (
        <Button fullWidth href={loginHref}>{free ? t("courses.page.signInFree") : t("courses.page.signInBuy")}</Button>
      ) : free ? (
        <Button
          fullWidth
          loading={enrolFree.isPending}
          onClick={() =>
            enrolFree.mutate(undefined, {
              onSuccess: () => toast({ title: t("courses.page.enrolled"), tone: "ok" }),
              onError: (error) => toast({ title: errorText(error), tone: "danger" }),
            })
          }
        >
          {t("courses.page.enrolFree")}
        </Button>
      ) : (
        <Button fullWidth href={`/courses/${course.id}/checkout`}>{t("courses.page.buyNow")}</Button>
      )}
      {!free && !course.signedIn && course.sections.some((s) => s.items.some((i) => i.free)) ? (
        <p className="text-meta text-muted">{t("courses.page.freeItemsNote")}</p>
      ) : null}
    </section>
  );
}

function Instructors({ course }: { course: LmsCourseDetail }) {
  const { locale } = useLocale();
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {course.instructorsFull.map((person) => {
        const name = locale === "bn" ? person.nameBn : person.nameEn;
        const bio = locale === "bn" ? person.bioBn : person.bioEn;
        return (
          <li key={person.id} className="flex gap-3 rounded-card border border-border bg-card p-3 fx-transition fx:hover:shadow-elev-2">
            {person.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetSrc(person.photoUrl)} alt="" className="size-14 shrink-0 rounded-full object-cover" />
            ) : (
              <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent/15 text-card-title font-bold text-accent">
                {name.replace(/^(Adv\.|Barrister|ব্যারিস্টার|অ্যাড\.)\s*/, "").charAt(0)}
              </span>
            )}
            <span className="grid min-w-0 gap-1">
              <span className="font-bold">{name}</span>
              {bio ? <span className="text-meta text-muted">{bio}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function CoursePage({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const query = useLmsCourse(courseId);
  const categories = useLmsCategories();
  const [tab, setTab] = useState<CourseTab>("contents");
  // The course's category path, from the Courses door down, so a student can climb back to the category (V113).
  const chain = query.data?.categoryId ? categoryChain(categories.data ?? [], query.data.categoryId) : null;
  const crumbs = [
    { label: t("catalog.home"), href: "/" },
    { label: t("courses.catalog.title"), href: "/courses" },
    ...(chain ?? []).map((category) => ({ label: pickTitle(category, locale), href: coursesCategoryHref(category.id) })),
  ];

  if (query.isPending) {
    return (
      <>
        <PageHeader title={t("courses.loading")} breadcrumbs={crumbs} />
        <Skeleton variant="card" count={4} />
      </>
    );
  }
  if (query.isError && isNotFoundError(query.error)) {
    return (
      <>
        <PageHeader title={t("courses.notFound")} breadcrumbs={crumbs} />
        <NotFoundState title={t("courses.notFound")} body={t("courses.notFoundBody")} backHref="/courses" backLabel={t("courses.backToCourses")} />
      </>
    );
  }
  if (!query.data) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  const course = query.data;
  const title = pickTitle(course, locale);
  const summary = pickText({ ...course }, "summary", locale);
  const description = pickText({ ...course }, "description", locale);
  const enrolled = Boolean(course.enrolment && course.enrolment.status !== "REVOKED");
  const tabs: { value: CourseTab; label: string; badge?: number }[] = [
    { value: "contents", label: t("courses.page.tabContents") },
    { value: "about", label: t("courses.page.tabAbout") },
    { value: "routine", label: t("courses.page.tabRoutine"), badge: course.routine.length || undefined },
    { value: "reviews", label: t("courses.page.tabReviews"), badge: course.ratingCount || undefined },
  ];

  return (
    <div className={detailFrame}>
      <Breadcrumbs items={[...crumbs, { label: title }]} />
      <DetailLayout
        header={
          <header className="relative grid gap-2 pe-12">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="muted">{t("courses.coverWord")}</Pill>
              {enrolled ? <Pill tone="ok">✓ {t("courses.card.enrolled")}</Pill> : null}
              {course.popular ? <Pill tone="warn">{t("courses.card.popular")}</Pill> : null}
            </div>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight md:text-3xl">{title}</h1>
            <RatingBadge average={course.ratingAverage} count={course.ratingCount} />
            {summary ? <p className="text-body text-muted">{summary}</p> : null}
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted">
              <span className="inline-flex items-center gap-1">
                <PlayCircle aria-hidden="true" className="size-3.5" />
                {t(countKey("courses.card.classes", shownCounts(course).classes), { count: formatNumber(shownCounts(course).classes, locale) })}
              </span>
              {course.totalMinutes ? (
                <span className="inline-flex items-center gap-1">
                  <Clock aria-hidden="true" className="size-3.5" />
                  {formatDuration(course.totalMinutes, locale)}
                </span>
              ) : null}
              <span>{accessLine(course, t, locale)}</span>
            </p>
            <FavouriteToggle course={course} />
          </header>
        }
        card={<BuyCard course={course} />}
        cover={<CourseCover band src={course.coverUrl} title={title} className="rounded-card" />}
      >
        <div className="grid gap-5">
          {enrolled && (course.announcements.length > 0 || course.whatsappUrl) ? (
            <SectionCard icon="📣" title={t("courses.page.fromTeachers")}>
              <div className="grid gap-3">
                {course.announcements.map((a) => (
                  <article key={a.id} className="grid gap-1">
                    <p className="font-semibold">{pickTitle(a, locale)}</p>
                    <p className="text-body">{pickText({ ...a }, "body", locale)}</p>
                    <p className="text-meta text-muted">{formatDateTime(a.createdAt, locale)}</p>
                  </article>
                ))}
                {course.whatsappUrl ? (
                  <div>
                    <Button variant="secondary" href={course.whatsappUrl}>
                      <MessageCircle aria-hidden="true" className="size-4" />
                      {t("courses.page.whatsapp")}
                    </Button>
                  </div>
                ) : null}
              </div>
            </SectionCard>
          ) : null}

          {enrolled ? null : <CoursePackagesBlock courseId={course.id} />}

          <Tabs tabs={tabs} value={tab} onChange={(value) => setTab(value as CourseTab)} ariaLabel={t("courses.page.tabsLabel")} wrap />

          {tab === "contents" ? (
            course.sections.length ? (
              <CourseContents courseId={course.id} sections={course.sections} />
            ) : (
              <EmptyState title={t("courses.page.noContents")} />
            )
          ) : tab === "about" ? (
            <div className="grid gap-5">
              {description ? <RichTextView value={description} /> : <p className="text-muted">{t("courses.page.noDescription")}</p>}
              {course.instructorsFull.length ? (
                <SectionCard icon="🎓" title={t("courses.page.instructors")}>
                  <Instructors course={course} />
                </SectionCard>
              ) : null}
              {!course.pricing.free && course.options.length ? (
                <SectionCard icon="💳" title={t("courses.page.howToPay")}>
                  <ul className="grid gap-2 text-body">
                    <li>{t("courses.page.payFull", { amount: formatMoney(course.pricing.effectivePrice, locale) ?? "" })}</li>
                    {course.options.map((option) => (
                      <li key={option.id}>
                        <span className="font-semibold">{locale === "bn" ? option.labelBn : option.labelEn}:</span>{" "}
                        {option.parts
                          .map((p, index) =>
                            index === 0
                              ? t("courses.page.partToday", { amount: formatMoney(p.amount, locale) ?? "" })
                              : t("courses.page.partOn", { amount: formatMoney(p.amount, locale) ?? "", date: formatDate(p.dueOn, locale, { year: "auto" }) }),
                          )
                          .join(" + ")}
                      </li>
                    ))}
                    <li className="text-meta text-muted">{t("courses.page.graceNote", { count: formatNumber(course.graceDays, locale) })}</li>
                  </ul>
                </SectionCard>
              ) : null}
            </div>
          ) : tab === "routine" ? (
            <CourseRoutine course={course} />
          ) : (
            <CourseReviews courseId={course.id} canReview={course.canReview} />
          )}
        </div>
      </DetailLayout>
    </div>
  );
}
