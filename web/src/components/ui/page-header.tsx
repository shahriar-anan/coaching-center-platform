import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { cn } from "@/components/ui/cn";

/** A page's title row: breadcrumbs, the title, and optional actions. `band` puts it on a tinted strip. */
export function PageHeader({
  title,
  breadcrumbs,
  actions,
  band = false,
}: {
  title: string;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  /** Puts the header on a tinted band that reaches 1 rem into the page's side padding. */
  band?: boolean;
}) {
  return (
    <header
      className={cn(
        "grid gap-2 pb-5",
        band &&
          "relative isolate -mx-4 mb-5 px-4 pt-5 pb-5 sm:rounded-card fx:bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent)_12%,var(--card)),var(--card))] border border-border",
      )}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title tracking-tight text-text">{title}</h1>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
