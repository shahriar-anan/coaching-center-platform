"use client";

import Link from "next/link";
import { ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ErrorState } from "@/components/ui/error-state";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import { useDeliveryInfo, useQuote } from "@/lib/api/shop/buy";
import type { CartItem, QuoteLine } from "@/lib/api/shop/types";
import { useUser } from "@/lib/auth/session-context";
import { MAX_QTY, useCart } from "@/lib/shop/cart";
import { BookCover } from "@/components/shop/kit/book-cover";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";
import { bookPath } from "@/components/shop/kit/shop-text";

/** The quote line for a cart line: the same book, or the same set. */
function lineFor(item: CartItem, lines: QuoteLine[] | undefined): QuoteLine | undefined {
  return lines?.find((line) => (item.bookId ? line.bookId === item.bookId : line.setId === item.setId));
}

/**
 * The cart: the books, the server's prices and stock, the free-delivery nudge, and the way on to checkout (PLAN 3.5). The browser
 * keeps the cart; every price and stock figure here comes from the quote.
 */
export function CartPage() {
  const { t, locale } = useLocale();
  const user = useUser();
  const { items, setQty, remove } = useCart();
  const quote = useQuote(items, null);
  const info = useDeliveryInfo();

  if (items.length === 0) {
    return (
      <ShopEmpty message={t("shopBuy.cart.empty")}>
        <p className="max-w-prose text-meta text-muted">{t("shopBuy.cart.emptyBody")}</p>
        <Button variant="secondary" href="/books">
          {t("shopBuy.cart.browse")}
        </Button>
      </ShopEmpty>
    );
  }

  const data = quote.data;
  const subtotal = data?.subtotal ?? 0;
  const listTotal = data?.listTotal ?? subtotal;
  const saving = listTotal - subtotal;
  const freeFrom = data?.freeFrom ?? null;
  const freeReached = freeFrom !== null && subtotal >= freeFrom;
  const hasProblem = !data || data.lines.some((line) => line.problem);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
      <section aria-labelledby="cart-title" className="grid min-w-0 gap-4">
        <h1 id="cart-title" className="text-title font-extrabold text-text">
          {t("shopBuy.cart.title")}
        </h1>
        {quote.isError ? <ErrorState onRetry={() => void quote.refetch()} error={quote.error} /> : null}
        <ul className="grid gap-3">
          {items.map((item) => (
            <li key={item.bookId ?? item.setId}>
              <CartRow
                item={item}
                line={lineFor(item, data?.lines)}
                pending={quote.isPending}
                onQty={(qty) => setQty(item, qty)}
                onRemove={() => remove(item)}
              />
            </li>
          ))}
        </ul>
      </section>

      <aside aria-label={t("shopBuy.checkout.summary")} className="grid gap-4 rounded-card border border-border bg-card p-5 md:sticky md:top-24">
        {quote.isPending ? <p className="text-meta text-muted">{t("shopBuy.cart.checking")}</p> : null}
        <dl className="grid gap-2 text-label">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">{t("shopBuy.cart.books")}</dt>
            <dd className="tabular-nums text-text">{formatMoney(subtotal, locale)}</dd>
          </div>
          {saving > 0 ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">{t("shopBuy.cart.save", { amount: formatMoney(saving, locale) ?? "" })}</dt>
            </div>
          ) : null}
        </dl>

        {freeFrom !== null ? (
          <p className={cn("rounded-control px-3 py-2 text-meta font-semibold", freeReached ? "bg-ok/10 text-ok-text" : "bg-bg text-text")}>
            {freeReached
              ? t("shopBuy.cart.freeReached")
              : t("shopBuy.cart.freeMore", { amount: formatMoney(freeFrom - subtotal, locale) ?? "" })}
          </p>
        ) : null}

        <div className="grid gap-1 text-meta text-muted">
          {info.data ? (
            <>
              <p>
                {t("shopBuy.cart.feeInside", {
                  fee: freeReached ? t("shopBuy.cart.feeFree") : (formatMoney(info.data.insideFee, locale) ?? ""),
                })}
              </p>
              <p>
                {t("shopBuy.cart.feeOutside", {
                  fee: freeReached ? t("shopBuy.cart.feeFree") : (formatMoney(info.data.outsideFee, locale) ?? ""),
                })}
              </p>
            </>
          ) : null}
          <p>{t("shopBuy.cart.delivery")}</p>
        </div>

        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <span className="text-label font-semibold text-text">{t("shopBuy.cart.total")}</span>
          <span className="text-title font-extrabold tabular-nums text-text-accent">{formatMoney(subtotal, locale)}</span>
        </div>

        {hasProblem && !quote.isPending ? <p className="text-meta font-semibold text-danger">{t("shopBuy.cart.fixFirst")}</p> : null}

        {user ? (
          hasProblem ? (
            <Button fullWidth size="lg" disabled>
              {t("shopBuy.cart.checkout")}
            </Button>
          ) : (
            <Button fullWidth size="lg" href="/books/checkout" trailingIcon={<ArrowRight className="size-4" />}>
              {t("shopBuy.cart.checkout")}
            </Button>
          )
        ) : (
          <Button fullWidth size="lg" href="/login?next=%2Fbooks%2Fcheckout">
            {t("shopBuy.cart.checkoutSignIn")}
          </Button>
        )}
        <p className="text-meta text-muted">{t("shopBuy.cart.priceNote")}</p>
      </aside>
    </div>
  );
}

/** One line of the cart: the cover, the title, the price, the copies, and what the server says about it. */
function CartRow({
  item,
  line,
  pending,
  onQty,
  onRemove,
}: {
  item: CartItem;
  line: QuoteLine | undefined;
  pending: boolean;
  onQty: (qty: number) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useLocale();
  const limit = Math.max(1, Math.min(MAX_QTY, line?.maxQty ?? MAX_QTY));
  const href = item.bookId ? bookPath(item.bookId) : `/books/sets/${item.setId}`;
  const title = line?.title ?? "";
  const problem = line?.problem ?? null;
  const cheaper = line ? line.unitPrice < line.listPrice : false;

  return (
    <article className="flex min-w-0 gap-4 rounded-card border border-border bg-card p-3 sm:p-4">
      <Link href={href} className="w-20 shrink-0 sm:w-24" tabIndex={-1} aria-hidden="true">
        <BookCover src={line?.coverUrl} title={title} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <Link href={href} className="line-clamp-2 min-w-0 text-body font-bold leading-snug text-text hover:text-text-accent">
            {title || (pending ? t("shopBuy.cart.checking") : "")}
          </Link>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${t("shopBuy.cart.remove")}: ${title}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control px-2 text-meta font-semibold text-danger hover:underline"
          >
            <Trash2 aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{t("shopBuy.cart.remove")}</span>
          </button>
        </div>

        {line ? (
          <p className="flex flex-wrap items-baseline gap-x-2 text-meta">
            <span className="tabular-nums font-semibold text-text">{formatMoney(line.unitPrice, locale)}</span>
            {cheaper ? <s className="tabular-nums text-muted">{formatMoney(line.listPrice, locale)}</s> : null}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <QtyControl value={item.qty} max={limit} onChange={onQty} disabled={!line} />
          {line ? <span className="text-label font-bold tabular-nums text-text">{formatMoney(line.lineTotal, locale)}</span> : null}
        </div>

        {problem ? (
          <div className="flex flex-wrap items-center gap-3 text-meta font-semibold text-danger">
            <span>
              {problem === "NOT_ENOUGH_STOCK"
                ? t(`shopBuy.cart.problem.${problem}`, { count: formatNumber(line?.maxQty ?? 0, locale) })
                : t(`shopBuy.cart.problem.${problem}`)}
            </span>
            {problem === "NOT_ENOUGH_STOCK" && line?.maxQty ? (
              <button type="button" onClick={() => onQty(line.maxQty ?? 1)} className="min-h-11 underline underline-offset-4">
                {t("shopBuy.cart.setTo", { count: formatNumber(line.maxQty, locale) })}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** A copies stepper for one cart line, 44 px buttons, capped at the most the server will sell. */
function QtyControl({ value, max, onChange, disabled }: { value: number; max: number; onChange: (qty: number) => void; disabled?: boolean }) {
  const { t, locale } = useLocale();
  return (
    <div role="group" aria-label={t("shopBuy.addToCart.copies")} className="inline-flex items-center rounded-control border border-border-control bg-card">
      <button
        type="button"
        aria-label={t("shopBuy.addToCart.fewer")}
        disabled={disabled || value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
        className="inline-flex size-11 items-center justify-center rounded-control text-text fx-transition hover:bg-bg disabled:cursor-not-allowed disabled:text-muted"
      >
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <output aria-live="polite" className="min-w-10 text-center text-label font-semibold tabular-nums text-text">
        {formatNumber(value, locale)}
      </output>
      <button
        type="button"
        aria-label={t("shopBuy.addToCart.more")}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="inline-flex size-11 items-center justify-center rounded-control text-text fx-transition hover:bg-bg disabled:cursor-not-allowed disabled:text-muted"
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
