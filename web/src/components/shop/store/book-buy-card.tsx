"use client";

import { useState } from "react";
import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { NotifyMe } from "@/components/shop/buy/notify-me";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { PriceTag } from "@/components/shop/kit/price-tag";
import { useLocale } from "@/i18n/locale-context";
import type { BookDetail } from "@/lib/api/shop/types";
import { DeliveryLine } from "./delivery-strip";

/** Whether the book can be put in a cart at all. Out of stock books offer "Notify me" instead. */
export function isBuyable(book: Pick<BookDetail, "availability">): boolean {
  return book.availability !== "OUT_OF_STOCK";
}

/**
 * The buy panel (PLAN L6), right under the book's title: the price with its sale end and the stock on one side, the copies, Add to
 * Cart and Buy Now in one row on the other, and the slim delivery line under them. On a phone the price stays here and the buttons
 * move to the fixed bottom bar.
 */
export function BuyCard({ book }: { book: BookDetail }) {
  return (
    <section className="grid gap-4 rounded-card border border-border border-t-4 border-t-accent bg-card p-4 sm:p-5 fx:shadow-elev-1">
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <PriceTag price={book.price} size="detail" />
          <AvailabilityLine availability={book.availability} stockLeft={book.stockLeft} />
        </div>
        <div className="hidden lg:block">
          {isBuyable(book) ? (
            <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="row" maxQty={book.stockLeft ?? undefined} />
          ) : (
            <NotifyMe bookId={book.id} />
          )}
        </div>
      </div>
      <DeliveryLine info={book.delivery} />
    </section>
  );
}

/** The phone's fixed bottom bar: the price and the one button that buys or waits for stock. */
export function MobileBuyBar({ book }: { book: BookDetail }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card p-3 shadow-elev-2 lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <PriceTag price={book.price} />
        </div>
        {isBuyable(book) ? (
          <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="bar" maxQty={book.stockLeft ?? undefined} />
        ) : (
          <NotifyMe bookId={book.id} />
        )}
      </div>
    </div>
  );
}

/** Share with the device's own sheet when there is one, else copy the link. Shows what happened in a line under the buttons. */
export function ShareButton({ title }: { title: string }) {
  const { t } = useLocale();
  const [message, setMessage] = useState("");
  async function share() {
    const url = window.location.href;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage(t("shopStore.book.linkCopied"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage(t("shopStore.book.shareFailed"));
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex min-h-11 items-center rounded-control px-3 text-label font-semibold text-text-accent fx-transition hover:bg-accent/10"
      >
        {t("shopStore.book.share")}
      </button>
      <span role="status" aria-live="polite" className="text-meta text-muted">
        {message}
      </span>
    </span>
  );
}
