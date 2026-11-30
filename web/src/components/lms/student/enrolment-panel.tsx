"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useStartOrder } from "@/lib/api/lms/hooks";
import type { LmsEnrolmentView, LmsOrderPurpose } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Pill } from "@/components/ui/pill";
import { useToast } from "@/components/ui/toast";
import { ENROLMENT_TONE, INSTALMENT_TONE, lastAccessDay, useErrorText } from "@/components/lms/shared/lms-common";

/** A thin progress bar with "3 of 8 done" and the percent. */
export function CourseProgress({ done, total }: { done: number; total: number }) {
  const { t, locale } = useLocale();
  if (total === 0) return null;
  const percent = Math.round((done / total) * 100);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3 text-meta">
        <span className="text-muted">{t("courses.progress", { done: formatNumber(done, locale), total: formatNumber(total, locale) })}</span>
        <span className="font-semibold tabular-nums">{formatNumber(percent, locale)}%</span>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-ok transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Starts an online payment and goes to SSLCommerz. */
export function usePayNow(courseId: string) {
  const start = useStartOrder();
  const router = useRouter();
  const toast = useToast();
  const errorText = useErrorText();
  return {
    pending: start.isPending,
    pay: (purpose: LmsOrderPurpose, optionId?: string) =>
      start.mutate(
        { courseId, purpose, optionId: optionId ?? null },
        {
          onSuccess: (order) => {
            if (order.redirectUrl.startsWith("/")) router.push(order.redirectUrl);
            else window.location.assign(order.redirectUrl);
          },
          onError: (error) => toast.toast({ title: errorText(error), tone: "danger" }),
        },
      ),
  };
}

/** The status line of an enrolment: a pill and one sentence about money or access. */
export function EnrolmentStatusLine({ enrolment }: { enrolment: LmsEnrolmentView }) {
  const { t, locale } = useLocale();
  const next = enrolment.nextDue;
  const line =
    enrolment.status === "LOCKED"
      ? t("courses.enrolment.lockedLine", { amount: formatMoney(next?.amount ?? 0, locale) ?? "" })
      : enrolment.status === "OVERDUE"
        ? t("courses.enrolment.overdueLine", { amount: formatMoney(next?.amount ?? 0, locale) ?? "", date: formatDate(enrolment.locksOn ?? "", locale, { year: "auto" }) })
        : enrolment.status === "ENDED"
          ? t("courses.enrolment.endedLine", { date: enrolment.accessEndsAt ? formatDate(lastAccessDay(enrolment.accessEndsAt), locale) : "" })
          : next
            ? t("courses.enrolment.nextLine", { amount: formatMoney(next.amount, locale) ?? "", date: formatDate(next.dueOn, locale, { year: "auto" }) })
            : enrolment.accessEndsAt
              ? t("courses.enrolment.accessUntil", { date: formatDate(lastAccessDay(enrolment.accessEndsAt), locale) })
              : t("courses.enrolment.lifetime");
  return (
    <div className="grid gap-1.5">
      <Pill tone={ENROLMENT_TONE[enrolment.status]}>{t(`courses.enrolment.status.${enrolment.status}`)}</Pill>
      <p className="text-body">{line}</p>
    </div>
  );
}

/**
 * The student's money on a course: the schedule of parts and the Pay buttons (D7). A lock says so at the top in red; inside the
 * grace days it warns with the lock day.
 */
export function EnrolmentPanel({ courseId, enrolment }: { courseId: string; enrolment: LmsEnrolmentView }) {
  const { t, locale } = useLocale();
  const { pay, pending } = usePayNow(courseId);
  const next = enrolment.nextDue;
  const instalments = enrolment.plan === "INSTALMENT" || enrolment.plan === "CUSTOM";
  const canPay = next && enrolment.status !== "REVOKED" && enrolment.status !== "ENDED";

  return (
    <div className="grid gap-3">
      {enrolment.status === "LOCKED" ? (
        <div role="alert" className="flex gap-2.5 rounded-card border border-danger/40 bg-danger/10 p-3 text-body">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <p>{t("courses.enrolment.lockedAlert", { amount: formatMoney(next?.amount ?? 0, locale) ?? "" })}</p>
        </div>
      ) : enrolment.status === "OVERDUE" ? (
        <div role="alert" className="flex gap-2.5 rounded-card border border-warn/50 bg-warn/10 p-3 text-body">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>{t("courses.enrolment.overdueAlert", { date: formatDate(enrolment.locksOn ?? "", locale, { weekday: true, year: "auto" }) })}</p>
        </div>
      ) : null}

      {instalments && enrolment.instalments.length > 0 ? (
        <div className="overflow-hidden rounded-card border border-border">
          <table className="w-full text-body">
            <caption className="sr-only">{t("courses.enrolment.schedule")}</caption>
            <thead className="bg-bg text-meta text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-medium">{t("courses.enrolment.part")}</th>
                <th scope="col" className="px-3 py-2 text-start font-medium">{t("courses.enrolment.due")}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t("courses.enrolment.amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {enrolment.instalments.map((part) => (
                <tr key={part.seq} className={cn(part.state === "OVERDUE" && "bg-danger/5")}>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(part.seq, locale)}</td>
                  <td className="px-3 py-2">
                    <span className="grid gap-1">
                      <span>{formatDate(part.dueOn, locale, { year: "auto" })}</span>
                      <span>
                        <Pill tone={INSTALMENT_TONE[part.state]}>{t(`courses.enrolment.part_${part.state}`)}</Pill>
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-end tabular-nums">{formatMoney(part.amount, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="flex flex-wrap justify-between gap-2 border-t border-border bg-bg px-3 py-2 text-meta">
            <span>{t("courses.enrolment.paidOf", { paid: formatMoney(enrolment.paid, locale) ?? "", total: formatMoney(enrolment.agreedTotal, locale) ?? "" })}</span>
            <span className="font-semibold">{t("courses.enrolment.left", { amount: formatMoney(enrolment.due, locale) ?? "" })}</span>
          </p>
        </div>
      ) : null}

      {canPay ? (
        <div className="grid gap-2">
          <Button fullWidth loading={pending} onClick={() => pay("INSTALMENT")}>
            {t("courses.enrolment.payNext", { amount: formatMoney(next.amount, locale) ?? "" })}
          </Button>
          {enrolment.due > next.amount ? (
            <Button fullWidth variant="secondary" disabled={pending} onClick={() => pay("BALANCE")}>
              {t("courses.enrolment.payAll", { amount: formatMoney(enrolment.due, locale) ?? "" })}
            </Button>
          ) : null}
          <p className="text-meta text-muted">{t("courses.enrolment.officeNote")}</p>
        </div>
      ) : null}
    </div>
  );
}
