"use client";

import Link from "next/link";
import { ListChecks, PenLine } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";

/**
 * `/exams` (stage U): the one Exams door of the dashboard. It holds the two exam types, MCQ and Written, as before; the routes
 * `/mcq` and `/written` are unchanged.
 */
export function ExamsDoorPage() {
  const { t } = useLocale();
  const doors = [
    { href: "/mcq", icon: ListChecks, title: t("home.doorMcqTitle"), sub: t("home.doorMcqSub"), tone: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" },
    { href: "/written", icon: PenLine, title: t("home.doorWrittenTitle"), sub: t("home.doorWrittenSub"), tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
  ];
  return (
    <>
      <PageHeader title={t("home.examsTitle")} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: t("home.examsTitle") }]} />
      <div className="grid grid-cols-2 gap-3">
        {doors.map(({ href, icon: Icon, title, sub, tone }) => (
          <Link
            key={href}
            href={href}
            className="group block rounded-card border border-border bg-card p-7 text-center transition hover:-translate-y-0.5 hover:border-accent hover:shadow-[var(--card-shadow)]"
          >
            <span aria-hidden="true" className={cn("mx-auto mb-3 flex size-16 items-center justify-center rounded-2xl transition-transform group-hover:scale-105", tone)}>
              <Icon className="size-8" strokeWidth={1.75} />
            </span>
            <span className="block text-title font-bold">{title}</span>
            <span className="block text-meta text-muted">{sub}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
