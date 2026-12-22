"use client";

import { useId, useState, type FormEvent } from "react";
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
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

/** Whole copies as typed: empty is null, anything that is not a whole number is NaN. */
function copiesOf(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * Stock for one book. A counted book has two modes: add or remove copies (with a reason that sets the sign), or set the exact count
 * after a stock take (saved as a counting mistake). A book that is not counted is set in or out of stock by hand. `initialDelta`
 * opens the add-or-remove mode with that change already set (the row's − and + buttons). Every change is kept in the stock moves.
 */
export function StockAdjustDialog({
  book,
  onClose,
  initialDelta,
}: {
  book: StaffBookRow | null;
  onClose: () => void;
  initialDelta?: number;
}) {
  const { t } = useLocale();
  return (
    <Dialog
      open={book !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={book ? t("shopStock.dialogTitle", { title: book.title }) : ""}
    >
      {book ? (
        book.stockQty == null ? (
          <ManualStock book={book} onDone={onClose} />
        ) : (
          <CountChange book={book} initialDelta={initialDelta} onDone={onClose} />
        )
      ) : null}
    </Dialog>
  );
}

/** A counted book: the two modes. */
function CountChange({ book, initialDelta, onDone }: { book: StaffBookRow; initialDelta?: number; onDone: () => void }) {
  const { t, locale } = useLocale();
  const [mode, setMode] = useState<"CHANGE" | "COUNT">("CHANGE");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-body font-semibold tabular-nums">{t("shopStock.now", { count: formatNumber(book.stockQty ?? 0, locale) })}</p>
        <AvailabilityLine availability={book.availability} stockLeft={book.stockQty} />
      </div>
      <SegmentedControl
        ariaLabel={t("shopStock.dialogTitle", { title: book.title })}
        value={mode}
        onChange={(next) => setMode(next as "CHANGE" | "COUNT")}
        options={[
          { value: "CHANGE", label: t("shopStock.modeChange") },
          { value: "COUNT", label: t("shopStock.modeCount") },
        ]}
      />
      {mode === "CHANGE" ? <ChangeForm book={book} initialDelta={initialDelta} onDone={onDone} /> : <SetCountForm book={book} onDone={onDone} />}
    </div>
  );
}

/** Add or remove copies. The reason sets the sign: new copies add, damage and loss take away; a counting mistake goes either way. */
function ChangeForm({ book, initialDelta, onDone }: { book: StaffBookRow; initialDelta?: number; onDone: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const adjust = useAdjustStock();
  const countId = useId();
  const count = book.stockQty ?? 0;
  const [reason, setReason] = useState<StockReason>(() => (initialDelta !== undefined && initialDelta < 0 ? "DAMAGED" : "RECEIVED"));
  const [amount, setAmount] = useState(() => (initialDelta !== undefined ? String(Math.abs(initialDelta)) : ""));
  const [direction, setDirection] = useState<"ADD" | "TAKE_OUT">(() => (initialDelta !== undefined && initialDelta < 0 ? "TAKE_OUT" : "ADD"));
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const typed = copiesOf(amount);
  const copies = typed === null || Number.isNaN(typed) ? 0 : typed;
  const positive = reason === "CORRECTION" ? direction === "ADD" : reason === "RECEIVED";
  const delta = positive ? copies : -copies;
  const after = count + delta;
  const invalid = copies <= 0 || typed === null || Number.isNaN(typed);
  const problem = invalid ? t("shopStock.countInvalid") : after < 0 ? t("shopStock.belowZero", { count: formatNumber(count, locale) }) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (problem) return;
    setFailure(null);
    try {
      await adjust.mutateAsync({ bookId: book.id, delta, reason, note: note.trim() || null });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (caught) {
      setFailure(errorText(caught));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopStock.reasonLabel")} required>
        <Select value={reason} onChange={(event) => setReason(event.target.value as StockReason)}>
          <option value="RECEIVED">{t("shopStock.reason.RECEIVED")}</option>
          <option value="DAMAGED">{t("shopStock.reason.DAMAGED")}</option>
          <option value="LOST">{t("shopStock.reason.LOST")}</option>
          <option value="CORRECTION">{t("shopStock.reason.CORRECTION")}</option>
        </Select>
      </Field>

      {reason === "CORRECTION" ? (
        <SegmentedControl
          ariaLabel={t("shopStock.directionLabel")}
          value={direction}
          onChange={(next) => setDirection(next as "ADD" | "TAKE_OUT")}
          options={[
            { value: "ADD", label: t("shopStock.direction.ADD") },
            { value: "TAKE_OUT", label: t("shopStock.direction.TAKE_OUT") },
          ]}
        />
      ) : null}

      <div className="grid gap-1.5">
        <label htmlFor={countId} className="text-label font-medium text-text">
          {t("shopStock.countLabel")}
          <span className="ms-1 text-muted" aria-hidden="true">
            *
          </span>
        </label>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            aria-label={t("shopStock.decrease")}
            className="min-h-11 min-w-11"
            disabled={copies <= 0}
            onClick={() => setAmount(String(Math.max(0, copies - 1)))}
          >
            −
          </Button>
          <NumberInput
            id={countId}
            min={0}
            className="w-28 text-center"
            value={amount}
            invalid={tried && Boolean(problem)}
            aria-invalid={tried && Boolean(problem) ? true : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
          <Button
            variant="secondary"
            aria-label={t("shopStock.increase")}
            className="min-h-11 min-w-11"
            onClick={() => setAmount(String(copies + 1))}
          >
            +
          </Button>
        </div>
        {tried && problem ? <p className="text-meta text-danger">{problem}</p> : null}
      </div>

      {problem === null ? (
        <p className="text-meta text-muted tabular-nums">{t("shopStock.after", { count: formatNumber(after, locale) })}</p>
      ) : null}

      <Field label={t("shopStock.note")}>
        <TextInput maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>

      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t("shopStock.cancel")}
        </Button>
        <Button type="submit" loading={adjust.isPending}>
          {t("shopStock.save")}
        </Button>
      </div>
    </form>
  );
}

/** Set the exact count after a stock take. The change is saved as a counting mistake. */
function SetCountForm({ book, onDone }: { book: StaffBookRow; onDone: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const adjust = useAdjustStock();
  const was = book.stockQty ?? 0;
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const now = copiesOf(text);
  const counted = now !== null && !Number.isNaN(now) ? now : null;
  const change = counted === null ? 0 : counted - was;
  const problem =
    counted === null ? t("shopStock.countSetInvalid") : change === 0 ? t("shopStock.noChange") : null;
  const shownDelta = change > 0 ? `+${formatNumber(change, locale)}` : formatNumber(change, locale);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (problem || counted === null) return;
    setFailure(null);
    try {
      await adjust.mutateAsync({ bookId: book.id, delta: change, reason: "CORRECTION", note: note.trim() || null });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (caught) {
      setFailure(errorText(caught));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopStock.countSetLabel")} required error={tried && problem ? problem : undefined}>
        <NumberInput min={0} className="w-40" value={text} invalid={tried && Boolean(problem)} onChange={(event) => setText(event.target.value)} />
      </Field>
      {counted !== null ? (
        <p className="text-meta text-muted tabular-nums">
          {t("shopStock.setWas", { was: formatNumber(was, locale), now: formatNumber(counted, locale), delta: shownDelta })}
        </p>
      ) : null}
      <Field label={t("shopStock.note")}>
        <TextInput maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t("shopStock.cancel")}
        </Button>
        <Button type="submit" loading={adjust.isPending}>
          {t("shopStock.save")}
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
      <p className="text-body text-muted">{t("shopStock.notCounted")}</p>
      <AvailabilityLine availability={book.availability} />
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" loading={manual.isPending} onClick={() => void set(false)}>
          {t("shopStock.setOut")}
        </Button>
        <Button loading={manual.isPending} onClick={() => void set(true)}>
          {t("shopStock.setIn")}
        </Button>
      </div>
    </div>
  );
}
