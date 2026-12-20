"use client";

import { Banknote, Gift, MapPin, Store, Truck } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useLocale, type Locale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import type { DeliveryInfo } from "@/lib/api/shop/types";

/** The day-rate words in the reader's language, falling back to the other one. */
function pick(en: string | null | undefined, bn: string | null | undefined, bangla: boolean): string {
  return (bangla ? bn || en : en || bn) || "";
}

/** A whole amount without decimals. */
function money(value: number, locale: Locale): string {
  return Number.isInteger(value) ? `৳${formatNumber(value, locale)}` : (formatMoney(value, locale) ?? "");
}

type Block = { key: string; icon: typeof Truck; label: string; fact: string; details: string[] };

/**
 * The Library home's delivery panel: one block per way to get a book, each with its label, the one fact that matters (the fee, or that
 * you pay on arrival) and a line of detail. Two by two on a phone, so nothing hides off the side. Methods that are switched off are
 * left out; the free-delivery amount, when there is one, is a band on top.
 */
export function DeliveryPanel({ info }: { info: DeliveryInfo }) {
  const { t, locale } = useLocale();
  const bangla = locale === "bn";
  const fee = (value: number) => (value > 0 ? money(value, locale) : t("shopStore.delivery.free"));
  const blocks: Block[] = [
    { key: "inside", icon: MapPin, label: t("shopStore.delivery.insideShort"), fact: fee(info.insideFee), details: [pick(info.insideDaysEn, info.insideDaysBn, bangla)] },
    { key: "outside", icon: Truck, label: t("shopStore.delivery.outsideShort"), fact: fee(info.outsideFee), details: [pick(info.outsideDaysEn, info.outsideDaysBn, bangla)] },
  ];
  if (info.codEnabled) {
    blocks.push({
      key: "cod",
      icon: Banknote,
      label: t("shopStore.delivery.cod"),
      fact: t("shopStore.delivery.codFact"),
      details: info.codAdvance ? [t("shopStore.delivery.codAdvanceShort")] : [],
    });
  }
  if (info.pickupEnabled) {
    blocks.push({
      key: "pickup",
      icon: Store,
      label: t("shopStore.delivery.pickupShort"),
      fact: t("shopStore.delivery.free"),
      details: [pick(info.pickupAddressEn, info.pickupAddressBn, bangla), pick(info.pickupHoursEn, info.pickupHoursBn, bangla)],
    });
  }
  const odd = blocks.length % 2 === 1;

  return (
    <section aria-label={t("shopStore.delivery.title")} className="overflow-hidden rounded-[1.25rem] border border-border bg-border">
      {info.freeFrom != null && info.freeFrom > 0 ? (
        <p className="flex items-center justify-center gap-2 bg-ok-solid px-4 py-2 text-center text-label font-bold text-white">
          <Gift aria-hidden="true" className="size-4 shrink-0" />
          {t("shopStore.delivery.freeFrom", { amount: money(info.freeFrom, locale) })}
        </p>
      ) : null}
      <dl className={cn("grid grid-cols-2 gap-px", blocks.length === 4 ? "lg:grid-cols-4" : blocks.length === 3 ? "lg:grid-cols-3" : null)}>
        {blocks.map((block, position) => (
          <div
            key={block.key}
            className={cn(
              "flex min-w-0 flex-col gap-2 bg-card p-3.5 sm:flex-row sm:gap-3.5 sm:p-5",
              odd && position === blocks.length - 1 && "col-span-2 lg:col-span-1",
            )}
          >
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/12 text-text-accent sm:size-11">
              <block.icon className="size-[18px] sm:size-5" />
            </span>
            <div className="grid min-w-0 content-start gap-0.5">
              <dt className="text-meta font-semibold text-muted">{block.label}</dt>
              <dd className="font-display text-[19px] font-extrabold leading-tight text-text sm:text-[22px]">{block.fact}</dd>
              {block.details.filter(Boolean).map((detail) => (
                <dd key={detail} className="text-meta text-muted">
                  {detail}
                </dd>
              ))}
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The book page's compact delivery list: each method as an icon and a few words. It wraps, so nothing is cut off on a phone. */
export function DeliveryLine({ info }: { info: DeliveryInfo }) {
  const { t, locale } = useLocale();
  const bangla = locale === "bn";
  const items: { key: string; icon: typeof Truck; strong: string; rest?: string }[] = [
    { key: "inside", icon: MapPin, strong: `${t("shopStore.delivery.insideShort")} ${money(info.insideFee, locale)}`, rest: pick(info.insideDaysEn, info.insideDaysBn, bangla) },
    { key: "outside", icon: Truck, strong: `${t("shopStore.delivery.outsideShort")} ${money(info.outsideFee, locale)}`, rest: pick(info.outsideDaysEn, info.outsideDaysBn, bangla) },
  ];
  if (info.codEnabled) items.push({ key: "cod", icon: Banknote, strong: t("shopStore.delivery.cod"), rest: info.codAdvance ? t("shopStore.delivery.codAdvanceShort") : undefined });
  if (info.pickupEnabled) items.push({ key: "pickup", icon: Store, strong: t("shopStore.delivery.pickupShort"), rest: pick(info.pickupAddressEn, info.pickupAddressBn, bangla) });
  if (info.freeFrom != null && info.freeFrom > 0) items.push({ key: "free", icon: Gift, strong: t("shopStore.delivery.freeFrom", { amount: money(info.freeFrom, locale) }) });

  return (
    <section aria-label={t("shopStore.delivery.title")}>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 rounded-card border border-border bg-card px-4 py-2.5 text-meta text-muted">
        {items.map((item) => (
          <li key={item.key} className="flex min-w-0 items-start gap-2">
            <item.icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-accent" />
            <span className="min-w-0">
              <span className="font-bold text-text">{item.strong}</span>
              {item.rest ? ` · ${item.rest}` : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
