"use client";

import Link from "next/link";
import { SectionHeading } from "@/components/ui/section-heading";
import { PlayCircle } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, pickTitle } from "@/lib/format";
import { useMyLmsCourses } from "@/lib/api/lms/hooks";
import { RequireStudent } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseCover, coursePath, learnPath } from "@/components/lms/shared/lms-common";
import { CourseProgress, EnrolmentPanel, EnrolmentStatusLine } from "./enrolment-panel";
import { coursePackagePath } from "./course-package-card";

/** `/my-courses`: each course the student has, with progress, the next step and any money due (plan section 10). */
export function MyCoursesPage() {
  return (
    <RequireStudent>
      <MyCoursesList />
    </RequireStudent>
  );
}

export function MyCoursesList() {
  const { t, locale } = useLocale();
  const query = useMyLmsCourses(true);
  const rows = query.data ?? [];
  return (
    <>
      <PageHeader title={t("courses.myCourses")} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: t("courses.myCourses") }]} band />
      {query.isPending ? (
        <Skeleton variant="card" count={2} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("courses.mine.none")} body={t("courses.mine.noneBody")} action={<Button href="/courses">{t("courses.mine.browse")}</Button>} />
      ) : (
        <ul className="grid gap-5">
          {rows.map((row, index) => (
            <Reveal key={row.course.id} as="li" index={index} className="grid gap-4 rounded-card border border-border bg-card p-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <Link href={coursePath(row.course.id)} className="block min-w-0">
                <CourseCover src={row.course.coverUrl} title={pickTitle(row.course, locale)} className="rounded-control" />
              </Link>
              <div className="grid min-w-0 gap-3">
                <Link href={coursePath(row.course.id)} className="text-card-title font-bold leading-snug hover:text-text-accent">
                  {pickTitle(row.course, locale)}
                </Link>
                {row.fromPackage ? (
                  <Link href={coursePackagePath(row.fromPackage.id)} className="w-fit text-meta font-medium text-text-accent underline-offset-2 hover:underline">
                    {t("courses.packages.fromPackage", { title: pickTitle(row.fromPackage, locale) })}
                  </Link>
                ) : null}
                <EnrolmentStatusLine enrolment={row.enrolment} />
                <CourseProgress done={row.enrolment.progress.done} total={row.enrolment.progress.total} />
                <div className="flex flex-wrap gap-2">
                  {row.continueItem && row.enrolment.status !== "LOCKED" && row.enrolment.status !== "ENDED" ? (
                    <Button href={learnPath(row.course.id, row.continueItem.id)}>
                      <PlayCircle aria-hidden="true" className="size-4" />
                      {row.enrolment.progress.done > 0 ? t("courses.mine.continue") : t("courses.mine.start")}
                    </Button>
                  ) : null}
                  <Button variant="secondary" href={coursePath(row.course.id)}>{t("courses.mine.open")}</Button>
                </div>
                {row.continueItem && row.enrolment.progress.done > 0 ? (
                  <p className="text-meta text-muted">{t("courses.mine.nowOn", { title: pickTitle(row.continueItem, locale) })}</p>
                ) : null}
                {row.nextItem ? (
                  <p className="text-meta text-muted">
                    {t("courses.mine.nextItem", { when: formatDateTime(row.nextItem.at, locale), title: pickTitle(row.nextItem, locale) })}
                  </p>
                ) : null}
                <EnrolmentPanel courseId={row.course.id} enrolment={row.enrolment} />
              </div>
            </Reveal>
          ))}
        </ul>
      )}
    </>
  );
}

/** The dashboard's short list: the courses the student is on, with the item to continue. */
export function MyCoursesStrip() {
  const { t, locale } = useLocale();
  const query = useMyLmsCourses(true);
  const rows = (query.data ?? []).slice(0, 3);
  if (query.isPending || rows.length === 0) return null;
  return (
    <section className="mt-8 border-t border-border pt-6" aria-labelledby="my-courses-strip">
      <SectionHeading id="my-courses-strip" action={<Link href="/my-courses" className="text-label font-semibold text-text-accent hover:underline">{t("home.seeAll")}</Link>}>
        {t("courses.myCourses")}
      </SectionHeading>
      <div className="grid gap-3">
        {rows.map((row) => (
          <Card key={row.course.id} href={row.continueItem ? learnPath(row.course.id, row.continueItem.id) : coursePath(row.course.id)}>
            <p className="font-bold">{pickTitle(row.course, locale)}</p>
            <p className="mt-1 text-meta text-muted">
              {row.continueItem
                ? t("courses.mine.nowOn", { title: pickTitle(row.continueItem, locale) })
                : t("courses.mine.open")}
            </p>
            <div className="mt-2">
              <CourseProgress done={row.enrolment.progress.done} total={row.enrolment.progress.total} />
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
