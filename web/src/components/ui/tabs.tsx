"use client";

import * as RadixTabs from "@radix-ui/react-tabs";
import { cn } from "@/components/ui/cn";
import { Badge } from "@/components/ui/badge";

export type TabItem = {
  value: string;
  label: string;
  badge?: number;
};

/**
 * Tabs with a count badge. Arrow keys move between tabs; the content is rendered by the caller. A row of tabs that does not fit
 * scrolls sideways by default; `wrap` lets the tabs take a second line instead, so none is cut off (Phase 4, S4.4).
 * `variant="pill"` shows the selected tab as a filled pill instead of an underline.
 */
export function Tabs({
  tabs,
  value,
  onChange,
  ariaLabel,
  wrap = false,
  variant = "underline",
}: {
  tabs: TabItem[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  wrap?: boolean;
  variant?: "underline" | "pill";
}) {
  const pill = variant === "pill";
  return (
    <RadixTabs.Root value={value} onValueChange={onChange}>
      <RadixTabs.List
        aria-label={ariaLabel}
        className={cn(
          "flex gap-1 [scrollbar-width:none]",
          pill ? "inline-flex max-w-full self-start rounded-full border border-border bg-card p-1" : "border-b border-border",
          wrap ? "flex-wrap" : "overflow-x-auto",
        )}
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center text-label fx-transition duration-150 !outline-none focus-visible:bg-bg disabled:opacity-60",
              pill
                ? "min-h-9 rounded-full px-4 text-meta font-medium text-muted hover:text-text focus-visible:rounded-full data-[state=active]:bg-action data-[state=active]:text-on-action fx:data-[state=active]:shadow-elev-1 fx:data-[state=active]:animate-fade-in fx:data-[state=inactive]:hover:bg-accent/10"
                : "-mb-px border-b-2 border-transparent px-3 text-muted hover:text-text focus-visible:rounded-t-control data-[state=active]:border-action data-[state=active]:text-text fx:relative fx:data-[state=active]:border-transparent fx:after:absolute fx:after:inset-x-3 fx:after:-bottom-0.5 fx:after:h-0.5 fx:after:rounded-full fx:after:bg-action fx:after:scale-x-0 fx:after:transition-[scale] fx:after:duration-200 fx:data-[state=active]:after:scale-x-100 fx:hover:after:scale-x-50 fx:hover:after:bg-border fx:data-[state=active]:after:bg-action",
            )}
          >
            {tab.label}
            {tab.badge ? <Badge count={tab.badge} /> : null}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
    </RadixTabs.Root>
  );
}
