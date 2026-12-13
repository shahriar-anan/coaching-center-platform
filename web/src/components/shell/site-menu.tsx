"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { LocalePill, ThemePill } from "@/components/shell/pills";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Drawer } from "@/components/ui/drawer";
import { fx } from "@/components/ui/fx";
import { menuItem } from "@/components/ui/menu";
import { coursesEnabled, offlineAdmissionEnabled, shopEnabled } from "@/lib/config";

type NavLink = { label: string; href: string };

/**
 * One entry of the main menu. Exam is not a link: it opens the two exam types, so no entry goes straight to one type. Extra is
 * not a link either: it opens the smaller pages (Notices, Blog).
 */
export type SiteNavItem = NavLink | { label: string; types: NavLink[] } | { label: string; extra: NavLink[] };

/**
 * The main menu, shared by the desktop bar and the phone menu: Exams, Courses, Packages, Admission form, Materials, and Extra with
 * Notices and Blog under it (the client's list of 12 Dec). The Admission form opens the offline batch cards, so it shows only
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

/** One link in the phone drawer: a row with the accent bar, the current page's bar shown. */
function DrawerLink({ href, label, pathname }: NavLink & { pathname: string }) {
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={cn(menuItem, active ? fx.rowBarOn : fx.rowBar, active && "text-text")}
    >
      {label}
    </Link>
  );
}

/**
 * Below 1280 px, where the header has no links: one text button, "Menu", which opens a drawer from the end edge. The drawer
 * holds log in and sign up, the site's entries (Exams as its two types) and the language and theme switches. Visitors get
 * it on every page; the landing page also shows it for signed-in staff, as before.
 */
export function SiteMenu({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  const items = useSiteNav();
  const [open, setOpen] = useState(false);
  // The header stays shown while the drawer is open, as it does for the menus.
  function change(next: boolean) {
    setOpen(next);
    onOpenChange(next);
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => change(true)}
        className="inline-flex h-11 items-center rounded-control px-3 text-label font-semibold text-text hover:bg-bg max-[379px]:px-2 xl:hidden"
      >
        {t("common.nav.menu")}
      </button>
      <Drawer
        open={open}
        onOpenChange={change}
        title={t("common.nav.menu")}
        side="end"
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
          <nav aria-label={t("landing.navLabel")}>
            <ul className="grid gap-1">
              {items.map((item) =>
                "types" in item || "extra" in item ? (
                  <li key={item.label}>
                    <p className="px-3 pt-2 pb-1 text-pill font-semibold text-muted">{item.label}</p>
                    <ul className="grid gap-1">
                      {("types" in item ? item.types : item.extra).map((type) => (
                        <li key={type.href}>
                          <DrawerLink {...type} pathname={pathname} />
                        </li>
                      ))}
                    </ul>
                  </li>
                ) : (
                  <li key={item.href}>
                    <DrawerLink {...item} pathname={pathname} />
                  </li>
                ),
              )}
            </ul>
          </nav>
        </div>
      </Drawer>
    </>
  );
}
