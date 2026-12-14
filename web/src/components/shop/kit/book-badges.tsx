"use client";

import { Pill, type PillTone } from "@/components/ui/pill";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import type { Badge } from "@/lib/api/shop/types";

const tones: Record<Badge, PillTone> = { NEW: "accent", BEST: "warn", SALE: "ok", OWN: "accent", LOW: "warn" };

/** The small chips on a cover or beside a title. The card shows at most `limit` of them. */
export function BookBadges({ badges, limit = 2, className }: { badges: Badge[]; limit?: number; className?: string }) {
  const { t } = useLocale();
  if (badges.length === 0) return null;
  return (
    <span className={cn("flex flex-wrap gap-1", className)}>
      {badges.slice(0, limit).map((badge) => (
        <span key={badge} className="rounded-full bg-card">
          <Pill tone={tones[badge]}>{t(`shopCommon.badge.${badge}`)}</Pill>
        </span>
      ))}
    </span>
  );
}
