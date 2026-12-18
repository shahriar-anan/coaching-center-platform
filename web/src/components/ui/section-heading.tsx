import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * The title of a dashboard section: a gold bar, the display face at a size that clearly outranks the cards under it, and an
 * optional link on the far side ("See all"). One look for every segment so the page reads as one system.
 */
export function SectionHeading({ id, children, action, className }: { id: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 id={id} className="flex items-center gap-2.5 font-display text-section font-extrabold tracking-[-0.01em] text-text">
        <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-accent" />
        {children}
      </h2>
      {action}
    </div>
  );
}
