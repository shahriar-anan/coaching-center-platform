import type { ReactNode } from "react";
import { cn } from "./cn";
import { SectionHeading } from "./section-heading";

/** One dashboard section: the title label with the section's content under it. */
export function SectionPanel({ id, title, action, children, className }: { id: string; title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("mt-8", className)}>
      <SectionHeading id={id} action={action}>
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

/** The line shown when a section has nothing in it: a quiet dashed card that says what is missing. */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-card border border-dashed border-border-control/50 bg-card/60 p-4 text-muted">{children}</p>;
}
