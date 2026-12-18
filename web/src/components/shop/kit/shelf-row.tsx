"use client";

import Link from "next/link";
import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { SectionHeading } from "@/components/ui/section-heading";
import { useLocale } from "@/i18n/locale-context";

/**
 * A titled row of cards that scrolls sideways, with "See all". Put one card per child; the row sizes them.
 */
export function ShelfRow({ title, seeAllHref, children, className }: { title: string; seeAllHref?: string | null; children: React.ReactNode[]; className?: string }) {
  const { t } = useLocale();
  const id = useId();
  if (children.length === 0) return null;
  return (
    <section aria-labelledby={id} className={cn("grid min-w-0 grid-cols-1", className)}>
      <SectionHeading
        id={id}
        action={
          seeAllHref ? (
            <Link href={seeAllHref} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-label font-semibold text-text-accent">
              {t("shopCommon.seeAll")}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null
        }
      >
        {title}
      </SectionHeading>
      <ul className="relative -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2">
        {children.map((child, index) => (
          <li key={index} className="w-40 shrink-0 snap-start sm:w-52">
            {child}
          </li>
        ))}
      </ul>
    </section>
  );
}
