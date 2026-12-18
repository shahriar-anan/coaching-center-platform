"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import type { ExamView } from "@/lib/api/exam/catalog";
import { parseExamView, withExamView } from "./exam-view";

/** The message key of a tab's empty title. All has no tab text of its own, so it falls back to the category list's title. */
export function examViewEmptyKey(view: ExamView): string {
  if (view === "FREE") return "catalog.examView.emptyFree";
  if (view === "LIVE") return "catalog.examView.emptyLive";
  if (view === "ARCHIVED") return "catalog.examView.emptyArchived";
  return "catalog.categoryExams.empty";
}

/** The tab and a setter that writes it to the URL, keeping the other query values (REQ-007, like the type filter). */
export function useExamViewParam(): [ExamView, (next: ExamView) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const value = parseExamView(searchParams.get("view"));
  const change = (next: ExamView) => {
    const query = withExamView(new URLSearchParams(searchParams.toString()), next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return [value, change];
}

/**
 * "All · Free · Live · Archived" as one segmented control, the look of the type filter. Pressed state is announced with
 * aria-pressed. It is a pill row on every screen width.
 */
export function ExamViewTabs({
  value,
  onChange,
}: {
  value: ExamView;
  onChange: (next: ExamView) => void;
}) {
  const { t } = useLocale();
  const options: { value: ExamView; label: string }[] = [
    { value: "ALL", label: t("catalog.examView.all") },
    { value: "FREE", label: t("catalog.examView.free") },
    { value: "LIVE", label: t("catalog.examView.live") },
    { value: "ARCHIVED", label: t("catalog.examView.archived") },
  ];
  return (
    <div
      role="group"
      aria-label={t("catalog.examView.label")}
      // A phone: four equal segments across the full width. From sm up: a compact pill row at the left.
      className="grid w-full grid-cols-4 items-center gap-0.5 rounded-full border border-border bg-card p-1 text-meta sm:inline-flex sm:w-auto sm:gap-1 sm:self-start"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-11 min-w-0 items-center justify-center rounded-full px-1 font-medium fx-transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4",
              fx.press,
              active ? "bg-action text-on-action fx:shadow-elev-1 fx:animate-fade-in" : cn("text-muted hover:text-text", fx.tint),
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
