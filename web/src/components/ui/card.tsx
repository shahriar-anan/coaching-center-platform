import Link from "next/link";
import type { ElementType, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

type CardProps = {
  href?: string;
  as?: ElementType;
  /** "sm" is the compact list row (px-4 py-3); "md" is the default; "lg" is the roomy panel. */
  padding?: "sm" | "md" | "lg";
  /** For a card that is not a link but holds its own link or button: it lifts and gets an accent border on hover. */
  interactive?: boolean;
  className?: string;
  /** Sets the root element's id, so a link can jump to this card. */
  id?: string;
  children: ReactNode;
};

// The shadow is a token: the admin light theme sets it, the student site has none.
const surface = "block rounded-card border border-border bg-card text-text shadow-[var(--card-shadow)]";

/** A white card with a 16 px radius. With `href` it becomes a link card with a chevron. */
export function Card({ href, as: Tag = "div", padding = "md", interactive = false, className, id, children }: CardProps) {
  const pad = padding === "lg" ? "p-6" : padding === "sm" ? "px-4 py-3" : "p-4";
  if (href) {
    return (
      <Link
        href={href}
        id={id}
        prefetch
        className={cn(
          surface,
          pad,
          "group flex items-center justify-between gap-3 fx-transition hover:border-accent",
          fx.liftCard,
          fx.press,
          className,
        )}
      >
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronRight aria-hidden="true" className={cn("size-5 shrink-0 text-muted", fx.arrowSlide)} />
      </Link>
    );
  }
  return (
    <Tag
      id={id}
      className={cn(surface, pad, interactive && cn("fx-transition group", fx.liftCard, fx.borderAccent), className)}
    >
      {children}
    </Tag>
  );
}
