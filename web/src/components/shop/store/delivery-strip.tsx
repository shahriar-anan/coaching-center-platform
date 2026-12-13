"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatMoney } from "@/lib/format";
import type { DeliveryInfo } from "@/lib/api/shop/types";

type Cell = { key: string; title: string; detail?: string | null };

/** The day-rate words in the reader's language, falling back to the other one. */
function pick(en: string | null | undefined, bn: string | null | undefined, bangla: boolean): string {
  return (bangla ? bn || en : en || bn) || "";
}

/**
 * How a parcel reaches a reader: the two flat fees and their days, cash on delivery, and pickup at the centre. Methods that are switched
 * off are left out. The free-delivery amount, when there is one, sits under the cells.
 */
export function DeliveryStrip({ info, compact = false }: { info: DeliveryInfo; compact?: boolean }) {
  const { t, locale } = useLocale();
  const bangla = locale === "bn";
  const cells: Cell[] = [
    {
      key: "inside",
      title: t("shopStore.delivery.inside"),
      detail: `${t("shopStore.delivery.fee", { amount: formatMoney(info.insideFee, locale) ?? "" })} · ${pick(info.insideDaysEn, info.insideDaysBn, bangla)}`,
    },
    {
      key: "outside",
      title: t("shopStore.delivery.outside"),
      detail: `${t("shopStore.delivery.fee", { amount: formatMoney(info.outsideFee, locale) ?? "" })} · ${pick(info.outsideDaysEn, info.outsideDaysBn, bangla)}`,
    },
  ];
  if (info.codEnabled) {
    cells.push({ key: "cod", title: t("shopStore.delivery.cod"), detail: info.codAdvance ? t("shopStore.delivery.codAdvance") : null });
  }
  if (info.pickupEnabled) {
    cells.push({
      key: "pickup",
      title: t("shopStore.delivery.pickup"),
      detail: t("shopStore.delivery.pickupAt", {
        address: pick(info.pickupAddressEn, info.pickupAddressBn, bangla),
        hours: pick(info.pickupHoursEn, info.pickupHoursBn, bangla),
      }),
    });
  }
  const free = info.freeFrom != null && info.freeFrom > 0 ? t("shopStore.delivery.freeFrom", { amount: formatMoney(info.freeFrom, locale) ?? "" }) : null;

  return (
    <section aria-label={t("shopStore.delivery.title")} className="grid gap-2">
      <dl className={compact ? "grid gap-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
        {cells.map((cell) => (
          <div key={cell.key} className="grid content-start gap-1 rounded-card border border-border bg-card p-4">
            <dt className="text-label font-bold text-text">{cell.title}</dt>
            {cell.detail ? <dd className="text-meta text-muted">{cell.detail}</dd> : null}
          </div>
        ))}
      </dl>
      {free ? <p className="text-meta font-semibold text-ok-text">{free}</p> : null}
    </section>
  );
}
