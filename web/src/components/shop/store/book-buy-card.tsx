"use client";

import { useState } from "react";
import { AddToCart } from "@/components/shop/buy/add-to-cart";
import { NotifyMe } from "@/components/shop/buy/notify-me";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { PriceTag } from "@/components/shop/kit/price-tag";
import { useLocale } from "@/i18n/locale-context";
import type { BookDetail } from "@/lib/api/shop/types";
import { DeliveryStrip } from "./delivery-strip";

/** Whether the book can be put in a cart at all. Out of stock books offer "Notify me" instead. */
export function isBuyable(book: Pick<BookDetail, "availability">): boolean {
  return book.availability !== "OUT_OF_STOCK";
}

/**
 * The buy card (PLAN 3.3): the price with its sale end, the stock line, the delivery fees and days, and Add to cart with Buy now.
 * It has the gold top edge of the course buy card and stays in view while the book's details scroll by on a desktop. On a phone the
 * bottom bar takes its place, so the card is hidden there.
 */
export function BuyCard({ book }: { book: BookDetail }) {
  return (
    <aside className="hidden content-start gap-4 rounded-card border border-border border-t-4 border-t-accent bg-card p-5 fx:shadow-elev-2 lg:sticky lg:top-24 lg:grid">
      <PriceTag price={book.price} size="detail" />
      <AvailabilityLine availability={book.availability} stockLeft={book.stockLeft} />
      <DeliveryStrip info={book.delivery} compact />
      {isBuyable(book) ? (
        <AddToCart item={{ kind: "BOOK", id: book.id }} available variant="page" maxQty={book.stockLeft ?? undefined} />
      ) : (
        <NotifyMe bookId={book.id} />
      )}
    </aside>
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
