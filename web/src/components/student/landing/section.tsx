import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * One homepage section. The heading block is left-aligned, as a brief reads: a large title, a line under it, and the section's
 * action ("See all", or a switch) at the end of the same row from md up. The page alternates two flat tones so each section
 * reads as its own block: `plain` is the page colour and `surface` the card colour.
 */
export function Section({
  id,
  title,
  subtitle,
  action,
  tone = "plain",
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  tone?: "plain" | "surface";
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("px-4 py-12 md:py-16", tone === "surface" ? "bg-card bg-[image:var(--section-wash)]" : "bg-bg bg-[image:var(--section-wash-alt)]")}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between md:gap-8">
          <div className="max-w-2xl">
            <h2 id={id} className="font-display text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-text md:text-[32px]">
              {title}
            </h2>
            {subtitle ? <p className="mt-2 text-body text-muted">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
        {children}
      </div>
    </section>
  );
}

/** The "See all" link a section puts beside its heading: underlined text in the accent colour, with a 44 px tap area. */
export const SEE_ALL_LINK =
  "inline-flex min-h-11 items-center text-label font-bold text-text-accent underline decoration-2 underline-offset-[6px] hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
