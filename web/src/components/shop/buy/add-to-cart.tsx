"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Minus, Plus, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { addToCart, MAX_QTY } from "@/lib/shop/cart";

/**
 * "Add to cart" for a book or a set. `card` is one button for a shelf; `page` adds a copies stepper and the "Added" line; `bar` is
 * `row` is `page` with the stepper and both buttons on one line; `bar` is the phone's bottom bar, `page` without the stepper; `icon` is the square cart button beside a phone card's price. A
 * sold-out item shows a disabled button.
 */
export type AddToCartProps = {
  item: { kind: "BOOK" | "SET"; id: string };
  available: boolean;
  maxQty?: number;
  variant: "card" | "page" | "row" | "bar" | "icon";
};

/** How long the "Added" line stays, in milliseconds. */
const ADDED_FOR_MS = 3000;

/** Puts the chosen copies in the cart and opens the checkout, which lists everything the cart holds. */
function BuyNow({ full, onBuy }: { full: boolean; onBuy: () => void }) {
  const { t } = useLocale();
  const router = useRouter();
  return (
    <Button
      size="lg"
      className={cn("min-w-0 flex-1", full && "basis-full")}
      onClick={() => {
        onBuy();
        router.push("/books/checkout");
      }}
    >
      {t("shopBuy.addToCart.buyNow")}
    </Button>
  );
}

export function AddToCart({ item, available, maxQty, variant }: AddToCartProps) {
  const { t, locale } = useLocale();
  const [qty, setQty] = useState(1);
  // When the last add happened. Each add sets a new value, so the timer starts again even while the line is showing.
  const [addedAt, setAddedAt] = useState<number | null>(null);
  const added = addedAt !== null;
  const limit = Math.max(1, Math.min(MAX_QTY, maxQty ?? MAX_QTY));
  const current = Math.min(qty, limit);

  // The "Added" line goes away by itself.
  useEffect(() => {
    if (addedAt === null) return;
    const timer = window.setTimeout(() => setAddedAt(null), ADDED_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [addedAt]);

  if (!available) {
    if (variant === "icon") return null;
    return (
      <Button variant="secondary" size={variant === "card" ? "sm" : "lg"} fullWidth disabled>
        {t("shopCommon.availability.out")}
      </Button>
    );
  }

  const key = item.kind === "BOOK" ? { bookId: item.id } : { setId: item.id };

  function add() {
    addToCart({ ...key, qty: current });
    setAddedAt(Date.now());
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={add}
        aria-label={added ? t("shopBuy.addToCart.added") : t("shopCommon.addToCart")}
        title={t("shopCommon.addToCart")}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-action text-on-action fx-transition duration-150 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {added ? <Check aria-hidden="true" className="size-5" /> : <ShoppingCart aria-hidden="true" className="size-5" />}
      </button>
    );
  }

  if (variant === "card") {
    return (
      <Button variant="secondary" size="sm" fullWidth onClick={add} aria-live="polite">
        {added ? (
          <>
            <Check aria-hidden="true" className="size-4" />
            {t("shopBuy.addToCart.added")}
          </>
        ) : (
          <>
            <ShoppingCart aria-hidden="true" className="size-4" />
            {t("shopCommon.addToCart")}
          </>
        )}
      </Button>
    );
  }

  return (
    <div className={cn("grid gap-2", variant === "page" ? "" : "min-w-0")}>
      <div className="flex flex-wrap items-center gap-3">
        {variant === "page" || variant === "row" ? (
          <div role="group" aria-label={t("shopBuy.addToCart.copies")} className="inline-flex items-center rounded-control border border-border-control bg-card">
            <button
              type="button"
              aria-label={t("shopBuy.addToCart.fewer")}
              disabled={current <= 1}
              onClick={() => setQty(Math.max(1, current - 1))}
              className="inline-flex size-11 items-center justify-center rounded-control text-text fx-transition hover:bg-bg disabled:cursor-not-allowed disabled:text-muted"
            >
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <output aria-live="polite" className="min-w-10 text-center text-label font-semibold tabular-nums text-text">
              {formatNumber(current, locale)}
            </output>
            <button
              type="button"
              aria-label={t("shopBuy.addToCart.more")}
              disabled={current >= limit}
              onClick={() => setQty(Math.min(limit, current + 1))}
              className="inline-flex size-11 items-center justify-center rounded-control text-text fx-transition hover:bg-bg disabled:cursor-not-allowed disabled:text-muted"
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : null}
        <Button variant="secondary" size="lg" onClick={add} className={cn("min-w-0 flex-1 whitespace-nowrap", variant === "page" && "basis-full")}>
          {t("shopCommon.addToCart")}
        </Button>
        <BuyNow full={variant === "page"} onBuy={() => addToCart({ ...key, qty: current })} />
      </div>
      {(variant === "page" || variant === "row") && limit < MAX_QTY ? (
        <p className="text-meta text-muted">{t("shopBuy.addToCart.limit", { count: formatNumber(limit, locale) })}</p>
      ) : null}
      <p aria-live="polite" className={cn("text-meta text-ok-text", variant === "row" ? "min-h-0 empty:hidden" : "min-h-5")}>
        {added ? (
          <>
            <Check aria-hidden="true" className="me-1 inline size-4" />
            {t("shopBuy.addToCart.added")}{" "}
            <Link href="/books/cart" className="font-semibold text-text-accent underline underline-offset-4">
              {t("shopBuy.addToCart.goToCart")}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
