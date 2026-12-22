"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { newLmsId } from "@/lib/api/lms/ids";
import { addDays, courseFullPrice, dhakaToday, optionsPastAccess, resolveOption } from "@/lib/api/lms/money";
import type { LmsAccessKind, LmsOptionPart, LmsPaymentOption } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import type { DraftProps } from "./course-editor";

/** A new instalment: the nth one is due 30 × (n − 1) days after enrolment (the 2nd 30 days, the 3rd 60), so no two default to one day. */
function emptyPart(seq: number): LmsOptionPart {
  return { seq, amount: 0, dueDays: 30 * (seq - 1), dueDate: null };
}

/** A course discount is one or the other: a percent off, or a taka amount off (F3b). */
type DiscountKind = "PERCENT" | "AMOUNT";

/** The day an instalment is due: its fixed date, or today plus its days. */
function dueOn(part: LmsOptionPart, today: string): string {
  return part.dueDate ?? addDays(today, part.dueDays ?? 0);
}

/**
 * The row warnings of instalment `index` (index 0 is paid today, so it has none). A fixed date already past is added to the first
 * payment; from the third instalment on, the due day must be later than the one before. Rows 2..n are compared with each other,
 * never with row 1 (the same rule the API checks on save).
 */
function rowWarnings(parts: LmsOptionPart[], index: number, today: string): ("PASSED" | "ORDER")[] {
  const warnings: ("PASSED" | "ORDER")[] = [];
  const fixed = parts[index].dueDate;
  if (fixed && fixed <= today) warnings.push("PASSED");
  if (index >= 2 && dueOn(parts[index], today) <= dueOn(parts[index - 1], today)) warnings.push("ORDER");
  return warnings;
}

/** The Pricing tab (plan section 7): price, discount, grace, access length and the instalment options the Master Admin sets. */
export function PricingTab({ draft, setDraft, readOnly }: DraftProps) {
  const { t, locale } = useLocale();
  const today = dhakaToday();
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });
  const free = draft.price <= 0;
  const access = draft.access;
  const past = optionsPastAccess(draft.paymentOptions, access, today);
  // The price a student pays in full today: the discount when one is on, the list price otherwise.
  const fullPrice = courseFullPrice(draft);
  const discountOn = draft.discountPercent != null || draft.discountAmount != null;
  // A new discount starts as a percent until the admin picks the other kind; an amount that is not less than the price is refused.
  const [discountKind, setDiscountKind] = useState<DiscountKind>(draft.discountAmount != null ? "AMOUNT" : "PERCENT");
  const amountTooHigh = draft.discountAmount != null && draft.discountAmount >= draft.price;
  const instalmentsTotal = (option: LmsPaymentOption) => option.parts.reduce((sum, part) => sum + part.amount, 0);

  function setOptions(options: LmsPaymentOption[]) {
    set({ paymentOptions: options });
  }
  function setOption(index: number, patch: Partial<LmsPaymentOption>) {
    setOptions(draft.paymentOptions.map((o, i) => (i === index ? { ...o, ...patch } : o)));
  }
  /** Switching the kind clears the value typed for the other kind: only one of the two is ever set. */
  function switchDiscountKind(next: DiscountKind) {
    if (next === discountKind) return;
    setDiscountKind(next);
    set({ discountPercent: null, discountAmount: null, discountEndsAt: null });
  }
  function setDiscountValue(text: string) {
    const value = text.trim() === "" ? null : Number(text);
    if (discountKind === "PERCENT") {
      set({ discountPercent: value === null ? null : Math.min(99, Math.max(1, value)), discountAmount: null, ...(value === null ? { discountEndsAt: null } : {}) });
    } else {
      set({ discountAmount: value === null ? null : Math.max(1, value), discountPercent: null, ...(value === null ? { discountEndsAt: null } : {}) });
    }
  }
  function setPart(optionIndex: number, partIndex: number, patch: Partial<LmsOptionPart>) {
    const option = draft.paymentOptions[optionIndex];
    setOption(optionIndex, { parts: option.parts.map((p, i) => (i === partIndex ? { ...p, ...patch } : p)) });
  }

  return (
    <div className="grid gap-5">
      <section className="grid items-start gap-4 rounded-card border border-border bg-card p-4 sm:grid-cols-2">
        <Field label={t("courses.staff.price")} hint={t("courses.staff.priceHint")}>
          <NumberInput min={0} step={1} value={draft.price} disabled={readOnly} onChange={(e) => set({ price: Math.max(0, Number(e.target.value) || 0), ...(Number(e.target.value) <= 0 ? { paymentOptions: [] } : {}) })} />
        </Field>
        <Field label={t("courses.staff.graceDays")} hint={t("courses.staff.graceHint")}>
          <NumberInput min={0} max={30} step={1} value={draft.graceDays} disabled={readOnly} onChange={(e) => set({ graceDays: Math.min(30, Math.max(0, Number(e.target.value) || 0)) })} />
        </Field>
        <div className="grid content-start gap-2">
          <span className="text-label font-medium text-text">{t("courses.staff.courseDiscount")}</span>
          <div className={cn(readOnly || free ? "pointer-events-none opacity-60" : undefined)}>
            <SegmentedControl
              ariaLabel={t("courses.staff.courseDiscount")}
              value={discountKind}
              options={[
                { value: "PERCENT", label: t("courses.staff.discountPercentOption") },
                { value: "AMOUNT", label: t("courses.staff.discountAmountOption") },
              ]}
              onChange={(next) => switchDiscountKind(next as DiscountKind)}
            />
          </div>
          <NumberInput
            aria-label={t("courses.staff.courseDiscount")}
            min={1}
            max={discountKind === "PERCENT" ? 99 : undefined}
            step={1}
            disabled={readOnly || free}
            value={(discountKind === "PERCENT" ? draft.discountPercent : draft.discountAmount) ?? ""}
            onChange={(e) => setDiscountValue(e.target.value)}
          />
          <p className="text-meta text-muted">{t("courses.staff.discountHint")}</p>
          {discountOn ? (
            <p className="text-meta text-muted">
              {t("courses.staff.fullPaymentResult", { full: formatMoney(fullPrice, locale) ?? "", regular: formatMoney(draft.price, locale) ?? "" })}
            </p>
          ) : null}
          {amountTooHigh ? (
            <p role="alert" className="text-meta text-danger">{t("courses.errors.discountAmount")}</p>
          ) : null}
        </div>
        <Field label={t("courses.staff.discountEnds")}>
          <DateTimeInput
            value={draft.discountEndsAt}
            disabled={readOnly || free || !discountOn}
            onChange={(iso) => set({ discountEndsAt: iso })}
            clearable
            futureOnly
          />
        </Field>
        <div className="grid gap-2 sm:col-span-2">
          <p className="text-meta font-medium text-muted">{t("courses.staff.accessRule")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              value={access.kind}
              disabled={readOnly}
              onChange={(e) => {
                const kind = e.target.value as LmsAccessKind;
                set({ access: { kind, endsOn: kind === "FIXED_DATE" ? access.endsOn ?? today : null, days: kind === "DAYS" ? access.days ?? 120 : null } });
              }}
            >
              <option value="NONE">{t("courses.staff.access.NONE")}</option>
              <option value="FIXED_DATE">{t("courses.staff.access.FIXED_DATE")}</option>
              <option value="DAYS">{t("courses.staff.access.DAYS")}</option>
            </Select>
            {access.kind === "FIXED_DATE" ? (
              <DateTimeInput dateOnly value={access.endsOn ? `${access.endsOn}T00:00:00+06:00` : null} disabled={readOnly} onChange={(iso) => set({ access: { ...access, endsOn: iso ? dhakaDay(iso) : null } })} />
            ) : null}
            {access.kind === "DAYS" ? (
              <NumberInput min={1} step={1} value={access.days ?? ""} disabled={readOnly} aria-label={t("courses.staff.accessDays")} onChange={(e) => set({ access: { ...access, days: Math.max(1, Number(e.target.value) || 1) } })} />
            ) : null}
          </div>
          <p className="text-meta text-muted">{t(`courses.staff.accessHint.${access.kind}`)}</p>
        </div>
      </section>

      <section className="grid gap-4 rounded-card border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-card-title font-bold">{t("courses.staff.optionsTitle")}</h2>
            <p className="text-meta text-muted">{t("courses.staff.optionsHint")}</p>
          </div>
          {!readOnly && !free ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setOptions([...draft.paymentOptions, { id: newLmsId(), labelEn: "", labelBn: "", parts: [emptyPart(1), emptyPart(2)] }])}
            >
              {t("courses.staff.addOption")}
            </Button>
          ) : null}
        </div>
        {free ? <p className="text-body text-muted">{t("courses.staff.optionsFree")}</p> : null}
        {past.length > 0 ? (
          <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 p-3 text-body">
            {t("courses.staff.optionPastAccess", { names: draft.paymentOptions.filter((o) => past.includes(o.id)).map((o) => o.labelEn || o.id).join(", ") })}
          </p>
        ) : null}

        {draft.paymentOptions.map((option, optionIndex) => {
          // The discount is for full payment only: an instalment option is never discounted (F3).
          const shown = resolveOption(option, null, today);
          return (
            <div key={option.id} className="grid gap-3 rounded-card border border-border p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("courses.staff.optionLabelEn")}>
                  <TextInput value={option.labelEn} disabled={readOnly} onChange={(e) => setOption(optionIndex, { labelEn: e.target.value })} />
                </Field>
                <Field label={t("courses.staff.optionLabelBn")}>
                  <TextInput value={option.labelBn} disabled={readOnly} onChange={(e) => setOption(optionIndex, { labelBn: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-2">
                {option.parts.map((part, partIndex) => (
                  <div key={partIndex} className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
                    <span className="pb-2 text-body font-semibold">{t("courses.staff.partNo", { n: formatNumber(part.seq, locale) })}</span>
                    <Field label={t("courses.staff.partAmount")}>
                      <NumberInput min={1} step={1} value={part.amount || ""} disabled={readOnly} onChange={(e) => setPart(optionIndex, partIndex, { amount: Number(e.target.value) || 0 })} />
                    </Field>
                    {partIndex === 0 ? (
                      <p className="text-meta text-muted sm:pb-2">{t("courses.staff.partToday")}</p>
                    ) : (
                      <Field label={t("courses.staff.partDue")}>
                        <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)]">
                          <Select
                            disabled={readOnly}
                            value={part.dueDate ? "date" : "days"}
                            onChange={(e) =>
                              setPart(optionIndex, partIndex, e.target.value === "date" ? { dueDate: addDays(today, part.dueDays ?? 30), dueDays: null } : { dueDays: part.dueDays ?? 30, dueDate: null })
                            }
                          >
                            <option value="days">{t("courses.staff.dueAfterDays")}</option>
                            <option value="date">{t("courses.staff.dueOnDate")}</option>
                          </Select>
                          {part.dueDate ? (
                            <DateTimeInput dateOnly value={`${part.dueDate}T00:00:00+06:00`} disabled={readOnly} onChange={(iso) => setPart(optionIndex, partIndex, { dueDate: iso ? dhakaDay(iso) : null })} />
                          ) : (
                            <NumberInput min={1} step={1} value={part.dueDays ?? ""} disabled={readOnly} aria-label={t("courses.staff.dueDays")} onChange={(e) => setPart(optionIndex, partIndex, { dueDays: Number(e.target.value) || 1 })} />
                          )}
                        </div>
                      </Field>
                    )}
                    {partIndex > 0
                      ? rowWarnings(option.parts, partIndex, today).map((kind) => (
                          <p key={kind} role="alert" className="text-meta text-danger sm:col-span-3">
                            {kind === "PASSED"
                              ? t("courses.staff.partPassed")
                              : t("courses.staff.partOrderWarn", { n: formatNumber(option.parts[partIndex - 1].seq, locale) })}
                          </p>
                        ))
                      : null}
                    {!readOnly && option.parts.length > 2 && partIndex > 0 ? (
                      <Button variant="ghost" size="sm" className="justify-self-start sm:col-start-2" onClick={() => setOption(optionIndex, { parts: option.parts.filter((_, i) => i !== partIndex).map((p, i) => ({ ...p, seq: i + 1 })) })}>
                        {t("courses.staff.removePart")}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!readOnly ? (
                  <Button variant="ghost" size="sm" onClick={() => setOption(optionIndex, { parts: [...option.parts, emptyPart(option.parts.length + 1)] })}>
                    {t("courses.staff.addPart")}
                  </Button>
                ) : <span />}
                {!readOnly ? (
                  <Button variant="ghost" size="sm" onClick={() => setOptions(draft.paymentOptions.filter((_, i) => i !== optionIndex))}>
                    {t("courses.staff.removeOption")}
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-1 text-meta">
                <p className="text-muted">
                  {t("courses.staff.optionTotals", { instalments: formatMoney(instalmentsTotal(option), locale) ?? "", full: formatMoney(fullPrice, locale) ?? "" })}
                </p>
                {instalmentsTotal(option) > fullPrice ? (
                  <p className="text-muted">{t("courses.staff.optionOver", { amount: formatMoney(instalmentsTotal(option) - fullPrice, locale) ?? "" })}</p>
                ) : null}
              </div>
              <div className="rounded-control bg-bg p-3 text-meta">
                <p className="font-semibold">{t("courses.staff.studentSees")}</p>
                <p className="mt-1 text-muted">
                  {t("courses.staff.optionSummary", {
                    total: formatMoney(shown.total, locale) ?? "",
                    parts: shown.parts.map((p) => `${formatMoney(p.amount, locale)} (${formatDate(p.dueOn, locale, { year: "auto" })})`).join(" + "),
                  })}
                </p>
                {!shown.available ? <p className="mt-1 text-danger">{t("courses.staff.optionNoneLeft")}</p> : null}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/** A Dhaka calendar day from an ISO instant. */
function dhakaDay(iso: string): string {
  return new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10);
}
