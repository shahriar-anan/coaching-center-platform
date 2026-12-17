"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BookOpen, FileText, ListChecks, Menu, Newspaper, Package, PenLine, School, ShoppingBag, type LucideIcon } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { LocalePill, ThemePill } from "@/components/shell/pills";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { coursesEnabled, offlineAdmissionEnabled, shopEnabled } from "@/lib/config";

type NavLink = { label: string; href: string };

/**
 * One entry of the main menu. Exam is not a link: it opens the two exam types, so no entry goes straight to one type. More is
 * not a link either: it opens the smaller pages (Notices, Blog and Case Study).
 */
export type SiteNavItem = NavLink | { label: string; types: NavLink[] } | { label: string; extra: NavLink[] };

/**
 * The main menu for the desktop bar: Exams, Courses, Packages, Admission form, Materials, and More with Notices and Blog under it
 * (the client's list of 12 Dec). The Admission form opens the offline batch cards, so it shows only
 * while the offline admission switch is on. The Publications, Media and Resources pages are still there but off the menus (D2);
 * Materials and Blog open a coming-soon page.
 */
export function useSiteNav(): SiteNavItem[] {
  const { t } = useLocale();
  return [
    {
      label: t("landing.navExam"),
      types: [
        { label: t("landing.navMcq"), href: "/mcq" },
        { label: t("landing.navWritten"), href: "/written" },
      ],
    },
    // Stage U: the courses, while the courses switch is on.
    ...(coursesEnabled ? [{ label: t("courses.nav.menu"), href: "/courses" }] : []),
    { label: t("landing.navPackages"), href: "/packages" },
    ...(offlineAdmissionEnabled ? [{ label: t("landing.navAdmission"), href: "/admission" }] : []),
    // With the bookstore on, books and free materials share one "Library" entry, which keeps the desktop bar at six.
    ...(shopEnabled
      ? [
          {
            label: t("landing.navLibrary"),
            extra: [
              { label: t("landing.navBookstore"), href: "/books" },
              { label: t("landing.navFreeMaterials"), href: "/materials" },
            ],
          },
        ]
      : [{ label: t("landing.navMaterials"), href: "/materials" }]),
    {
      label: t("landing.navExtra"),
      extra: [
        { label: t("landing.navNotices"), href: "/notice-board" },
        { label: t("landing.navBlog"), href: "/blog" },
      ],
    },
  ];
}

/** Same rule as the shell's: the page or a page under it is the current one. */
function isActive(pathname: string, href: string): boolean {
  // A course package page lives under /courses but belongs to Packages in the menu.
  if (pathname.startsWith("/courses/packages/")) return href === "/packages";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A page in the phone drawer: an icon and its name. The current page is shown in accent, so colour is not the only cue. */
type DrawerItem = { href: string; label: string; icon: LucideIcon };

function DrawerLink({ href, label, icon: Icon, pathname }: DrawerItem & { pathname: string }) {
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-control px-3 text-label fx-transition hover:bg-bg",
        active ? "bg-accent/10 font-semibold text-text" : "text-muted",
      )}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {label}
    </Link>
  );
}

/** One section of the phone drawer: a small heading over its pages, as the student menu groups its own. */
function DrawerSection({ heading, items, pathname }: { heading: string; items: DrawerItem[]; pathname: string }) {
  return (
    <section className="grid gap-1">
      <p className="px-3 pt-2 pb-1 text-pill font-semibold text-muted">{heading}</p>
      <ul className="grid gap-1">
        {items.map((item) => (
          <li key={item.href}>
            <DrawerLink {...item} pathname={pathname} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Below 1280 px, where the header has no links: one icon button, "Open menu", at the start edge, which opens a drawer from that
 * edge. The drawer holds log in and sign up, the site's pages in sections (Exams, Learn and More) and the language and theme
 * switches. Visitors get it on every page; the landing page also shows it for signed-in staff, as before.
 */
export function SiteMenu({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // The header stays shown while the drawer is open, as it does for the menus.
  function change(next: boolean) {
    setOpen(next);
    onOpenChange(next);
  }
  const sections: { heading: string; items: DrawerItem[] }[] = [
    {
      heading: t("landing.navExam"),
      items: [
        { href: "/mcq", label: t("landing.navMcq"), icon: ListChecks },
        { href: "/written", label: t("landing.navWritten"), icon: PenLine },
      ],
    },
    {
      heading: t("common.nav.learn"),
      items: [
        ...(coursesEnabled ? [{ href: "/courses", label: t("courses.nav.menu"), icon: BookOpen }] : []),
        { href: "/packages", label: t("landing.navPackages"), icon: Package },
        ...(offlineAdmissionEnabled ? [{ href: "/admission", label: t("landing.navAdmission"), icon: School }] : []),
      ],
    },
    {
      heading: t("landing.navExtra"),
      items: [
        // With the bookstore on, the bookstore and the free materials are listed apart, as the desktop bar does.
        ...(shopEnabled
          ? [
              { href: "/books", label: t("landing.navBookstore"), icon: ShoppingBag },
              { href: "/materials", label: t("landing.navFreeMaterials"), icon: FileText },
            ]
          : [{ href: "/materials", label: t("landing.navMaterials"), icon: FileText }]),
        { href: "/notice-board", label: t("common.nav.noticeBoard"), icon: Newspaper },
        { href: "/blog", label: t("landing.navBlog"), icon: PenLine },
      ],
    },
  ];
  return (
    <>
      <IconButton
        label={t("common.nav.openMenu")}
        icon={<Menu aria-hidden="true" className="size-5" />}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => change(true)}
        className="shrink-0 xl:hidden"
      />
      <Drawer
        open={open}
        onOpenChange={change}
        title={t("common.nav.menu")}
        side="start"
        footer={
          <div className="flex items-center gap-2">
            <LocalePill />
            <ThemePill />
          </div>
        }
      >
        {/* A click on any link closes the drawer. The log in and sign up buttons are links too, so one handler covers all of them. */}
        <div
          className="grid gap-5"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a")) {
              change(false);
            }
          }}
        >
          <div className="grid gap-2">
            <Button href="/login" prefetch={false} fullWidth>
              {t("common.nav.login")}
            </Button>
            <Button href="/register" prefetch={false} variant="secondary" fullWidth>
              {t("common.nav.signUp")}
            </Button>
          </div>
          <nav aria-label={t("landing.navLabel")} className="grid gap-4">
            {sections.map((section) => (
              <DrawerSection key={section.heading} heading={section.heading} items={section.items} pathname={pathname} />
            ))}
          </nav>
        </div>
      </Drawer>
    </>
  );
}
