"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, CalendarDays, CircleUserRound, GraduationCap, Home, LayoutDashboard, ListChecks, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Receipt, Star, Package } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useSession } from "@/lib/auth/session-context";
import { offlineAdmissionEnabled, staffHome, shopEnabled } from "@/lib/config";
import { Logo } from "@/components/shell/logo";
import {
  currentStudentNavCollapsed,
  setStudentNavCollapsed,
  StudentNavList,
  StudentSidebar,
  subscribeStudentNavCollapsed,
} from "@/components/shell/student-sidebar";
import { SiteFooter, type FooterVariant } from "@/components/shell/site-footer";
import { LocaleMenuItem, LocalePill, ThemeMenuItem, ThemePill } from "@/components/shell/pills";
import { SiteMenu, useSiteNav } from "@/components/shell/site-menu";
import { CartButton } from "@/components/shop/buy/cart-button";
import { CoursesPanel, ExamsPanel, ExtraPanel, navBar, navBarOn } from "@/components/shell/nav-panels";
import { NoticeBell } from "@/components/student/notice-bell";
import { ProfileAvatar } from "@/components/student/profile-avatar";
import { IconButton } from "@/components/ui/icon-button";
import { Drawer } from "@/components/ui/drawer";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { UnsavedChangesDialog } from "@/components/shell/unsaved-changes-dialog";
import { cn } from "@/components/ui/cn";
import { admissionRedirect, isLockedOut } from "@/lib/admission/gate";
import { useMyAdmissions } from "@/lib/api/exam/my-admission";

/**
 * The student's top bar (S1.1, plan Q2). The bottom bar takes over below the large breakpoint. MCQ and Written are reached
 * from Home, so they are not in the bar (Phase 4, A2). Their routes stay.
 */
const TOP_LINKS: { href: string; key: "dashboard" | "myExams" | "results" | "routine" | "materials" }[] = [
  { href: "/dashboard", key: "dashboard" },
  { href: "/my-modules", key: "myExams" },
  { href: "/results", key: "results" },
  { href: "/routine", key: "routine" },
  { href: "/materials", key: "materials" },
];

/** Routes where the paper is on screen: no footer and no side menu, so nothing covers the questions. */
const SITTING_PATH = /^\/exam\/[^/]+\/sit(\/|$)/;

/** Exam pages (the paper, the detail pages and the MCQ and Written lists): the side menu stays off them. */
const EXAM_PATH = /^\/(exam|mcq|written)(\/|$)/;

/** Scrolling down this far (px) hides the header; scrolling back up a few px shows it again. */
const HIDE_AFTER = 64;
const SCROLL_STEP = 6;
/** Past this many px (of scroll) the header shows its shadow. */
const SCROLLED_AFTER = 4;

/**
 * Hides the header while the page scrolls down and shows it as soon as the page scrolls up, as most sites do. Near the
 * top it always shows. `reveal` shows it again, for keyboard focus moving into the header. `pin` keeps it shown while
 * a menu in the header is open. `scrolled` is true once the page has moved, so the header can show its shadow.
 */
function useHeaderHidden() {
  const [hidden, setHidden] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    function decide() {
      frame = 0;
      const y = window.scrollY;
      setScrolled(y > SCROLLED_AFTER);
      if (y < HIDE_AFTER) {
        setHidden(false);
        last = y;
        return;
      }
      if (Math.abs(y - last) < SCROLL_STEP) {
        return;
      }
      setHidden(y > last);
      last = y;
    }
    function onScroll() {
      if (frame === 0) {
        frame = window.requestAnimationFrame(decide);
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, []);
  return {
    hidden: hidden && !pinned,
    scrolled,
    reveal: () => setHidden(false),
    pin: (open: boolean) => {
      setPinned(open);
      if (open) setHidden(false);
    },
  };
}

/** The exam and package detail pages keep their own wide frame (detail-layout.tsx); every other page uses the full width. */
const DETAIL_PATH = /^\/(exam\/[^/]+|mcq\/m\/[^/]+|written\/m\/[^/]+)\/?$/;

/** A course page: the same wide detail frame as the package pages, so no side menu (browser check B3-11). */
const COURSE_PAGE_PATH = /^\/courses\/[^/]+\/?$/;

/** A course class page (stage U): the video takes the width, so the page gets a wide frame and no side menu. */
const LEARN_PATH = /^\/courses\/[^/]+\/learn\/[^/]+\/?$/;

/** The category pages (`/mcq/c/<id>`, `/written/c/<id>`): from desktop width up the subcategories sit beside the exam list. */
const CATEGORY_PATH = /^\/(mcq|written)\/c\//;

/** The list pages (packages, courses, MCQ, Written and exams): from desktop width up they take the 1024 px column. */
const LIST_PATH = /^\/(packages|courses|mcq|written|exams)\/?$/;
/** The blog, the materials page and the success stories lay out their own sections (bands and columns), so the shell gives them the full width too. */
const FULL_BLEED_PATH = /^\/(blog|materials|success-stories)(\/|$)/;

/** A course category page (`/courses/c/<id>`): the same 1024 px column from desktop width up as the list pages. */
const COURSE_CATEGORY_PATH = /^\/courses\/c\//;

/** The sign-in pages: from desktop width up they take the 1024 px column, for the two-column layout (U4c). */
const AUTH_PATH = /^\/(login|register|forgot-password|reset-password|activate|code|set-phone)(\/|$)/;

/**
 * Which footer a route shows: none on the exam sitting page (a timed paper, no exits), the full footer on every other page of
 * the student host, signed in or not, as on the old site. The staff and admin hosts have no footer.
 */
export function footerVariant(pathname: string): FooterVariant {
  return SITTING_PATH.test(pathname) ? "none" : "full";
}

function isActive(pathname: string, href: string): boolean {
  // A course package page lives under /courses but belongs to Packages in the menu.
  if (pathname.startsWith("/courses/packages/")) return href === "/packages";
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function UserMenu({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const { session, logout } = useSession();
  if (session.status !== "authenticated") {
    // The old site's single pill: log in, a divider, sign up.
    const half = "inline-flex h-full items-center px-3 hover:bg-white/15 max-[379px]:px-2.5 sm:px-4";
    return (
      <span className="inline-flex h-11 shrink-0 items-center overflow-hidden rounded-full bg-action text-label font-semibold text-on-action">
        <Link href="/login" prefetch={false} className={half}>
          {t("common.nav.login")}
        </Link>
        <span aria-hidden="true" className="h-5 w-px bg-on-action/40" />
        <Link href="/register" prefetch={false} className={half}>
          {t("common.nav.signUp")}
        </Link>
      </span>
    );
  }
  const user = session.user;
  // The API leaves the name out when the account has none, so read it as possibly missing.
  const fullName = user.fullName ?? "";
  const firstName = fullName.trim().split(/\s+/)[0] || fullName;
  return (
    <DropdownMenu.Root onOpenChange={onOpenChange}>
      <DropdownMenu.Trigger
        aria-label={t("common.nav.userMenu", { name: fullName })}
        className="inline-flex h-11 max-w-36 items-center gap-2 rounded-control px-3 text-label font-semibold text-text hover:bg-bg"
      >
        {user.role === "STUDENT" ? (
          <ProfileAvatar name={fullName} photoPath={user.photoUrl} size={32} />
        ) : (
          <CircleUserRound aria-hidden="true" className="size-5 shrink-0" />
        )}
        <span className="min-w-0 truncate">{firstName}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 grid min-w-48 gap-0.5 rounded-card border border-border bg-card p-1.5 text-body text-text shadow-lg"
        >
          {/* 17 Nov: the menu carries the side menu's first items too: Dashboard and the student's offline batches. */}
          {user.role === "STUDENT" ? <MenuLink href="/dashboard" icon={LayoutDashboard} label={t("common.nav.dashboard")} /> : null}
          {offlineAdmissionEnabled && user.role === "STUDENT" ? (
            <MenuLink href="/offline-activities?tab=mine" icon={GraduationCap} label={t("common.nav.myBatches")} />
          ) : null}
          <MenuLink href="/" icon={Home} label={t("common.nav.home")} />
          <MenuLink href="/account" icon={CircleUserRound} label={t("common.nav.myAccount")} />
          <MenuLink href="/account/payments" icon={Receipt} label={t("account.payments.link")} />
          <MenuLink href="/wishlist" icon={Star} label={t("common.nav.favourites")} />
          {shopEnabled && user.role === "STUDENT" ? <MenuLink href="/books/orders" icon={Package} label={t("common.nav.bookOrders")} /> : null}
          <MenuLink href="/notices" icon={Bell} label={t("common.nav.notices")} />
          <MenuLink href="/routine" icon={CalendarDays} label={t("common.nav.routine")} />
          {user.role !== "STUDENT" ? (
            <MenuLink href={staffHome} icon={ListChecks} label={t("common.nav.adminPanel")} external />
          ) : null}
          {/* Below 640 px the language and theme switches leave the top bar and sit in this menu, as menu items (arrow keys). */}
          <DropdownMenu.Separator className="my-1 h-px bg-border sm:hidden" />
          <div className="contents sm:hidden">
            <LocaleMenuItem />
            <ThemeMenuItem />
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            onSelect={() => void logout()}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 outline-none data-[highlighted]:bg-bg"
          >
            <LogOut aria-hidden="true" className="size-4" />
            {t("common.nav.logout")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function MenuLink({
  href,
  icon: Icon,
  label,
  external,
}: {
  href: string;
  icon: typeof Home;
  label: string;
  external?: boolean;
}) {
  const className =
    "flex min-h-11 items-center gap-3 rounded-control px-3 outline-none data-[highlighted]:bg-bg";
  return (
    <DropdownMenu.Item asChild>
      {external ? (
        <a href={href} className={className}>
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </a>
      ) : (
        <Link href={href} prefetch className={className}>
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </Link>
      )}
    </DropdownMenu.Item>
  );
}

/** The student's top bar, from desktop width up (S1.1). Visitors and staff never see it. */
function StudentLinks({ className }: { className?: string }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label={t("common.nav.studentMain")} className={cn("hidden min-w-0 flex-1 justify-center lg:flex", className)}>
      <ul className="flex items-center gap-2 text-label font-semibold">
        {TOP_LINKS.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(
                  active ? navBarOn : cn("text-muted", navBar),
                )}
              >
                {t(`common.nav.${link.key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Landing-page links, from 1280 px up. Below that the bar keeps only the logo and the controls, so the links never wrap;
 * the site menu holds them there. The English labels are longer than the Bangla ones: from 1280 to 1535 px the bar has room
 * for all but one, so Materials moves into More there, and from 1536 px up the header widens to 1440 px and shows it again.
 */
const MOVABLE_HREF = "/materials";

function WideNav({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  const items = useSiteNav();
  return (
    <nav aria-label={t("landing.navLabel")} className="hidden min-w-0 flex-1 justify-center xl:flex">
      <ul className="flex items-center gap-1.5 whitespace-nowrap text-label font-bold text-muted 2xl:gap-2">
        {items.map((item) => {
          if ("extra" in item) {
            const movable = items.find((other): other is { label: string; href: string } => "href" in other && other.href === MOVABLE_HREF);
            const links = movable ? [{ ...movable, className: "2xl:hidden" }, ...item.extra] : item.extra;
            const active = links.some((link) => isActive(pathname, link.href));
            return (
              <li key={item.label}>
                <ExtraPanel label={item.label} links={links} active={active} onOpenChange={onOpenChange} />
              </li>
            );
          }
          if ("types" in item) {
            const active = item.types.some((type) => isActive(pathname, type.href));
            return (
              <li key={item.label}>
                <ExamsPanel label={item.label} active={active} onOpenChange={onOpenChange} />
              </li>
            );
          }
          const active = isActive(pathname, item.href);
          if (item.href === "/courses") {
            return (
              <li key={item.label}>
                <CoursesPanel label={item.label} active={active} onOpenChange={onOpenChange} />
              </li>
            );
          }
          return (
            <li key={item.label} className={item.href === MOVABLE_HREF ? "hidden 2xl:block" : undefined}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={active ? navBarOn : navBar}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The student surface: a header and a footer.
 * Most pages use a 1024 px frame. The exam and package detail pages keep their own
 * wide frame, and the home page for everyone who is not a signed-in student is drawn wide too.
 * Pages render their content only.
 */
export function StudentShell({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const { session } = useSession();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const signedIn = session.status === "authenticated";
  const student = signedIn && session.user.role === "STUDENT";
  // Only a walk-in (desk) student whose admission is not onboarded, with no onboarded batch, is held on the admission pages: the
  // API's rule (plan 4.5, admission-access-plan.md). An online application, or one from an account, takes nothing away.
  // While the offline admission switch is off no admission can be pending, so the gate and the query stay idle.
  const admissions = useMyAdmissions({ enabled: student && offlineAdmissionEnabled });
  const pending = offlineAdmissionEnabled && student && isLockedOut(admissions.data);
  const gateTarget = offlineAdmissionEnabled
    ? admissionRedirect({ pathname, role: student ? "STUDENT" : null, locked: pending })
    : null;
  useEffect(() => {
    if (gateTarget) {
      router.replace(gateTarget);
    }
  }, [gateTarget, router]);
  const content = gateTarget ? null : children;
  // The exam paper keeps its own look (UI overhaul): fx: effects are off inside data-calm, and dialogs render outside the shell.
  const sitting = SITTING_PATH.test(pathname);
  useEffect(() => {
    const root = document.documentElement;
    if (sitting) {
      root.dataset.calm = "";
    } else {
      delete root.dataset.calm;
    }
    return () => {
      delete root.dataset.calm;
    };
  }, [sitting]);
  // "/" is the landing page for everyone (16 Nov): full width, with no side menu, for a signed-in student too.
  const wide = pathname === "/";
  const coursePage = COURSE_PAGE_PATH.test(pathname);
  const bleed = wide || FULL_BLEED_PATH.test(pathname);
  // The bookstore's shelves and grids take the wider column on every one of its pages.
  const books = pathname === "/books" || pathname.startsWith("/books/");
  const roomy = !bleed && (books || (!DETAIL_PATH.test(pathname) && !coursePage));
  // From desktop width up these pages' inner column is 1024 px, not 768 px (D1, U3).
  const wideList = books || LIST_PATH.test(pathname) || COURSE_CATEGORY_PATH.test(pathname) || CATEGORY_PATH.test(pathname) || AUTH_PATH.test(pathname);
  const column = wide ? "max-w-6xl" : roomy ? "max-w-5xl" : "max-w-[760px]";
  // The top bar needs the wider header from large width up; the content column stays 760 px on detail pages.
  // The landing page's eight links need a wider bar than the content column, so its header takes the full 1280 px.
  // With the side menu showing, the header fills the column beside it, so its toggle sits at the menu's edge.
  const theatre = LEARN_PATH.test(pathname);
  const sidebarApplies = student && !EXAM_PATH.test(pathname) && !coursePage && !theatre && !pending && !wide;
  // The link row (WideNav) shows on the landing page, and for visitors on every other page but the paper (D5, from xl up).
  const wideNav = wide || (!signedIn && !sitting);
  const headerColumn = student && !wide
    ? sidebarApplies
      ? "max-w-none"
      : "max-w-[760px] lg:max-w-5xl"
    : wide
      ? "max-w-7xl 2xl:max-w-[1440px]"
      : wideNav
        ? cn(column, "xl:max-w-7xl 2xl:max-w-[1440px]")
        : column;
  const footer = footerVariant(pathname);
  // The side menu is for signed-in students outside the exam pages, from desktop width up. On the server and on the
  // first render the menu is expanded; the browser then reads the stored choice, as the staff menu does.
  const collapsed = useSyncExternalStore(subscribeStudentNavCollapsed, currentStudentNavCollapsed, () => false);
  const header = useHeaderHidden();
  // Below desktop width the side menu opens as a drawer from the header's menu button (17 Nov). On the landing page the same
  // drawer takes the place of the site menu for a signed-in student (below 1280 px). Not on the paper.
  const drawerApplies = student && !pending && !SITTING_PATH.test(pathname);
  // The site menu sits at the header's start edge below 1280 px: for visitors on every page, and for staff on the landing page.
  const siteMenu = !signedIn || (wide && !drawerApplies);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The header stays shown while the drawer is open, as it does for the other menus.
  function openDrawer(open: boolean) {
    setDrawerOpen(open);
    header.pin(open);
  }

  return (
    <div
      data-surface="site"
      data-calm={sitting ? "" : undefined}
      className="flex min-h-dvh bg-bg text-text"
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-card focus:px-4 focus:py-2"
      >
        {t("common.nav.skipToContent")}
      </a>
      {sidebarApplies ? <StudentSidebar collapsed={collapsed} /> : null}
      {drawerApplies ? (
        <Drawer side="start" open={drawerOpen} onOpenChange={openDrawer} title={t("common.nav.menu")}>
          <nav aria-label={t("common.nav.main")} className="-mx-2">
            <StudentNavList onNavigate={() => openDrawer(false)} />
          </nav>
        </Drawer>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
      <OfflineBanner />
      <header
        onFocus={header.reveal}
        className={cn(
          "sticky top-0 z-20 border-b border-border-control bg-card/95 backdrop-blur fx-transition duration-200 motion-reduce:transition-none",
          header.hidden && "-translate-y-full",
          header.scrolled && "fx:shadow-elev-1",
        )}
      >
        <div className={cn("mx-auto flex h-16 w-full items-center justify-between gap-2 px-4 max-[379px]:px-3", wide && "lg:h-20", headerColumn)}>
          {/* IconButton sets inline-flex itself, which beats a plain "hidden", so the hide below lg is a responsive variant. */}
          {sidebarApplies ? (
            <IconButton
              label={collapsed ? t("common.staffNav.expand") : t("common.staffNav.collapse")}
              icon={collapsed ? <PanelLeftOpen aria-hidden="true" className="size-5" /> : <PanelLeftClose aria-hidden="true" className="size-5" />}
              aria-expanded={!collapsed}
              onClick={() => setStudentNavCollapsed(!collapsed)}
              className="shrink-0 max-lg:hidden"
            />
          ) : null}
          {drawerApplies ? (
            <IconButton
              label={t("common.nav.openMenu")}
              icon={<Menu aria-hidden="true" className="size-5" />}
              aria-expanded={drawerOpen}
              onClick={() => openDrawer(true)}
              className={cn("shrink-0", wide ? "xl:hidden" : "lg:hidden")}
            />
          ) : null}
          {/* The site menu comes first on the start edge, below 1280 px (A3), so the logo follows it. */}
          {siteMenu ? <SiteMenu onOpenChange={header.pin} /> : null}
          {/* The side menu carries the logo from desktop width up, so the header shows it only where there is no menu. */}
          <Logo
            phoneMark
            size={wide ? "lg" : "md"}
            className={cn(
              wideNav && "xl:shrink-0",
              sidebarApplies && "lg:hidden",
              drawerApplies && (wide ? "max-xl:me-auto" : "max-lg:me-auto"),
              siteMenu && "max-xl:me-auto",
            )}
          />
          {wideNav ? <WideNav onOpenChange={header.pin} /> : null}
          {student && !pending && !wide ? <StudentLinks className={sidebarApplies ? "lg:hidden" : undefined} /> : null}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {shopEnabled && !sitting ? <CartButton /> : null}
            {signedIn && session.user.role === "STUDENT" ? <NoticeBell /> : null}
            {/* From 640 px up. Below that the switches are in the account menu, or in the site menu for visitors. */}
            <span className="hidden items-center gap-1.5 sm:flex sm:gap-2">
              <LocalePill />
              <ThemePill />
            </span>
            <UserMenu onOpenChange={header.pin} />
          </div>
        </div>
      </header>
      <main
        id="main"
        className={cn(
          "mx-auto w-full flex-1",
          // The wide landing page sets its own gutters and column per section.
          !bleed && (theatre ? "max-w-7xl px-4 pt-4 pb-10" : roomy ? "max-w-5xl px-4 pt-6 pb-10" : "max-w-[760px] px-4 pt-6 pb-10"),
        )}
      >
        {/* Lists and cards sit in a centred 768 px column; the sitting paper keeps the full frame. */}
        {roomy && !theatre && !SITTING_PATH.test(pathname) ? <div className={cn("mx-auto w-full max-w-3xl", wideList && "lg:max-w-5xl")}>{content}</div> : content}
      </main>
      {footer !== "none" ? <SiteFooter /> : null}
      </div>
      <UnsavedChangesDialog />
    </div>
  );
}
