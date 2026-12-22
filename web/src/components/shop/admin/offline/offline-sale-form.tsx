"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  fetchOfflinePrice,
  PAYMENT_METHODS,
  todayInDhaka,
  useCreateOfflineSale,
  type PaymentMethod,
} from "@/lib/api/shop/admin-offline";
import { useStaffSets } from "@/lib/api/shop/admin-catalog";
import type { OfflineDiscountInput } from "@/lib/api/shop/types";
import { titleOf } from "@/components/shop/kit/shop-text";
import { BookFinder } from "@/components/shop/admin/catalog/book-finder";
import { methodKey } from "./offline-text";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

/** One line of the sale as it is being typed. Quantity and unit price stay text until the sale is saved. */
type DraftLine = {
  key: string;
  bookId?: string;
  setId?: string;
  title: string;
  listPrice: number;
  stockQty: number | null;
  counted: boolean;
  qty: string;
  unitPrice: string;
};

const QTY_MAX = 999;

/** A whole number of copies from 1 to 999, or null. */
function qtyOf(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 1 && n <= QTY_MAX ? n : null;
}

/** A price from 0 to 999999.99 with at most two decimals, or null. */
function priceOf(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n <= 999999.99 ? n : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** How the whole-sale discount is typed: a percent off, a taka amount off, or the new total. */
type DiscountKind = OfflineDiscountInput["kind"];

/**
 * The whole-sale discount in taka for what was typed (CONTRACTS 3.1): percent 0.01–100 of the subtotal, amount 0–subtotal, or new
 * total 0–subtotal (the discount is the difference). Empty means no discount. `error` when the text is not in range.
 */
function wholeSaleDiscount(kind: DiscountKind, text: string, subtotal: number): { discount: number; error: boolean } {
  const trimmed = text.trim();
  if (trimmed === "") return { discount: 0, error: false };
  const value = priceOf(trimmed);
  if (value === null) return { discount: 0, error: true };
  if (kind === "PERCENT") {
    if (value <= 0 || value > 100) return { discount: 0, error: true };
    return { discount: round2((subtotal * value) / 100), error: false };
  }
  if (value > subtotal) return { discount: 0, error: true };
  return { discount: kind === "AMOUNT" ? value : round2(subtotal - value), error: false };
}

function keyOf(item: { bookId?: string; setId?: string }): string {
  return item.bookId ? `book:${item.bookId}` : `set:${item.setId}`;
}

/** The new sale form: add books and sets, check the prices and stock, pick how the buyer paid, save. */
export function OfflineSaleForm() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const router = useRouter();
  const sets = useStaffSets();
  const save = useCreateOfflineSale();
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [soldOn, setSoldOn] = useState(todayInDhaka);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [note, setNote] = useState("");
  const [setId, setSetId] = useState("");
  const [discountKind, setDiscountKind] = useState<DiscountKind>("PERCENT");
  const [discountText, setDiscountText] = useState("");
  const [error, setError] = useState<string | null>(null);

  /** Adds a book or set, or one more copy when it is already in the list. */
  async function add(item: { bookId?: string; setId?: string }) {
    try {
      const price = await fetchOfflinePrice(item);
      const key = keyOf(item);
      setLines((current) => {
        if (current.some((line) => line.key === key)) {
          return current.map((line) =>
            line.key === key ? { ...line, qty: String(Math.min(QTY_MAX, (qtyOf(line.qty) ?? 0) + 1)) } : line,
          );
        }
        return [
          ...current,
          {
            key,
            bookId: item.bookId,
            setId: item.setId,
            title: price.title,
            listPrice: Number(price.listPrice),
            stockQty: price.stockQty ?? null,
            counted: price.counted,
            qty: "1",
            unitPrice: String(Number(price.listPrice)),
          },
        ];
      });
    } catch (failure) {
      toast({ title: errorText(failure), tone: "danger" });
    }
  }

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  const lineValid = (line: DraftLine) => qtyOf(line.qty) !== null && priceOf(line.unitPrice) !== null;
  const listTotal = round2(lines.reduce((sum, line) => sum + (qtyOf(line.qty) ?? 0) * line.listPrice, 0));
  /** What the lines add up to, after any per-book price change. */
  const subtotal = round2(lines.reduce((sum, line) => sum + (qtyOf(line.qty) ?? 0) * (priceOf(line.unitPrice) ?? 0), 0));
  const bookDiscount = round2(listTotal - subtotal);
  const sale = wholeSaleDiscount(discountKind, discountText, subtotal);
  const saleDiscount = sale.discount;
  const total = round2(subtotal - saleDiscount);
  const canSave = lines.length > 0 && lines.every(lineValid) && Boolean(soldOn) && !sale.error && !save.isPending;

  async function submit() {
    setError(null);
    try {
      const saved = await save.mutateAsync({
        soldOn,
        paymentMethod: method,
        buyerName: buyerName.trim() || undefined,
        buyerPhone: buyerPhone.trim() || undefined,
        note: note.trim() || undefined,
        lines: lines.map((line) => ({
          bookId: line.bookId,
          setId: line.setId,
          qty: Number(line.qty),
          unitPrice: Number(line.unitPrice),
        })),
        saleDiscount: saleDiscount > 0 ? { kind: discountKind, value: Number(discountText.trim()) } : null,
      });
      toast({ title: t("shopOffline.saved", { code: saved.saleCode }), tone: "ok" });
      router.push(`/staff/bookstore/offline-sales/${saved.id}`);
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  const columns: Column<DraftLine>[] = [
    {
      key: "item",
      header: t("shopOffline.col.item"),
      cell: (line) => {
        const qty = qtyOf(line.qty) ?? 0;
        const short = line.counted && typeof line.stockQty === "number" && qty > line.stockQty;
        return (
          <div className="grid gap-1">
            <span className="font-semibold">{line.title}</span>
            {line.counted && typeof line.stockQty === "number" ? (
              <span className={short ? "text-meta text-danger" : "text-meta text-muted"}>
                {short ? t("shopOffline.notEnough", { count: line.stockQty }) : t("shopOffline.inStock", { count: line.stockQty })}
              </span>
            ) : (
              <span className="text-meta text-muted">{t("shopOffline.notCounted")}</span>
            )}
          </div>
        );
      },
    },
    {
      key: "qty",
      header: t("shopOffline.col.qty"),
      width: "w-28",
      cell: (line) => (
        <TextInput
          aria-label={t("shopOffline.col.qty")}
          inputMode="numeric"
          maxLength={3}
          className="w-20"
          value={line.qty}
          invalid={qtyOf(line.qty) === null}
          onChange={(event) => updateLine(line.key, { qty: event.target.value })}
        />
      ),
    },
    {
      key: "unitPrice",
      header: t("shopOffline.col.unitPrice"),
      width: "w-40",
      cell: (line) => {
        const unit = priceOf(line.unitPrice);
        return (
          <div className="grid gap-1">
            <TextInput
              aria-label={t("shopOffline.col.unitPrice")}
              inputMode="decimal"
              className="w-28"
              value={line.unitPrice}
              invalid={unit === null}
              onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })}
            />
            {unit !== null && unit < line.listPrice ? (
              <span className="text-meta text-muted">
                {t("shopOffline.listPrice", { amount: formatMoney(line.listPrice, locale) ?? "" })}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "lineTotal",
      header: t("shopOffline.col.lineTotal"),
      align: "end",
      nowrap: true,
      cell: (line) => (
        <span className="tabular-nums">
          {formatMoney(round2((qtyOf(line.qty) ?? 0) * (priceOf(line.unitPrice) ?? 0)), locale)}
        </span>
      ),
    },
    {
      key: "remove",
      header: <span className="sr-only">{t("shopOffline.removeLine")}</span>,
      align: "end",
      cell: (line) => (
        <Button variant="ghost" size="sm" onClick={() => removeLine(line.key)}>
          {t("shopOffline.removeLine")}
        </Button>
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopOffline.newTitle")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopOffline.title"), href: "/staff/bookstore/offline-sales" },
          { label: t("shopOffline.newSale") },
        ]}
      />
      <p className="text-body text-muted">{t("shopOffline.newLead")}</p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <section aria-labelledby="offline-add-title" className="grid gap-4 rounded-card border border-border bg-card p-5">
            <h2 id="offline-add-title" className="text-label font-semibold">
              {t("shopOffline.addBooks")}
            </h2>
            <BookFinder
              picked={null}
              onPick={(row) => void add({ bookId: row.id })}
              onClear={() => {}}
              caption={t("shopOffline.findBook")}
              clearLabel={t("shopOffline.clear")}
            />
            <div className="flex flex-wrap items-end gap-3">
              <div className="grid min-w-0 flex-1 gap-1.5">
                <Field label={t("shopOffline.pickSet")}>
                  <Select value={setId} onChange={(event) => setSetId(event.target.value)}>
                    <option value="">—</option>
                    {(sets.data ?? []).map((set) => (
                      <option key={set.id} value={set.id}>
                        {titleOf(set, locale)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button
                variant="secondary"
                disabled={!setId}
                onClick={() => {
                  void add({ setId });
                  setSetId("");
                }}
              >
                {t("shopOffline.addSet")}
              </Button>
            </div>
          </section>

          <Table
            columns={columns}
            rows={lines}
            rowKey={(line) => line.key}
            empty={<p className="rounded-card border border-border bg-card p-5 text-body text-muted">{t("shopOffline.noLines")}</p>}
          />

          <section aria-labelledby="offline-discount-title" className="grid gap-4 rounded-card border border-border bg-card p-5">
            <div className="grid gap-1">
              <h2 id="offline-discount-title" className="text-label font-semibold">
                {t("shopOffline.wholeSaleTitle")}
              </h2>
              <p className="text-meta text-muted">{t("shopOffline.wholeSaleHint")}</p>
            </div>
            <SegmentedControl
              ariaLabel={t("shopOffline.wholeSaleTitle")}
              value={discountKind}
              onChange={(next) => {
                setDiscountKind(next as DiscountKind);
                setDiscountText("");
              }}
              options={[
                { value: "PERCENT", label: t("shopOffline.discountPercent") },
                { value: "AMOUNT", label: t("shopOffline.discountAmount") },
                { value: "TOTAL", label: t("shopOffline.discountTotal") },
              ]}
            />
            <Field
              label={t(`shopOffline.discountValue.${discountKind}`)}
              error={sale.error ? t(`shopOffline.discountRange.${discountKind}`, { max: formatMoney(subtotal, locale) ?? "" }) : undefined}
            >
              <NumberInput
                min={0}
                invalid={sale.error}
                className="w-40"
                value={discountText}
                onChange={(event) => setDiscountText(event.target.value)}
              />
            </Field>
          </section>
        </div>

        <aside className="grid content-start gap-4 rounded-card border border-border bg-card p-5 lg:sticky lg:top-20">
          <Field label={t("shopOffline.soldOn")} required>
            <TextInput type="date" value={soldOn} max={todayInDhaka()} onChange={(event) => setSoldOn(event.target.value)} />
          </Field>
          <Field label={t("shopOffline.method.label")} required>
            <Select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((item) => (
                <option key={item} value={item}>
                  {t(methodKey(item))}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("shopOffline.buyerName")} hint={t("shopOffline.optional")}>
            <TextInput maxLength={120} value={buyerName} onChange={(event) => setBuyerName(event.target.value)} />
          </Field>
          <Field label={t("shopOffline.buyerPhone")} hint={t("shopOffline.optional")}>
            <TextInput maxLength={32} inputMode="tel" value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} />
          </Field>
          <Field label={t("shopOffline.note")} hint={t("shopOffline.optional")}>
            <Textarea maxLength={500} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>

          <dl className="grid gap-2 border-t border-border pt-4 text-body">
            {listTotal !== subtotal ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">{t("shopOffline.listTotal")}</dt>
                <dd className="tabular-nums">{formatMoney(listTotal, locale)}</dd>
              </div>
            ) : null}
            {bookDiscount > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">{t("shopOffline.discount")}</dt>
                <dd className="tabular-nums">{formatMoney(bookDiscount, locale)}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">{t("shopOffline.subtotal")}</dt>
              <dd className="tabular-nums">{formatMoney(subtotal, locale)}</dd>
            </div>
            {saleDiscount > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">{t("shopOffline.wholeSaleDiscount")}</dt>
                <dd className="tabular-nums">{formatMoney(saleDiscount, locale)}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="font-semibold">{t("shopOffline.totalToCollect")}</dt>
              <dd className="text-title tabular-nums">{formatMoney(total, locale)}</dd>
            </div>
          </dl>

          {error ? (
            <p role="alert" className="text-meta text-danger">
              {error}
            </p>
          ) : null}
          <Button fullWidth disabled={!canSave} loading={save.isPending} onClick={() => void submit()}>
            {t("shopOffline.save")}
          </Button>
        </aside>
      </div>
    </div>
  );
}
