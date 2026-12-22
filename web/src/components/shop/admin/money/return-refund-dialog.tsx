"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { todayInDhaka } from "@/lib/api/shop/admin-offline";
import type { RefundMethod, ReturnInput, ReturnReason } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { countOf, moneyOf, round2 } from "./money-text";

/** One line of the sale or order that can come back. `unitPaid` is what was paid for one copy, after its share of any discount. */
export type ReturnableLine = {
  key: string;
  lineId?: string;
  bookId?: string | null;
  setId?: string | null;
  title: string;
  sold: number;
  returned: number;
  unitPaid: number;
};

export type { RefundMethod, ReturnInput, ReturnReason };

const REASONS: ReturnReason[] = ["CUSTOMER_RETURNED", "COURIER_FAILED", "PAYMENT_FAILED", "DAMAGED", "OTHER"];
const METHODS: RefundMethod[] = ["CASH", "BKASH", "NAGAD", "CARD", "BANK", "SSLCOMMERZ", "OTHER"];

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  lines: ReturnableLine[];
  paid: number;
  refunded: number;
  allowRestock: boolean;
  onSubmit: (input: ReturnInput) => Promise<void>;
};

/**
 * Copies coming back and a refund, for an offline sale or an online order. Lines come with the copies still out; with no lines
 * (an order not yet shipped) the dialog only records a refund. Closes itself when the save works; a refusal stays on screen.
 */
export function ReturnRefundDialog({ open, onClose, title, lines, paid, refunded, allowRestock, onSubmit }: Props) {
  const { t } = useLocale();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      description={t(lines.length > 0 ? "shopReturns.lead" : "shopReturns.refundOnlyLead")}
      className="sm:max-w-xl"
    >
      {open ? (
        <ReturnForm lines={lines} paid={paid} refunded={refunded} allowRestock={allowRestock} onClose={onClose} onSubmit={onSubmit} />
      ) : null}
    </Dialog>
  );
}

function ReturnForm({
  lines,
  paid,
  refunded,
  allowRestock,
  onClose,
  onSubmit,
}: Omit<Props, "open" | "title" | "onClose"> & { onClose: () => void }) {
  const { t, locale } = useLocale();
  const errorText = useShopErrorText();
  const today = todayInDhaka();
  const left = Math.max(0, round2(paid - refunded));
  const money = (value: number) => formatMoney(value, locale) ?? "";

  const [qtys, setQtys] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((line) => [line.key, "0"])));
  const [restock, setRestock] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(lines.map((line) => [line.key, allowRestock])),
  );
  const [reason, setReason] = useState<ReturnReason>("CUSTOMER_RETURNED");
  const [note, setNote] = useState("");
  /** null while the amount follows the copies picked; set once the user types an amount. */
  const [amountText, setAmountText] = useState<string | null>(null);
  const [method, setMethod] = useState<RefundMethod | "">("");
  const [refundedOn, setRefundedOn] = useState(today);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const maxOf = (line: ReturnableLine) => Math.max(0, line.sold - line.returned);
  const copiesOf = (line: ReturnableLine) => countOf(qtys[line.key] ?? "0");

  // The refund follows the copies picked, capped at what is left to refund, until the user types an amount.
  const worth = lines.reduce((sum, line) => sum + (copiesOf(line) ?? 0) * line.unitPaid, 0);
  const prefill = Math.min(Math.max(0, round2(worth)), left);
  const amountShown = amountText ?? String(prefill);
  const amount = moneyOf(amountShown);
  const amountValue = amount ?? 0;

  function lineError(line: ReturnableLine): string | null {
    const copies = copiesOf(line);
    if (copies === null) return t("shopReturns.copiesInvalid");
    if (copies > maxOf(line)) return t("shopReturns.tooMany", { max: maxOf(line) });
    return null;
  }

  const copiesCount = lines.reduce((sum, line) => sum + (copiesOf(line) ?? 0), 0);
  const copiesBad = lines.some((line) => lineError(line) !== null);
  const nothing = copiesCount === 0 && amountValue === 0;
  const noteMissing = reason === "OTHER" && note.trim() === "";
  const amountBad = amount === null;
  const amountTooHigh = amount !== null && amount > left;
  const methodMissing = amountValue > 0 && method === "";
  const dateMissing = refundedOn === "";
  const dateFuture = refundedOn > today;
  const hasIssues = copiesBad || nothing || noteMissing || amountBad || amountTooHigh || methodMissing || dateMissing || dateFuture;

  const noteError = tried && noteMissing ? t("shopReturns.noteRequired") : undefined;
  const amountError = tried && amountBad ? t("shopReturns.amountInvalid") : tried && amountTooHigh ? t("shopReturns.refundTooHigh") : undefined;
  const methodError = tried && methodMissing ? t("shopReturns.methodRequired") : undefined;
  const dateError = tried ? (dateMissing ? t("shopReturns.dateRequired") : dateFuture ? t("shopReturns.dateFuture") : undefined) : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (hasIssues || amount === null) return;
    const input: ReturnInput = {
      lines: lines
        .filter((line) => (copiesOf(line) ?? 0) > 0)
        .map((line) => ({
          ...(line.lineId ? { lineId: line.lineId } : {}),
          ...(line.bookId ? { bookId: line.bookId } : {}),
          ...(line.setId ? { setId: line.setId } : {}),
          qty: copiesOf(line) ?? 0,
          restock: restock[line.key] ?? false,
        })),
      reason,
      note: note.trim() || null,
      refundAmount: amount,
      refundMethod: amount > 0 && method !== "" ? method : null,
      refundedOn,
    };
    setBusy(true);
    setFailure(null);
    try {
      await onSubmit(input);
      onClose();
    } catch (error) {
      setFailure(errorText(error));
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-5" onSubmit={submit} noValidate>
      <p className="text-meta text-muted tabular-nums">
        {t("shopReturns.paidSoFar", { paid: money(paid), refunded: money(refunded) })}
      </p>

      {lines.length > 0 ? (
        <ul className="grid gap-3">
          {lines.map((line) => {
            const error = tried ? lineError(line) : null;
            const max = maxOf(line);
            return (
              <li key={line.key} className="grid gap-3 rounded-card border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="font-semibold">{line.title}</span>
                  <span className="text-meta text-muted tabular-nums">
                    {t("shopReturns.soldReturned", { sold: line.sold, returned: line.returned })}
                  </span>
                </div>
                <div className="flex flex-wrap items-end gap-4">
                  <Field label={t("shopReturns.copiesBack")} error={error ?? undefined}>
                    <NumberInput
                      min={0}
                      max={max}
                      disabled={max === 0}
                      invalid={Boolean(error)}
                      className="w-24"
                      value={qtys[line.key] ?? "0"}
                      onChange={(event) => setQtys((current) => ({ ...current, [line.key]: event.target.value }))}
                    />
                  </Field>
                  {allowRestock ? (
                    <div className="min-w-44">
                      <Switch
                        showLabel
                        label={t("shopReturns.backOnShelf")}
                        checked={restock[line.key] ?? false}
                        onCheckedChange={(checked) => setRestock((current) => ({ ...current, [line.key]: checked }))}
                      />
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <Field label={t("shopReturns.reasonLabel")} required>
        <Select value={reason} onChange={(event) => setReason(event.target.value as ReturnReason)}>
          {REASONS.map((item) => (
            <option key={item} value={item}>
              {t(`shopReturns.reason.${item}`)}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t("shopReturns.noteLabel")} required={reason === "OTHER"} error={noteError}>
        <Textarea
          rows={2}
          maxLength={500}
          invalid={Boolean(noteError)}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>

      <Field
        label={t("shopReturns.refundLabel")}
        hint={`${t("shopReturns.refundHint")} ${t("shopReturns.refundLeft", { amount: money(left) })}`}
        error={amountError}
      >
        <NumberInput
          min={0}
          invalid={Boolean(amountError)}
          className="w-40"
          value={amountShown}
          onChange={(event) => setAmountText(event.target.value)}
        />
      </Field>

      <Field label={t("shopReturns.methodLabel")} required={amountValue > 0} error={methodError}>
        <Select
          value={method}
          invalid={Boolean(methodError)}
          onChange={(event) => setMethod(event.target.value as RefundMethod | "")}
        >
          <option value="">{t("shopReturns.methodPick")}</option>
          {METHODS.map((item) => (
            <option key={item} value={item}>
              {t(`shopReturns.method.${item}`)}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t("shopReturns.dateLabel")} required error={dateError}>
        <TextInput
          type="date"
          max={today}
          invalid={Boolean(dateError)}
          value={refundedOn}
          onChange={(event) => setRefundedOn(event.target.value)}
        />
      </Field>

      {tried && nothing ? (
        <p role="alert" className="text-meta text-danger">
          {t("shopReturns.nothingChosen")}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {t("shopReturns.cancel")}
        </Button>
        <Button type="submit" loading={busy}>
          {t(lines.length > 0 ? "shopReturns.saveReturn" : "shopReturns.recordRefund")}
        </Button>
      </div>
    </form>
  );
}
