"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useAdjustStock, useManualStock, type StockReason } from "@/lib/api/shop/admin-catalog";
import type { StaffBookRow } from "@/lib/api/shop/types";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

/**
 * Stock for one book. A book with a count gets a change (received, damaged or a correction, with a minus sign to take copies out);
 * a book without a count is set in or out of stock by hand. Every change is kept in the stock moves.
 */
export function StockAdjustDialog({ book, onClose }: { book: StaffBookRow | null; onClose: () => void }) {
  const { t } = useLocale();
  return (
    <Dialog
      open={book !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={book ? t("shopCatalogAdmin.stock.adjustTitle", { title: book.title }) : ""}
    >
      {book ? book.stockQty == null ? <ManualStock book={book} onDone={onClose} /> : <CountChange book={book} onDone={onClose} /> : null}
    </Dialog>
  );
}

/** A book with a count: the change, its reason and a note. The count never goes below zero (the server refuses it). */
function CountChange({ book, onDone }: { book: StaffBookRow; onDone: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const adjust = useAdjustStock();
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState<StockReason>("RECEIVED");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const count = book.stockQty ?? 0;
  const change = Number(delta);
  const valid = delta.trim() !== "" && Number.isInteger(change) && change !== 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    if (!valid) {
      setError(t("shopCatalogAdmin.stock.invalidDelta"));
      return;
    }
    setError(null);
    try {
      await adjust.mutateAsync({ bookId: book.id, delta: change, reason, note: note.trim() || null });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (caught) {
      setFailure(errorText(caught));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-body font-semibold tabular-nums">{t("shopCatalogAdmin.stock.now", { count: formatNumber(count, locale) })}</p>
        <AvailabilityLine availability={book.availability} stockLeft={book.stockQty} />
      </div>
      <Field label={t("shopCatalogAdmin.stock.delta")} hint={error ? undefined : t("shopCatalogAdmin.stock.deltaHint")} error={error ?? undefined} required>
        <NumberInput value={delta} onChange={(event) => setDelta(event.target.value)} step={1} invalid={Boolean(error)} />
      </Field>
      {valid ? (
        <p className="text-meta text-muted tabular-nums">
          {t("shopCatalogAdmin.stock.after", { count: formatNumber(count + change, locale) })}
        </p>
      ) : null}
      <Field label={t("shopCatalogAdmin.stock.reason")} required>
        <Select value={reason} onChange={(event) => setReason(event.target.value as StockReason)}>
          <option value="RECEIVED">{t("shopCatalogAdmin.stock.reasonReceived")}</option>
          <option value="DAMAGED">{t("shopCatalogAdmin.stock.reasonDamaged")}</option>
          <option value="CORRECTION">{t("shopCatalogAdmin.stock.reasonCorrection")}</option>
        </Select>
      </Field>
      <Field label={t("shopCatalogAdmin.stock.note")}>
        <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t("shopCatalogAdmin.common.cancel")}
        </Button>
        <Button type="submit" loading={adjust.isPending}>
          {t("shopCatalogAdmin.common.save")}
        </Button>
      </div>
    </form>
  );
}

/** A book without a count: in stock or out, by hand. */
function ManualStock({ book, onDone }: { book: StaffBookRow; onDone: () => void }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const manual = useManualStock();
  const [failure, setFailure] = useState<string | null>(null);

  async function set(inStock: boolean) {
    setFailure(null);
    try {
      await manual.mutateAsync({ bookId: book.id, inStock });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (caught) {
      setFailure(errorText(caught));
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-body text-muted">{t("shopCatalogAdmin.stock.notCounted")}</p>
      <AvailabilityLine availability={book.availability} />
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" loading={manual.isPending} onClick={() => void set(false)}>
          {t("shopCatalogAdmin.stock.setOut")}
        </Button>
        <Button loading={manual.isPending} onClick={() => void set(true)}>
          {t("shopCatalogAdmin.stock.setIn")}
        </Button>
      </div>
    </div>
  );
}
