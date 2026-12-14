"use client";

import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useState, type ReactElement, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { menuPanel } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber } from "@/lib/format";

/** How many notifications the preview under a bell shows. */
export const PREVIEW_SIZE = 6;

/**
 * A header bell that opens a short list of the latest notifications, with a link to the full page. `children` renders the list
 * and is mounted only while the preview is open, so nothing extra is fetched until someone looks.
 */
export function BellPopover({
  label,
  title,
  count,
  href,
  seeAll,
  children,
}: {
  label: string;
  title: string;
  count: number;
  href: string;
  seeAll: string;
  children: (close: () => void) => ReactNode;
}): ReactElement {
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={label}
        className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-text hover:bg-bg"
      >
        <Bell aria-hidden="true" className="size-5" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -end-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-warn px-1.5 text-meta font-bold text-on-warn tabular-nums"
          >
            {formatNumber(count, locale)}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} aria-label={title} className={`${menuPanel} w-[min(22rem,calc(100vw-2rem))]`}>
          <p className="px-3 py-2 text-label font-semibold">{title}</p>
          <div className="max-h-[min(24rem,60vh)] overflow-y-auto">{children(close)}</div>
          <Link
            href={href}
            onClick={close}
            className="mt-1 flex min-h-11 items-center justify-center rounded-control border-t border-border text-label font-semibold text-accent hover:bg-accent/10"
          >
            {seeAll}
          </Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The preview's list: a placeholder while loading, the empty text, or the rows. */
export function PreviewList({ loading, empty, rows }: { loading: boolean; empty: string; rows: PreviewRow[] }): ReactElement {
  if (loading) {
    return (
      <div className="px-3 py-2">
        <Skeleton variant="rows" count={3} />
      </div>
    );
  }
  if (rows.length === 0) {
    return <p className="px-3 py-4 text-label text-muted">{empty}</p>;
  }
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.id}>
          <PreviewItem row={row} />
        </li>
      ))}
    </ul>
  );
}

/** One row of the preview: the text, the time, an unread dot, and where it opens. */
export type PreviewRow = {
  id: string;
  text: string;
  detail?: string;
  at: string;
  unread: boolean;
  unreadLabel: string;
  href: string;
  onOpen: () => void;
};

function PreviewItem({ row }: { row: PreviewRow }): ReactElement {
  const { locale } = useLocale();
  return (
    <Link href={row.href} onClick={row.onOpen} className="flex items-start gap-2.5 rounded-control px-3 py-2.5 hover:bg-text/[0.06]">
      <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${row.unread ? "bg-accent" : "bg-transparent"}`} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className={`line-clamp-2 text-label ${row.unread ? "font-semibold" : ""}`}>
          {row.unread ? <span className="sr-only">{row.unreadLabel}: </span> : null}
          {row.text}
        </span>
        {row.detail ? <span className="truncate text-meta text-muted">{row.detail}</span> : null}
        <time dateTime={row.at} className="text-meta text-muted">
          {formatDateTime(row.at, locale)}
        </time>
      </span>
    </Link>
  );
}
