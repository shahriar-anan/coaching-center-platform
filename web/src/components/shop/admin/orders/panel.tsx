"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** One panel of a staff page: a title, an optional action on the right, then the content. */
export function Panel({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("grid content-start gap-3 rounded-card border border-border bg-card p-4 shadow-[var(--card-shadow)]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-card-title font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
