"use client";

import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

export type SegmentOption = { value: string; label: string };

/** The group's own classes, so a hand-made switch can use the same look as SegmentedControl. */
export const segmentGroupClasses =
  "inline-flex max-w-full flex-wrap gap-1 rounded-full border border-border bg-card p-1 text-meta";

/** One choice's classes: a filled pill when it is pressed, and a soft tint on hover when it is not. */
export function segmentClasses(active: boolean): string {
  return cn(
    "min-h-11 rounded-full px-4 font-medium fx-transition duration-150",
    fx.press,
    active ? "bg-action text-on-action fx:shadow-elev-1 fx:animate-fade-in" : cn("text-muted hover:text-text", fx.tint),
  );
}

/**
 * A row of mutually exclusive choices as one segmented control, the pattern of the student "All · MCQ · Written" filter.
 * The pressed choice is announced with aria-pressed. Each choice is 44 px tall, so it is a full touch target.
 */
export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: SegmentOption[];
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={segmentGroupClasses}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value || "all"}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={segmentClasses(active)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
