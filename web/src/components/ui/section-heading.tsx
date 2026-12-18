import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * The title of a dashboard section: a filled, rounded label in the action colour with a gold base line (the look of a button, but it is a plain heading: no hover, no
 * pointer cursor, no press effect), and an
 * optional link on the far side ("See all"). One look for every segment so the page reads as one system.
 */
export function SectionHeading({ id, children, action, className }: { id: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1", className)}>
      <h2
        id={id}
        className="inline-flex items-center rounded-control bg-action px-4 py-2 font-display text-label font-extrabold tracking-[-0.005em] text-on-action shadow-[inset_0_-2px_0_var(--accent)]"
      >
        {children}
      </h2>
      {action}
    </div>
  );
}
