import type { ReactNode } from "react";
import { cn } from "./cn";
import { SectionHeading } from "./section-heading";

/**
 * One dashboard section. On a phone it is the title label with the content under it (the content is usually one grouped card of
 * rows). From md up the whole section sits in a panel of its own, so the page reads as separate blocks.
 */
export function SectionPanel({ id, title, action, children, className }: { id: string; title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section
      aria-labelledby={id}
      className={cn("mt-7 md:mt-5 md:rounded-[20px] md:border md:border-border md:bg-card md:p-5", className)}
    >
      <SectionHeading id={id} action={action}>
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

/** The line shown when a section has nothing in it: a card of its own on a phone, plain text inside the panel from md up. */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-card border border-border bg-card p-4 text-muted md:border-0 md:bg-transparent md:p-0">{children}</p>;
}
