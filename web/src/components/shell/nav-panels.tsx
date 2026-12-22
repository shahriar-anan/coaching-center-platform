"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { menuItem, menuPanel } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryPath, doorType, type Door } from "@/components/student/catalog/catalog-helpers";
import { coursesCategoryHref } from "@/lib/api/lms/category-tree";
import { useCategoryTree } from "@/lib/api/exam/catalog";
import { useLmsCategories } from "@/lib/api/lms/hooks";
import { pickTitle } from "@/lib/format";

/**
 * A header link is a box (client round, 22 Dec): a thin border and a card fill, so every entry reads as its own button. On hover
 * the border takes the accent and the fill a soft tint; the current page keeps that look, so colour on its own is not the cue
 * (the text is also darker). Two strings, because the rest box and the shown box set the same properties and cannot share one list.
 */
/** A header link that is not the current page. */
export const navBar =
  "inline-flex min-h-10 items-center whitespace-nowrap rounded-control border border-border bg-card px-3 fx-transition hover:border-accent hover:bg-accent/10 hover:text-text";
/** The header link for the current page: the box stays tinted. */
export const navBarOn =
  "inline-flex min-h-10 items-center whitespace-nowrap rounded-control border border-accent bg-accent/10 px-3 text-text fx-transition";

/**
 * A header link that opens a panel of links. It opens on click (Enter and Space work too, as Radix buttons) and closes on
 * Escape or a click outside. `onOpenChange` keeps the header shown while the panel is open, as the menus do.
 */
function HeaderPanel({
  label,
  active,
  width,
  onOpenChange,
  children,
}: {
  label: string;
  active: boolean;
  /** The panel's width class, such as "w-[min(20rem,calc(100vw-2rem))]". */
  width: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  function change(next: boolean) {
    setOpen(next);
    onOpenChange(next);
  }
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger
        className={cn(
          "group inline-flex items-center gap-1 whitespace-nowrap hover:text-text data-[state=open]:text-text",
          active ? navBarOn : navBar,
        )}
      >
        {label}
        <ChevronDown aria-hidden="true" className="size-4 fx-transition fx:group-data-[state=open]:rotate-180" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="center" sideOffset={12} className={cn(menuPanel, width)}>
          {/* The menu panel's own 4 px padding plus this 16 px gives the panel its 20 px inner gap. */}
          <div className="p-4">{children}</div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The "See all" link at the foot of a panel, with an arrow that slides on hover. */
function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} prefetch={false} className={cn(menuItem, "group mt-1 justify-between text-text-accent", fx.rowBar)}>
      <span>{label}</span>
      <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0", fx.arrowSlide)} />
    </Link>
  );
}

/** One exam type's column in the Exams panel: its top-level categories, then "See all". Mounted only while the panel is open. */
function ExamColumn({ door, heading }: { door: Door; heading: string }) {
  const { t, locale } = useLocale();
  const tree = useCategoryTree(doorType(door));
  const categories = (tree.data ?? []).slice(0, 8);
  return (
    <section aria-label={heading} className="grid content-start gap-1">
      <p className="px-3 pb-1 text-pill font-semibold text-muted">{heading}</p>
      {tree.isPending ? <Skeleton variant="text" count={3} /> : null}
      {categories.length > 0 ? (
        <ul className="grid gap-1">
          {categories.map((category) => (
            <li key={category.id}>
              <Link href={categoryPath(door, category.id)} prefetch={false} className={cn(menuItem, fx.rowBar)}>
                {pickTitle(category, locale)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <SeeAll href={`/${door}`} label={t("landing.seeAll")} />
    </section>
  );
}

/** The Exams entry in the desktop header: a panel with the MCQ and Written categories, one column each. */
export function ExamsPanel({
  label,
  active,
  onOpenChange,
}: {
  label: string;
  active: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  return (
    <HeaderPanel label={label} active={active} width="w-[min(56rem,calc(100vw-2rem))]" onOpenChange={onOpenChange}>
      <div className="grid grid-cols-2 gap-6">
        <ExamColumn door="mcq" heading={t("landing.navMcq")} />
        <ExamColumn door="written" heading={t("landing.navWritten")} />
      </div>
    </HeaderPanel>
  );
}

/** The top-level course categories, then "See all". Mounted only while the panel is open. */
function CourseLinks() {
  const { t, locale } = useLocale();
  const categories = useLmsCategories();
  const top = (categories.data ?? []).filter((category) => category.parentId === null).slice(0, 8);
  return (
    <>
      {categories.isPending ? <Skeleton variant="text" count={3} /> : null}
      {top.length > 0 ? (
        <ul className="grid gap-1">
          {top.map((category) => (
            <li key={category.id}>
              <Link href={coursesCategoryHref(category.id)} prefetch={false} className={cn(menuItem, fx.rowBar)}>
                {pickTitle(category, locale)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <SeeAll href="/courses" label={t("landing.seeAll")} />
    </>
  );
}

/** The Courses entry in the desktop header: a panel with the top-level course categories. Shown only while courses are on. */
export function CoursesPanel({
  label,
  active,
  onOpenChange,
}: {
  label: string;
  active: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <HeaderPanel label={label} active={active} width="w-[min(20rem,calc(100vw-2rem))]" onOpenChange={onOpenChange}>
      <CourseLinks />
    </HeaderPanel>
  );
}

/**
 * The More entry in the desktop header: a small panel with the pages that do not need a place of their own in the bar (Notices,
 * Blog and Case Study). Each link closes the panel as it is followed.
 */
export function ExtraPanel({
  label,
  links,
  active,
  onOpenChange,
}: {
  label: string;
  /** `className` on a link lets the bar move a link into this panel at some widths only (WideNav, Materials). */
  links: { label: string; href: string; className?: string }[];
  active: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <HeaderPanel label={label} active={active} width="w-[min(14rem,calc(100vw-2rem))]" onOpenChange={onOpenChange}>
      <ul className="grid gap-1">
        {links.map((link) => (
          <li key={link.href} className={link.className}>
            <Popover.Close asChild>
              <Link href={link.href} prefetch={false} className={cn(menuItem, fx.rowBar)}>
                {link.label}
              </Link>
            </Popover.Close>
          </li>
        ))}
      </ul>
    </HeaderPanel>
  );
}
