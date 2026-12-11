"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Button } from "@/components/ui/button";
import type { PublicBatch } from "@/lib/api/exam/public-admission";
import { useSession } from "@/lib/auth/session-context";
import { BatchCover, batchDatesLine, batchFeeLine, batchName } from "./batch-parts";

/**
 * One batch on the Admission page (plan 3.2): the photo or a plain header, the title, the dates and the monthly fee. The card opens the
 * batch page; Apply is its own button beside it, so the two links are never nested. A closed batch shows "Admissions closed" instead.
 */
export function BatchCard({ batch }: { batch: PublicBatch }) {
  const { t, locale } = useLocale();
  const name = batchName(batch, locale);
  const { session } = useSession();
  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card fx-transition duration-200 ease-out hover:-translate-y-0.5 hover:border-accent",
        fx.liftCard,
        fx.borderAccent,
        fx.press,
      )}
    >
      <Link href={`/admission/batches/${batch.id}`} className="flex min-w-0 flex-1 flex-col">
        <BatchCover
          photoUrl={batch.photoUrl}
          title={name}
          className="rounded-none"
          alt={t("publicAdmission.card.coverAlt", { title: name })}
          plainLabel={t("publicAdmission.card.plainLabel")}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
          <p className="line-clamp-2 text-card-title font-bold leading-snug text-text group-hover:text-text-accent fx-transition fx:group-hover:text-text-accent">{name}</p>
          <p className="text-meta tabular-nums text-muted">{batchDatesLine(batch, locale, t)}</p>
          <p className="mt-auto pt-1 text-card-title font-semibold tabular-nums text-text">{batchFeeLine(batch, locale, t)}</p>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-meta font-semibold text-text-accent">
          <span>{t("catalog.card.details")}</span>
          <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0", fx.arrowSlide)} />
        </div>
      </Link>
      <div className="flex min-h-14 items-center justify-end gap-3 border-t border-border px-4 py-3">
        {batch.admissionsOpen ? (
          <>
            {session.status === "anonymous" ? <span className="text-meta text-muted">{t("publicAdmission.apply.needAccount")}</span> : null}
            <Button href={`/admission/apply/${batch.id}`} size="sm">
              {t("publicAdmission.card.apply")}
            </Button>
          </>
        ) : (
          <span className="text-meta font-semibold text-muted">{t("publicAdmission.card.closed")}</span>
        )}
      </div>
    </article>
  );
}
