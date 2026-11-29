"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber, pickTitle } from "@/lib/format";
import { dhakaToday } from "@/lib/api/lms/money";
import { useEnrolmentAction, useRecordPayment, useStaffEnrolment, useVoidPayment } from "@/lib/api/lms/staff";
import type { LmsPayment, LmsPayMethod } from "@/lib/api/lms/types";
import { ENROLMENT_TONE, INSTALMENT_TONE, lastAccessDay, useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";
import { takenByLabel } from "@/components/lms/shared/taken-by";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

const METHODS: Exclude<LmsPayMethod, "SSLCOMMERZ">[] = ["CASH", "BKASH", "NAGAD", "ROCKET", "BANK"];

/** `/staff/courses/[id]/students/[enrolmentId]`: one student's money and access on a course (plan section 11). */
export function EnrolmentPage({ courseId, enrolmentId }: { courseId: string; enrolmentId: string }) {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const query = useStaffEnrolment(enrolmentId);
  const [recording, setRecording] = useState(false);
  const [dialog, setDialog] = useState<null | { kind: "void" | "extend" | "revoke" | "refund"; payment?: LmsPayment }>(null);
  const crumbs = [
    { label: t("courses.staff.home"), href: "/staff" },
    { label: t("courses.staff.listTitle"), href: "/staff/courses" },
    { label: t("courses.staff.tab.students"), href: `/staff/courses/${courseId}` },
  ];

  if (query.isPending) return <><PageHeader title={t("courses.staff.loading")} breadcrumbs={crumbs} /><Skeleton variant="card" count={3} /></>;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const e = query.data;
  const masterAdmin = role === "MASTER_ADMIN";
  const canRecord = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const open = e.status !== "REVOKED" && e.status !== "ENDED";

  return (
    <>
      <PageHeader
        title={e.student.name}
        breadcrumbs={[...crumbs, { label: e.student.name }]}
        actions={
          <div className="grid gap-2 sm:justify-items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={ENROLMENT_TONE[e.status]}>{t(`courses.enrolment.status.${e.status}`)}</Pill>
              <span className="text-meta text-muted">{pickTitle({ titleEn: e.courseTitleEn, titleBn: e.courseTitleBn }, locale)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {canRecord && open && e.due > 0 ? <Button size="sm" onClick={() => setRecording(true)}>{t("courses.staff.recordPayment")}</Button> : null}
              {masterAdmin ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "extend" })}>{t("courses.staff.extend")}</Button>
                  {open ? <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "revoke" })}>{t("courses.staff.revoke")}</Button> : null}
                  {open && e.paid > 0 ? <Button size="sm" variant="danger" onClick={() => setDialog({ kind: "refund" })}>{t("courses.staff.refund")}</Button> : null}
                </>
              ) : null}
            </div>
          </div>
        }
      />

      <div className="grid gap-5">
        <section className="grid gap-3 rounded-card border border-border bg-card p-4 sm:grid-cols-4">
          <Fact label={t("courses.staff.agreed")} value={formatMoney(e.agreedTotal, locale) ?? "–"} />
          <Fact label={t("courses.staff.paidLabel")} value={formatMoney(e.paid, locale) ?? "–"} />
          <Fact label={t("courses.staff.dueLabel")} value={formatMoney(e.due, locale) ?? "–"} />
          <Fact label={t("courses.staff.accessLabel")} value={e.accessEndsAt ? formatDate(lastAccessDay(e.accessEndsAt), locale, { year: "auto" }) : t("courses.access.lifetime")} />
          <p className="text-meta text-muted sm:col-span-4">
            {t("courses.staff.phone")}: {e.student.phone} · {t("courses.staff.plan." + e.plan)} · {t(`courses.staff.source.${e.source}`)}
            {e.locksOn && e.status !== "REVOKED" ? ` · ${t("courses.staff.locksOn", { date: formatDate(e.locksOn, locale, { year: "auto" }) })}` : ""}
          </p>
        </section>

        {e.instalments.length > 0 ? (
          <section className="grid gap-2">
            <h2 className="text-card-title font-bold">{t("courses.staff.schedule")}</h2>
            <Table
              rowKey={(row) => String(row.seq)}
              rows={e.instalments}
              columns={[
                { key: "part", header: t("courses.enrolment.part"), cell: (row) => formatNumber(row.seq, locale) },
                { key: "due", header: t("courses.enrolment.due"), cell: (row) => formatDate(row.dueOn, locale, { year: "auto" }) },
                { key: "amount", header: t("courses.enrolment.amount"), align: "end", cell: (row) => formatMoney(row.amount, locale) },
                { key: "paid", header: t("courses.staff.paidLabel"), align: "end", cell: (row) => formatMoney(row.paid, locale) },
                { key: "state", header: t("courses.staff.colStatus"), cell: (row) => <Pill tone={INSTALMENT_TONE[row.state]}>{t(`courses.enrolment.part_${row.state}`)}</Pill> },
              ]}
            />
          </section>
        ) : null}

        <section className="grid gap-2">
          <h2 className="text-card-title font-bold">{t("courses.staff.payments")}</h2>
          {e.payments.length === 0 ? (
            <p className="text-body text-muted">{t("courses.staff.noPayments")}</p>
          ) : (
            <Table
              rowKey={(row) => row.id}
              rows={e.payments}
              columns={[
                { key: "date", header: t("courses.staff.colDate"), cell: (row) => formatDate(row.paidOn, locale, { year: "auto" }) },
                { key: "amount", header: t("courses.enrolment.amount"), align: "end", cell: (row) => (row.refund ? `−${formatMoney(row.amount, locale)}` : formatMoney(row.amount, locale)) },
                // A refund also shows its reason, which is kept as the payment's reference (B6-07).
                { key: "method", header: t("courses.staff.colMethod"), cell: (row) => `${t(`courses.staff.method.${row.method}`)}${row.refund && row.reference ? ` · ${row.reference}` : ""}` },
                { key: "receipt", header: t("courses.staff.colReceipt"), cell: (row) => row.receiptNo, mobileHidden: true },
                {
                  key: "by",
                  header: t("courses.staff.colRecordedBy"),
                  cell: (row) => {
                    const by = takenByLabel(row.recordedBy, t("courses.staff.byStaff"));
                    if (by === null) return t("courses.staff.online");
                    return `${by}${row.reviewStatus === "TO_REVIEW" ? ` · ${t("courses.staff.toReview")}` : ""}`;
                  },
                  mobileHidden: true,
                },
                {
                  key: "state",
                  header: "",
                  cell: (row) =>
                    row.voidedAt ? (
                      <span className="text-meta text-muted">{t("courses.staff.voided")}: {row.voidReason}</span>
                    ) : masterAdmin && !row.refund && row.method !== "SSLCOMMERZ" ? (
                      <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "void", payment: row })}>{t("courses.staff.void")}</Button>
                    ) : null,
                },
              ]}
            />
          )}
        </section>

        <section className="grid gap-2">
          <h2 className="text-card-title font-bold">{t("courses.staff.progressTitle")}</h2>
          <ol className="grid gap-1.5">
            {e.progress.map((row) => (
              <li key={row.itemId} className="flex items-center justify-between gap-3 rounded-control bg-bg px-3 py-2 text-body">
                <span className="min-w-0 truncate">{pickTitle(row, locale)}</span>
                <span className="shrink-0 text-meta tabular-nums text-muted">{row.done ? t("courses.staff.done") : `${formatNumber(row.watchedPercent, locale)}%`}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {recording ? <RecordPayment enrolmentId={enrolmentId} due={e.due} onClose={() => setRecording(false)} /> : null}
      {dialog?.kind === "void" && dialog.payment ? <VoidPayment payment={dialog.payment} onClose={() => setDialog(null)} /> : null}
      {dialog && (dialog.kind === "extend" || dialog.kind === "revoke" || dialog.kind === "refund") ? (
        <EnrolmentActionDialog kind={dialog.kind} enrolmentId={enrolmentId} paid={e.paid} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-meta text-muted">{label}</span>
      <span className="text-card-title font-bold tabular-nums">{value}</span>
    </div>
  );
}

/** A payment taken at the office (D7). A System Admin's entry unlocks the course at once and waits for the Master Admin to review it. */
function RecordPayment({ enrolmentId, due, onClose }: { enrolmentId: string; due: number; onClose: () => void }) {
  const { t, locale } = useLocale();
  const record = useRecordPayment(enrolmentId);
  const { toast } = useToast();
  const errorText = useErrorText();
  const [amount, setAmount] = useState<number>(due);
  const [method, setMethod] = useState<Exclude<LmsPayMethod, "SSLCOMMERZ">>("CASH");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(dhakaToday());
  // A reference is required, as for offline fees: 1 to 100 printable characters, no accents.
  const referenceOk = /^[\x20-\x7E]{1,100}$/.test(reference.trim());
  const valid = amount > 0 && amount <= due && paidOn <= dhakaToday() && referenceOk;
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("courses.staff.recordPayment")}
      description={t("courses.staff.recordHint", { due: formatMoney(due, locale) ?? "" })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("courses.staff.cancel")}</Button>
          <Button
            disabled={!valid}
            loading={record.isPending}
            onClick={() =>
              record.mutate(
                { amount, method, reference: reference.trim(), paidOn, note: null },
                {
                  onSuccess: () => {
                    toast({ title: t("courses.staff.recorded"), tone: "ok" });
                    onClose();
                  },
                  onError: (error) => toast({ title: errorText(error), tone: "danger" }),
                },
              )
            }
          >
            {t("courses.staff.record")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <Field label={t("courses.staff.amountLabel")} required>
          <NumberInput min={1} max={due} step={1} value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} />
        </Field>
        <Field label={t("courses.staff.colMethod")} required>
          <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>{t(`courses.staff.method.${m}`)}</option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("courses.staff.reference")}
          required
          hint={t("courses.staff.referenceHint")}
          error={reference.trim() !== "" && !referenceOk ? t("courses.errors.referenceRequired") : undefined}
        >
          <TextInput value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} invalid={reference.trim() !== "" && !referenceOk} />
        </Field>
        <Field label={t("courses.staff.paidOn")} required>
          <DateTimeInput dateOnly futureOnly={false} value={`${paidOn}T00:00:00+06:00`} onChange={(iso) => iso && setPaidOn(new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10))} />
        </Field>
      </div>
    </Dialog>
  );
}

function VoidPayment({ payment, onClose }: { payment: LmsPayment; onClose: () => void }) {
  const { t } = useLocale();
  const void_ = useVoidPayment();
  const { toast } = useToast();
  const errorText = useErrorText();
  const [reason, setReason] = useState("");
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("courses.staff.voidTitle", { receipt: payment.receiptNo })}
      body={t("courses.staff.voidBody")}
      confirmLabel={t("courses.staff.void")}
      tone="danger"
      confirmDisabled={!reason.trim()}
      onConfirm={async () => {
        try {
          await void_.mutateAsync({ id: payment.id, reason: reason.trim() });
          toast({ title: t("courses.staff.voidedDone"), tone: "ok" });
          onClose();
        } catch (error) {
          toast({ title: errorText(error), tone: "danger" });
        }
      }}
    >
      <Field label={t("courses.staff.reason")} required>
        <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </ConfirmDialog>
  );
}

function EnrolmentActionDialog({ kind, enrolmentId, paid, onClose }: { kind: "extend" | "revoke" | "refund"; enrolmentId: string; paid: number; onClose: () => void }) {
  const { t, locale } = useLocale();
  const action = useEnrolmentAction(enrolmentId);
  const { toast } = useToast();
  const errorText = useErrorText();
  const [endsOn, setEndsOn] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState<number>(paid);
  const [method, setMethod] = useState<Exclude<LmsPayMethod, "SSLCOMMERZ">>("CASH");
  const valid = kind === "extend" ? true : reason.trim() !== "" && (kind === "revoke" || (amount > 0 && amount <= paid));
  const title = t(`courses.staff.${kind}Title`);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      body={t(`courses.staff.${kind}Body`)}
      confirmLabel={title}
      tone={kind === "extend" ? undefined : "danger"}
      confirmDisabled={!valid}
      onConfirm={async () => {
        try {
          if (kind === "extend") await action.mutateAsync({ action: "extend", endsOn: endsOn ? endsOn : null });
          else if (kind === "revoke") await action.mutateAsync({ action: "revoke", reason: reason.trim() });
          else await action.mutateAsync({ action: "refund", amount, reason: reason.trim(), method });
          toast({ title: t("courses.staff.doneToast"), tone: "ok" });
          onClose();
        } catch (error) {
          toast({ title: errorText(error), tone: "danger" });
        }
      }}
    >
      {kind === "extend" ? (
        <Field label={t("courses.staff.extendTo")} hint={t("courses.staff.extendHint")}>
          <DateTimeInput dateOnly value={endsOn ? `${endsOn}T00:00:00+06:00` : null} clearable onChange={(iso) => setEndsOn(iso ? new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10) : null)} />
        </Field>
      ) : (
        <div className="grid gap-4">
          {kind === "refund" ? (
            <Field label={t("courses.staff.refundAmount", { max: formatMoney(paid, locale) ?? "" })} required>
              <NumberInput min={1} max={paid} step={1} value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} />
            </Field>
          ) : null}
          {kind === "refund" ? (
            <Field label={t("courses.staff.colMethod")} required>
              <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                {METHODS.map((m) => (
                  <option key={m} value={m}>{t(`courses.staff.method.${m}`)}</option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label={t("courses.staff.reason")} required>
            <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
      )}
    </ConfirmDialog>
  );
}
