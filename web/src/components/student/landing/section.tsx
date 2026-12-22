import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** The heading's classes, shared by both alignments. */
const HEADING = "font-display text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-text md:text-[32px]";

/**
 * One homepage section. By default the heading block is left-aligned, as a brief reads: a large title, a line under it, and the
 * section's action ("See all", or a switch) at the end of the same row from md up. `align="center"` centres the title, the line,
 * a short accent rule and the action under it. The page alternates two flat tones so each section reads as its own block:
 * `plain` is the page colour and `surface` the card colour.
 */
export function Section({
  id,
  title,
  subtitle,
  action,
  tone = "plain",
  align = "start",
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  tone?: "plain" | "surface" | "gradient";
  align?: "start" | "center";
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("px-4 py-12 md:py-16", tone === "surface" ? "bg-card bg-[image:var(--section-wash)]" : tone === "gradient" ? "bg-bg bg-[image:var(--section-wash-courses)]" : "bg-bg bg-[image:var(--section-wash-alt)]")}>
      <div className="mx-auto max-w-6xl">
        {align === "center" ? (
          <div className="mb-6 flex flex-col items-center gap-4 text-center md:mb-8">
            <div className="max-w-2xl">
              <h2 id={id} className={HEADING}>
                {title}
              </h2>
              {subtitle ? <p className="mt-2 text-body text-muted">{subtitle}</p> : null}
              <span aria-hidden="true" className="mx-auto mt-3 block h-1 w-14 rounded-full bg-accent" />
            </div>
            {action ? <div className="flex flex-wrap items-center justify-center gap-3">{action}</div> : null}
          </div>
        ) : (
          <div className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between md:gap-8">
            <div className="max-w-2xl">
              <h2 id={id} className={HEADING}>
                {title}
              </h2>
              {subtitle ? <p className="mt-2 text-body text-muted">{subtitle}</p> : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/** The "See all" link a section puts beside its heading: underlined text in the accent colour, with a 44 px tap area. */
export const SEE_ALL_LINK =
  "inline-flex min-h-11 items-center text-label font-bold text-text-accent underline decoration-2 underline-offset-[6px] hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
