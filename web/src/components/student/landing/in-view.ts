import { useEffect, useState } from "react";

/**
 * True once `ref` has scrolled into view, and from then on. With no IntersectionObserver, or when the visitor prefers reduced
 * motion, it turns true straight after mounting, so whatever waits on it is never left hidden.
 */
export function useInView(ref: React.RefObject<HTMLElement | null>, threshold = 0.25) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (!node || reduced || !("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setInView(true);
      },
      { threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, threshold]);
  return inView;
}
