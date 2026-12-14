"use client";

import { Check, CircleAlert, Circle } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

export type SectionNavItem = {
  id: string;
  /** The element the link jumps to, when it is not the section itself. */
  target?: string;
  label: string;
  state: "done" | "todo" | "error";
};

const ICON = {
  done: Check,
  todo: Circle,
  error: CircleAlert,
} as const;

const TONE = {
  done: "text-ok",
  todo: "text-muted",
  error: "text-danger",
} as const;

/**
 * Jump links to the sections of a long form. Sticky beside the form on desktop;
 * on phones it is a horizontal scroller above the form, so it scrolls away with the page.
 */
export function SectionNav({ sections }: { sections: SectionNavItem[] }) {
  const { t } = useLocale();
  return (
    <nav aria-label={t("common.sectionNav.label")} className="md:sticky md:top-20 md:self-start">
      <ol className="flex gap-2 overflow-x-auto pb-1 md:grid md:gap-1 md:overflow-visible">
        {sections.map((section) => {
          const Icon = ICON[section.state];
          return (
            <li key={section.id} data-state={section.state} className="shrink-0 md:shrink">
              <a
                href={`#${section.target ?? section.id}`}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-control border border-border px-3 text-label text-text outline-none hover:bg-bg focus-visible:outline-accent md:min-h-10 md:border-0",
                  fx.transition,
                  fx.tint,
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4 shrink-0", TONE[section.state])} />
                <span className="min-w-0 truncate">{section.label}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
