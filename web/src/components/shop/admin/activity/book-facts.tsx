"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useBookFacts } from "@/lib/api/shop/admin-activity";

/** One quiet line under the editor's header: who changed the book last, and how many copies were sold online and offline. */
export function BookFacts({ bookId }: { bookId: string }) {
  const { t, locale } = useLocale();
  const facts = useBookFacts(bookId);
  if (!facts.data) return null;
  const data = facts.data;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted">
      {data.lastChangedAt ? (
        <span>
          {t("shopActivity.lastChanged", {
            name: data.lastChangedByName ?? t("shopActivity.unknownStaff"),
            date: formatDateTime(data.lastChangedAt, locale),
          })}
        </span>
      ) : null}
      <span>
        {t("shopActivity.sold", {
          online: formatNumber(data.soldOnline, locale),
          offline: formatNumber(data.soldOffline, locale),
        })}
      </span>
    </div>
  );
}
