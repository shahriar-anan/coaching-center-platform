"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, pickTitle } from "@/lib/format";
import { useMyLmsPayments } from "@/lib/api/lms/hooks";
import { coursesEnabled } from "@/lib/config";
import { Card } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { ReceiptLink } from "@/components/lms/shared/receipt-link";
import { takenByLabel } from "@/components/lms/shared/taken-by";

/**
 * The course payments on `/account/payments`, next to the exam orders: what was paid, when, the receipt number and the receipt itself.
 * Shows nothing while the course switch is off, or when the student has paid for no course.
 */
export function CoursePaymentsCard() {
  const { t, locale } = useLocale();
  const payments = useMyLmsPayments(coursesEnabled);
  if (!coursesEnabled || !payments.data || payments.data.length === 0) return null;
  // An office payment shows who took it; an online payment (null) shows nothing here.
  const takenByName = (recordedBy: string | null) => takenByLabel(recordedBy, t("courses.staff.byStaff"));

  return (
    <Card padding="md" className="mb-4 grid gap-3">
      <h2 className="text-section text-text">{t("courses.payments.title")}</h2>
      <ul className="grid gap-2">
        {payments.data.map((payment) => (
          <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-bg px-3 py-2">
            <div className="grid min-w-0 gap-0.5">
              <span className="font-semibold text-text">
                {pickTitle({ titleEn: payment.courseTitleEn, titleBn: payment.courseTitleBn }, locale)}
              </span>
              <span className="text-meta text-muted tabular-nums">
                {formatDate(payment.paidOn, locale)} · {payment.receiptNo}
              </span>
              {takenByName(payment.recordedBy) ? (
                <span className="text-meta text-muted">{t("courses.payments.takenBy", { name: takenByName(payment.recordedBy) ?? "" })}</span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold tabular-nums text-text">{formatMoney(payment.amount, locale) ?? ""}</span>
              {payment.voidedAt ? <Pill tone="muted">{t("courses.payments.voided")}</Pill> : null}
              {!payment.voidedAt && payment.refund ? <Pill tone="warn">{t("courses.payments.refund")}</Pill> : null}
              <ReceiptLink paymentId={payment.id} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
