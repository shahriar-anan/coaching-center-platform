"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useCart } from "@/lib/shop/cart";

/**
 * The header's cart button. It shows only when the cart holds something, with the number of copies. The count is not on the
 * server, so the first render shows nothing and the badge appears after the browser reads the cart.
 */
export function CartButton() {
  const { t, locale } = useLocale();
  const { count } = useCart();
  if (count === 0) return null;
  const shown = count > 99 ? "99+" : formatNumber(count, locale);
  return (
    <Link
      href="/books/cart"
      aria-label={`${t("shopBuy.cart.title")} (${formatNumber(count, locale)})`}
      className={cn(
        "relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-text fx-transition duration-150 hover:bg-bg",
        fx.tint,
        fx.press,
      )}
    >
      <ShoppingBag aria-hidden="true" className="size-5" />
      <span
        aria-hidden="true"
        className="absolute end-0.5 top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-action px-1 text-pill font-bold tabular-nums text-on-action"
      >
        {shown}
      </span>
    </Link>
  );
}
