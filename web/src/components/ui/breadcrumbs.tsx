"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";

export type Crumb = { label: string; href?: string };

/** `onBand` turns the crumbs light, for a coloured header band. */
export function Breadcrumbs({ items, onBand = false }: { items: Crumb[]; onBand?: boolean }) {
  const { t } = useLocale();
  return (
    <nav aria-label={t("common.breadcrumbs.label")}>
      <ol className={`flex flex-wrap items-center gap-1 text-meta ${onBand ? "text-white/85" : "text-muted"}`}>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1">
              {item.href && !last ? (
                <Link href={item.href} prefetch className={`inline-flex min-h-11 items-center px-1 hover:underline sm:min-h-0 fx-transition fx:hover:underline underline-offset-4 ${onBand ? "hover:text-white" : "hover:text-text fx:hover:text-text-accent"}`}>
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? (onBand ? "font-semibold text-white" : "text-text") : undefined}>
                  {item.label}
                </span>
              )}
              {last ? null : <ChevronRight aria-hidden="true" className="size-4" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
