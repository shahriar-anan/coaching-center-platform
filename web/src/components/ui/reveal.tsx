"use client";

import { useCallback, type CSSProperties, type ReactNode } from "react";

/**
 * Scroll reveal, for the student site only. An element fades up once it first scrolls into view. The rules for
 * `data-reveal` and `is-shown` are in globals.css. Nothing is hidden in the exam paper or under reduced motion.
 */

/**
 * Marks an element for scroll reveal. Attach the returned ref to the element. It is shown at once when the browser has
 * no IntersectionObserver or the visitor prefers reduced motion; otherwise it is shown the first time it is seen.
 */
export function useReveal<T extends HTMLElement>() {
  return useCallback((node: T | null) => {
    if (!node) {
      return undefined;
    }
    node.setAttribute("data-reveal", "");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (!("IntersectionObserver" in window) || reduced) {
      node.classList.add("is-shown");
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          node.classList.add("is-shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
}

/** A block that reveals on scroll. `index` staggers a list: each step after the first waits 60 ms more, up to 8 steps. */
export function Reveal({
  as: Tag = "div",
  index = 0,
  className,
  children,
}: {
  as?: "div" | "section" | "li" | "article";
  index?: number;
  className?: string;
  children?: ReactNode;
}) {
  const ref = useReveal<HTMLElement>();
  const style = { "--reveal-delay": `${Math.min(index, 8) * 60}ms` } as CSSProperties;
  return (
    <Tag ref={ref} className={className} style={style}>
      {children}
    </Tag>
  );
}
