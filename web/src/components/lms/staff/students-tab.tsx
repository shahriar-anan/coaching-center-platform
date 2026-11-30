"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useCourseEnrolments, useWatchReport } from "@/lib/api/lms/staff";
import { ENROLMENT_TONE, lastAccessDay, useLmsRole } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Table } from "@/components/ui/table";

/** The Students tab: who is in the course and where they stand, and the watch report per class (plan section 11). */
export function StudentsTab({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const rows = useCourseEnrolments(courseId);
  const watch = useWatchReport(courseId);
  const canGrant = role === "MASTER_ADMIN";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-muted">{t("courses.staff.studentsNote")}</p>
        {canGrant ? <Button variant="secondary" href={`/staff/courses/grant?course=${courseId}`}>{t("courses.staff.grant")}</Button> : null}
      </div>

      {rows.isPending ? (
        <Skeleton variant="rows" count={3} />
      ) : rows.isError ? (
        <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
      ) : (rows.data ?? []).length === 0 ? (
        <EmptyState title={t("courses.staff.noStudents")} body={t("courses.staff.noStudentsBody")} />
      ) : (
        <Table
          rowKey={(row) => row.id}
          rows={rows.data ?? []}
          columns={[
            {
              key: "name",
              header: t("courses.staff.colStudent"),
              cell: (row) => (
                <Link href={`/staff/courses/${courseId}/students/${row.id}`} className="font-semibold text-accent underline-offset-2 hover:underline">
                  {row.student.name}
                </Link>
              ),
            },
            { key: "status", header: t("courses.staff.colStatus"), cell: (row) => <Pill tone={ENROLMENT_TONE[row.status]}>{t(`courses.enrolment.status.${row.status}`)}</Pill> },
            { key: "plan", header: t("courses.staff.colPlan"), cell: (row) => t(`courses.staff.plan.${row.plan}`), mobileHidden: true },
            { key: "paid", header: t("courses.staff.colPaid"), align: "end", cell: (row) => formatMoney(row.paid, locale), mobileHidden: true },
            { key: "due", header: t("courses.staff.colDue"), align: "end", cell: (row) => (row.due > 0 ? formatMoney(row.due, locale) : "–") },
            { key: "progress", header: t("courses.staff.colProgress"), align: "end", cell: (row) => `${formatNumber(row.progressPercent, locale)}%`, mobileHidden: true },
            { key: "end", header: t("courses.staff.colAccessEnds"), cell: (row) => (row.accessEndsAt ? formatDate(lastAccessDay(row.accessEndsAt), locale, { year: "auto" }) : t("courses.access.lifetime")), mobileHidden: true },
          ]}
        />
      )}

      <section className="grid gap-3">
        <h2 className="text-card-title font-bold">{t("courses.staff.watchTitle")}</h2>
        <p className="text-meta text-muted">{t("courses.staff.watchHint")}</p>
        {watch.isPending ? (
          <Skeleton variant="rows" count={3} />
        ) : watch.isError ? (
          <ErrorState error={watch.error} onRetry={() => void watch.refetch()} />
        ) : (watch.data ?? []).length === 0 ? (
          <p className="text-body text-muted">{t("courses.staff.watchNone")}</p>
        ) : (
          <Table
            rowKey={(row) => row.itemId}
            rows={watch.data ?? []}
            columns={[
              { key: "title", header: t("courses.staff.colClass"), cell: (row) => (locale === "bn" ? row.titleBn : row.titleEn) },
              { key: "opened", header: t("courses.staff.colOpened"), align: "end", cell: (row) => formatNumber(row.opened, locale) },
              { key: "finished", header: t("courses.staff.colFinished"), align: "end", cell: (row) => formatNumber(row.finished, locale) },
            ]}
          />
        )}
      </section>
    </div>
  );
}
