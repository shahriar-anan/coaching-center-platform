"use client";

import Link from "next/link";
import { CheckCircle2, ChevronDown, ClipboardCheck, FileText, Lock, Play, PlayCircle, Radio } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatDuration, formatNumber, pickTitle } from "@/lib/format";
import type { LmsItemView, LmsSectionView } from "@/lib/api/lms/types";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { coursePath, learnPath } from "@/components/lms/shared/lms-common";

const KIND_ICON = { CLASS: PlayCircle, EXAM: ClipboardCheck, MATERIAL: FileText } as const;

/** The line under an item's title: its length, its exam window, or its file. */
function ItemMeta({ item }: { item: LmsItemView }) {
  const { t, locale } = useLocale();
  const parts: string[] = [t(`courses.kinds.${item.kind}`)];
  if (item.kind === "CLASS" && item.durationMinutes) parts.push(formatDuration(item.durationMinutes, locale));
  if (item.kind === "EXAM" && item.exam) {
    if (item.exam.type) parts.push(item.exam.type === "MCQ" ? "MCQ" : t("courses.item.written"));
    if (item.exam.liveAt) parts.push(formatDateTime(item.exam.liveAt, locale));
    else if (item.exam.scope === "PACKAGE") parts.push(t("courses.item.package", { count: formatNumber(item.exam.examCount ?? 0, locale) }));
    else parts.push(t("courses.item.practice"));
  }
  return <span className="text-meta text-muted">{parts.join(" · ")}</span>;
}

/** What the student can do with the item, on the right of its row. */
function ItemStateText({ item }: { item: LmsItemView }) {
  const { t, locale } = useLocale();
  switch (item.state) {
    case "OPEN":
      return item.done ? (
        <span className="inline-flex items-center gap-1 text-meta font-semibold text-ok-text">
          <CheckCircle2 aria-hidden="true" className="size-4" />
          {t("courses.item.done")}
        </span>
      ) : item.free ? (
        <span className="text-meta font-semibold text-accent">{t("courses.item.free")}</span>
      ) : null;
    case "SOON":
      return item.availableFrom ? (
        <span className="text-end text-meta text-muted">{t("courses.item.opens", { when: formatDateTime(item.availableFrom, locale) })}</span>
      ) : null;
    case "SIGN_IN":
      return <span className="text-meta font-semibold text-accent">{t("courses.item.freeSignIn")}</span>;
    case "OVERDUE":
      return (
        <span className="inline-flex items-center gap-1 text-meta font-semibold text-danger">
          <Lock aria-hidden="true" className="size-3.5" />
          {t("courses.item.payToUnlock")}
        </span>
      );
    case "ENDED":
      return <span className="text-meta text-muted">{t("courses.item.ended")}</span>;
    default:
      return <Lock aria-label={t("courses.item.locked")} className="size-4 text-muted" />;
  }
}

function ItemRow({ courseId, item, current, compact }: { courseId: string; item: LmsItemView; current: boolean; compact: boolean }) {
  const { locale } = useLocale();
  const Icon = item.live ? Radio : KIND_ICON[item.kind];
  const open = item.state === "OPEN";
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-control",
          open ? "bg-accent/15 text-accent" : "bg-bg text-muted",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className={cn("line-clamp-2 text-body font-semibold", !open && "text-muted")}>
          {current ? <Play aria-hidden="true" className="me-1.5 inline-block size-4 align-[-2px] text-text-accent" /> : null}
          {pickTitle(item, locale)}
        </span>
        {compact ? null : <ItemMeta item={item} />}
        {open && item.kind === "CLASS" && item.watchedPercent > 0 && !item.done ? (
          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${item.watchedPercent}%` }} />
          </span>
        ) : null}
      </span>
      <span className="shrink-0">
        <ItemStateText item={item} />
      </span>
    </>
  );
  const rowClass = cn(
    "flex min-h-14 items-center gap-3 px-3 py-2.5",
    current && "bg-accent/10",
    // The current lesson keeps its bar on; the other rows show it on hover.
    current ? fx.rowBarOn : undefined,
  );
  // A locked paid item leads to buying the course; a later item is not a link (the learn page explains it when opened from a link).
  const href = item.state === "BUY" ? `${coursePath(courseId)}/checkout` : open || item.state === "OVERDUE" || item.state === "SIGN_IN" ? learnPath(courseId, item.id) : null;
  return href ? (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(rowClass, "group fx-transition hover:bg-bg", fx.tint, !current && fx.rowBar)}
    >
      {body}
    </Link>
  ) : (
    <div className={rowClass}>{body}</div>
  );
}

/** The course's sections and items. Each section folds; the one holding `currentId` (or the first) starts open. */
export function CourseContents({
  courseId,
  sections,
  currentId,
  compact = false,
}: {
  courseId: string;
  sections: LmsSectionView[];
  currentId?: string;
  compact?: boolean;
}) {
  const { t, locale } = useLocale();
  return (
    <div className="grid gap-3">
      {sections.map((section, index) => {
        const done = section.items.filter((i) => i.done).length;
        const holdsCurrent = currentId ? section.items.some((i) => i.id === currentId) : index === 0;
        return (
          <details key={section.id} open={holdsCurrent || (!currentId && index < 2)} className="group overflow-hidden rounded-card border border-border bg-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="grid min-w-0 gap-0.5">
                <span className="font-bold">{pickTitle(section, locale)}</span>
                <span className="text-meta text-muted">
                  {t("courses.contents.sectionCount", { count: formatNumber(section.items.length, locale), done: formatNumber(done, locale) })}
                </span>
              </span>
              <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
            </summary>
            <div className="divide-y divide-border border-t border-border">
              {section.items.map((item) => (
                <ItemRow key={item.id} courseId={courseId} item={item} current={item.id === currentId} compact={compact} />
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
