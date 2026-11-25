"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatMoney, pickTitle } from "@/lib/format";
import { useStudentEnrolments } from "@/lib/api/lms/staff";
import { ENROLMENT_TONE, staffCoursePath } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The Courses section of a student's page: each course the student is enrolled in, its standing, what is paid and owed, and a link to
 * that enrolment (plan section 11). Shows nothing while the course switch is off (the parent decides).
 */
export function StudentCoursesSection({ studentId }: { studentId: string }) {
  const { t, locale } = useLocale();
  const rows = useStudentEnrolments(studentId);

  return (
    <section className="grid gap-3">
      <h2 className="text-section text-text">{t("courses.staff.studentCourses")}</h2>
      {rows.isPending ? (
        <Skeleton variant="rows" count={2} />
      ) : rows.isError ? (
        <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
      ) : (rows.data ?? []).length === 0 ? (
        <EmptyState title={t("courses.staff.studentCoursesEmpty")} />
      ) : (
        <ul className="grid gap-3">
          {(rows.data ?? []).map((row) => (
            <li key={row.id}>
              <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid min-w-0 gap-1">
                  <p className="font-semibold text-text">{pickTitle({ titleEn: row.courseTitleEn, titleBn: row.courseTitleBn }, locale)}</p>
                  <p className="text-meta text-muted tabular-nums">
                    {t("courses.staff.studentCoursesPaid", { paid: formatMoney(row.paid, locale) ?? "", due: formatMoney(row.due, locale) ?? "" })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={ENROLMENT_TONE[row.status]}>{t(`courses.enrolment.status.${row.status}`)}</Pill>
                  <Button variant="secondary" size="sm" href={`${staffCoursePath(row.courseId)}/students/${row.id}`}>
                    {t("courses.staff.studentCoursesOpen")}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
