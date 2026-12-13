"use client";

import { usePathname } from "next/navigation";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useAlertIds, useToggleAlert } from "@/lib/api/shop/buy";
import { useUser } from "@/lib/auth/session-context";

/**
 * "Notify me when it is back", for a book that is out of stock. It replaces the buy buttons on the book page. A visitor is sent to
 * sign in first, and comes back to the page.
 */
export function NotifyMe({ bookId }: { bookId: string }) {
  const { t } = useLocale();
  const user = useUser();
  const pathname = usePathname();
  const alerts = useAlertIds();
  const toggle = useToggleAlert();
  const { toast } = useToast();

  if (!user) {
    return (
      <Button variant="secondary" size="lg" fullWidth href={`/login?next=${encodeURIComponent(pathname)}`} trailingIcon={<Bell className="size-4" />}>
        {t("shopBuy.notify.signIn")}
      </Button>
    );
  }

  const on = alerts.data?.includes(bookId) ?? false;
  const change = (next: boolean) =>
    toggle.mutate({ bookId, on: next }, { onError: () => toast({ title: t("shopBuy.notify.failed"), tone: "danger" }) });

  if (on) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-ok/40 bg-ok/5 px-4 py-3">
        <p className="flex items-center gap-2 text-label text-text">
          <Bell aria-hidden="true" className="size-4 text-ok-text" />
          {t("shopBuy.notify.waiting")}
        </p>
        <Button variant="ghost" size="sm" disabled={toggle.isPending} onClick={() => change(false)} trailingIcon={<BellOff className="size-4" />}>
          {t("shopBuy.notify.stop")}
        </Button>
      </div>
    );
  }

  return (
    <Button variant="secondary" size="lg" fullWidth loading={toggle.isPending} disabled={alerts.isPending} onClick={() => change(true)}>
      {t("shopBuy.notify.button")}
    </Button>
  );
}
