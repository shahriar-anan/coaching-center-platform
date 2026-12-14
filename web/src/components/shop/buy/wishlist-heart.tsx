"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useToggleWishlist, useWishlistIds } from "@/lib/api/shop/buy";
import { useUser } from "@/lib/auth/session-context";

/**
 * The heart on a book: adds it to the Wish List or takes it off. A visitor's heart is a link to sign in, which comes back to the
 * page they were on. Staff have no wishlist, so they see no heart.
 */
export function WishlistHeart({ bookId, className }: { bookId: string; className?: string }) {
  const { t } = useLocale();
  const user = useUser();
  const pathname = usePathname();
  const ids = useWishlistIds();
  const toggle = useToggleWishlist();
  const { toast } = useToast();
  const classes = cn(
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border-control bg-card text-text fx-transition duration-150",
    fx.press,
    className,
  );

  if (!user) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} aria-label={t("shopBuy.wishlist.signIn")} className={classes}>
        <Heart aria-hidden="true" className="size-5" />
      </Link>
    );
  }

  // The wishlist is the student's: staff browsing the store see no heart.
  if (user.role !== "STUDENT") {
    return null;
  }

  const on = ids.data?.includes(bookId) ?? false;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t("shopBuy.wishlist.remove") : t("shopBuy.wishlist.add")}
      disabled={ids.isPending || toggle.isPending}
      onClick={() =>
        toggle.mutate(
          { bookId, on: !on },
          { onError: () => toast({ title: t("shopBuy.wishlist.failed"), tone: "danger" }) },
        )
      }
      className={cn(classes, on ? "text-danger" : "", "disabled:cursor-not-allowed disabled:opacity-60")}
    >
      <Heart aria-hidden="true" className={cn("size-5", on ? "fill-current" : "")} />
    </button>
  );
}
