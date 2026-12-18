"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";

/** The round previous and next buttons of a shelf. */
function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-full border border-border-control bg-card text-text shadow-elev-1 fx-transition duration-150 hover:border-accent hover:text-text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-35 disabled:shadow-none disabled:hover:border-border-control disabled:hover:text-text"
    >
      {children}
    </button>
  );
}

/**
 * A titled shelf of cards that moves sideways (PLAN L1, L2): its own panel with the heading, "See All" and, on a laptop, round
 * previous and next buttons. The row never shows a scrollbar; a soft fade marks the side where more cards are hidden. `tone="tint"`
 * gives the panel a faint blue wash, so a page of shelves reads in bands. Put one card per child; the row sizes them.
 */
export function ShelfRow({
  title,
  seeAllHref,
  children,
  tone = "plain",
  className,
}: {
  title: string;
  seeAllHref?: string | null;
  children: React.ReactNode[];
  tone?: "plain" | "tint";
  className?: string;
}) {
  const { t } = useLocale();
  const id = useId();
  const row = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const element = row.current;
    if (!element) return;
    const left = Math.abs(element.scrollLeft);
    setEdges({ start: left > 4, end: left + element.clientWidth < element.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, children.length]);

  if (children.length === 0) return null;

  const step = (direction: 1 | -1) => {
    const element = row.current;
    if (!element) return;
    const rtl = getComputedStyle(element).direction === "rtl" ? -1 : 1;
    element.scrollBy({ left: direction * rtl * element.clientWidth * 0.85, behavior: "smooth" });
  };
  const fade =
    edges.start && edges.end
      ? "[mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)]"
      : edges.end
        ? "[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)]"
        : edges.start
          ? "[mask-image:linear-gradient(to_right,transparent,black_2.5rem)]"
          : "";

  return (
    <section
      aria-labelledby={id}
      className={cn(
        "grid min-w-0 grid-cols-1 gap-3 rounded-[1.25rem] border p-3 sm:p-5",
        tone === "tint"
          ? "border-accent/15 bg-[color-mix(in_oklab,var(--accent)_7%,var(--card))]"
          : "border-border bg-card/70",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2
          id={id}
          className="inline-flex items-center rounded-control bg-action px-4 py-2 font-display text-label font-extrabold tracking-[-0.005em] text-on-action shadow-[inset_0_-2px_0_var(--accent)]"
        >
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {seeAllHref ? (
            <Link href={seeAllHref} className="inline-flex min-h-11 shrink-0 items-center gap-1 px-1 text-label font-semibold text-text-accent">
              {t("shopCommon.seeAll")}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
          {edges.start || edges.end ? (
            <span className="hidden items-center gap-1.5 md:flex">
              <StepButton label={t("shopCommon.shelfPrevious")} disabled={!edges.start} onClick={() => step(-1)}>
                <ChevronLeft aria-hidden="true" className="size-5 rtl:rotate-180" />
              </StepButton>
              <StepButton label={t("shopCommon.shelfNext")} disabled={!edges.end} onClick={() => step(1)}>
                <ChevronRight aria-hidden="true" className="size-5 rtl:rotate-180" />
              </StepButton>
            </span>
          ) : null}
        </div>
      </div>
      <ul
        ref={row}
        onScroll={measure}
        className={cn(
          "flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden",
          fade,
        )}
      >
        {children.map((child, index) => (
          <li key={index} className="relative w-44 shrink-0 snap-start sm:w-60">
            {child}
          </li>
        ))}
      </ul>
    </section>
  );
}
