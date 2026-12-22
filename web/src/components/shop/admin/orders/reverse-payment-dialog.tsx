"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useLocale } from "@/i18n/locale-context";

/**
 * Marks the online payments of an order as reversed (the money did not stay with the shop). A note is required: the API keeps it
 * with the payment. `onConfirm` may throw; the dialog then stays open with the text of the error.
 */
export function ReversePaymentDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const { t } = useLocale();
  const [note, setNote] = useState("");
  const trimmed = note.trim();

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("shopAdmin.action.REVERSE_PAYMENT.title")}
      body={t("shopAdmin.action.REVERSE_PAYMENT.body")}
      confirmLabel={t("shopAdmin.action.REVERSE_PAYMENT.confirm")}
      tone="danger"
      confirmDisabled={trimmed.length === 0}
      onConfirm={() => onConfirm(trimmed)}
    >
      <Field label={t("shopAdmin.action.REVERSE_PAYMENT.note")} required>
        <Textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </ConfirmDialog>
  );
}
