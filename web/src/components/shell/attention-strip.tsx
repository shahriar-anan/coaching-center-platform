"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import type { AttentionPart } from "@/lib/api/exam/staff-attention";

/** One part of a count: a link when it opens a filtered list, plain text when it only explains (the page is the one it is about). */
const LINK = "inline-flex min-h-11 items-center rounded-control bg-card px-3 text-label font-medium text-text fx-transition hover:bg-bg";
const TEXT = "inline-flex min-h-11 items-center px-1 text-label text-text";

/**
 * "Needs your attention" at the top of a numbered staff page: the parts of the active item's count, as links where they open a
 * filtered list. Renders nothing when there is nothing waiting.
 */
export function AttentionStrip({ parts }: { parts: AttentionPart[] }) {
  const { t } = useLocale();
  if (parts.length === 0) return null;
  return (
    <section aria-labelledby="attention-strip-heading" className="mb-5 grid gap-2 rounded-card bg-warn-fill/15 p-4">
      <h2 id="attention-strip-heading" className="text-label font-semibold text-text">
        {t("staffAttention.heading")}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {parts.map((part) => (
          <li key={part.label}>
            {part.href ? (
              <Link href={part.href} prefetch className={LINK}>
                {part.label}
              </Link>
            ) : (
              <span className={TEXT}>{part.label}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
