"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useOrderAction } from "@/lib/api/shop/admin-orders";
import type { Courier, OrderAction, OrderActionKind, StaffOrder } from "@/lib/api/shop/types";

/** Steps that need a few words or a number from the staff. The rest need only a yes. */
export const INPUT_KINDS: OrderActionKind[] = ["SHIP", "CANCEL", "REFUND", "RETURN", "NOTE"];

/**
 * The steps the order page offers as buttons. Notes, the address and the phone flag have their own place on the page. Return / Refund,
 * Delete and Mark payment as reversed are offered on the page as their own buttons (client round), so the old RETURN and REFUND steps
 * are not listed here any more; their dialog code stays for any other caller.
 */
export const BUTTON_KINDS: OrderActionKind[] = [
  "CONFIRM",
  "PACK",
  "SHIP",
  "READY_FOR_PICKUP",
  "DELIVER",
  "COLLECT",
  "CASH_RECEIVED",
  "CANCEL",
];

/**
 * One staff step in a small dialog. It opens only for a step the API offers in `nextActions`. The dialog asks for what the step needs
 * (a courier for SHIP, a reason for CANCEL, an amount and note for REFUND, and so on), sends it, and shows the API's refusal in words.
 */
export function OrderActionDialog({
  orderId,
  order,
  kind,
  couriers,
  onClose,
}: {
  orderId: string;
  order: StaffOrder;
  kind: OrderActionKind;
  couriers: Courier[];
  onClose: () => void;
}) {
  const { t } = useLocale();
  const { formatMoney } = useFormat();
  const errorText = useShopErrorText();
  const mutation = useOrderAction(orderId);
  const [courierId, setCourierId] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");

  const base = `shopAdmin.action.${kind}`;
  const activeCouriers = couriers.filter((courier) => courier.active);
  const amountValue = Number(amount);
  const paid = Number(order.paid);

  // Each step's own check. The API checks again; this only keeps the button off until the words are there.
  const valid = (() => {
    switch (kind) {
      case "SHIP":
        return Boolean(courierId);
      case "CANCEL":
        return reason.trim().length > 0;
      case "REFUND":
        return amount !== "" && amountValue > 0 && amountValue <= paid && note.trim().length > 0;
      case "NOTE":
        return note.trim().length > 0;
      default:
        return true;
    }
  })();

  function payload(): OrderAction {
    switch (kind) {
      case "SHIP":
        return { kind, courierId, trackingCode: trackingCode.trim() || undefined };
      case "CANCEL":
        return { kind, reason: reason.trim() };
      case "REFUND":
        return { kind, amount: amountValue, note: note.trim() };
      case "RETURN":
        return { kind, reason: reason.trim() || undefined };
      case "NOTE":
        return { kind, note: note.trim() };
      default:
        return { kind };
    }
  }

  async function confirm() {
    try {
      await mutation.mutateAsync(payload());
    } catch (error) {
      // The dialog shows the text it is given; a refusal arrives as a shopErrors key.
      throw new Error(errorText(error));
    }
  }

  const bodyText = t(`${base}.body`);

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(`${base}.title`)}
      body={bodyText || undefined}
      confirmLabel={t(`${base}.confirm`)}
      tone={kind === "CANCEL" ? "danger" : undefined}
      confirmDisabled={!valid}
      onConfirm={confirm}
    >
      {kind === "SHIP" ? (
        <>
          <Field label={t(`${base}.courier`)} required>
            <Select value={courierId} onChange={(event) => setCourierId(event.target.value)}>
              <option value="">{t("shopAdmin.orders.bulk.courierPick")}</option>
              {activeCouriers.map((courier) => (
                <option key={courier.id} value={courier.id}>
                  {courier.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t(`${base}.tracking`)}>
            <TextInput maxLength={100} value={trackingCode} onChange={(event) => setTrackingCode(event.target.value)} />
          </Field>
        </>
      ) : null}
      {kind === "CANCEL" ? (
        <Field label={t(`${base}.reason`)} required>
          <Textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      ) : null}
      {kind === "RETURN" ? (
        <Field label={t(`${base}.reason`)}>
          <Textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      ) : null}
      {kind === "REFUND" ? (
        <>
          <Field label={t(`${base}.amount`)} required hint={t(`${base}.amountHint`, { amount: formatMoney(order.paid) ?? "" })}>
            <NumberInput min={1} max={paid} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} />
          </Field>
          <Field label={t(`${base}.note`)} required>
            <Textarea rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </>
      ) : null}
      {kind === "NOTE" ? (
        <Field label={t(`${base}.note`)} required>
          <Textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      ) : null}
      {kind === "CASH_RECEIVED" ? (
        <p className="text-section font-semibold tabular-nums">
          {formatMoney(order.due) ?? ""}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
