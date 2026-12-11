import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

/**
 * The label above a block on a student page: small, bold and quiet, with an optional "See all" link on the right.
 * It replaces the 17 px `text-card-title` headings, which read as page titles on a dashboard.
 */
export function SectionLabel({
  id,
  title,
  href,
  action,
}: {
  id?: string;
  title: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 id={id} className="text-label font-bold text-text">
        <span aria-hidden="true" className="fx:inline-block fx:h-4 fx:w-1 fx:rounded-full fx:bg-accent fx:me-2 hidden" />
        {title}
      </h2>
      {href && action ? (
        <Link
          href={href}
          className="group inline-flex min-h-9 items-center gap-1 text-meta font-semibold text-text-accent hover:underline"
        >
          {action}
          <ArrowRight aria-hidden="true" className={cn("size-4", fx.arrowSlide)} />
        </Link>
      ) : null}
    </div>
  );
}
