"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Menu, LogOut, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useSession } from "@/lib/auth/session-context";
import { Logo } from "@/components/shell/logo";
import { UnsavedChangesDialog } from "@/components/shell/unsaved-changes-dialog";
import { LocalePill, ThemePill } from "@/components/shell/pills";
import { activeNavFor, currentNavCollapsed, setNavCollapsed, staffNavFor, subscribeNavCollapsed } from "@/components/shell/staff-nav";
import { StaffNavList, StaffSidebar } from "@/components/shell/staff-sidebar";
import { RoleChip, StaffProfileMenu } from "@/components/shell/staff-profile-menu";
import { Button } from "@/components/ui/button";
import { StaffQuickSearch } from "@/components/shell/staff-quick-search";
import { Dialog } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { usePendingChanges } from "@/lib/api/exam/staff-exams";
import { usePendingReviewCount } from "@/lib/api/exam/staff-reviews";
import { useAttentionParts, useStaffAttention } from "@/lib/api/exam/staff-attention";
import { useOfflineAttention } from "@/lib/api/exam/offline-admin";
import { offlineAdmissionEnabled } from "@/lib/config";
import { canModerateReviews } from "@/components/staff/reviews/review-access";
import { useRole } from "@/lib/auth/guards";
import { StaffNotificationBell } from "@/components/staff/notifications/staff-notification-bell";
import { AttentionStrip } from "@/components/shell/attention-strip";

/** Whether the page has scrolled down past a few pixels, so the header can show its shadow. The page scrolls the window. */
function useScrolled(threshold = 4): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}

/**
 * The admin surface: a sidebar (240 px, or an 80 px icon rail the person can collapse; the choice is
 * remembered in this browser), and a header with the menu, search, language, theme and the profile
 * menu. Under 768 px the sidebar becomes a drawer behind the menu button.
 */
/** Editors with a live preview beside the form take a wider column than the 1120 px every other admin page uses. */
const WIDE_PAGES = ["/staff/prep-tracks"];

export function StaffShell({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const widePage = WIDE_PAGES.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const { session, logout } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const scrolled = useScrolled();
  // The server renders the sidebar expanded; the browser reads the stored choice after the first render.
  const collapsed = useSyncExternalStore(subscribeNavCollapsed, currentNavCollapsed, () => false);
  const { canAuthor, canSeeStudents } = useRole();
  // The phone search is offered only where the search itself works.
  const canSearch = canAuthor || canSeeStudents;
  const role = session.status === "authenticated" ? session.user.role : null;
  const items = staffNavFor(role);
  // The pending count is for the Master Admin and the System Admin only; other roles never call it.
  const canSeePending = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const pending = usePendingChanges(canSeePending);
  const pendingCount = pending.data?.items.length ?? 0;
  // The reviews badge is for the same two roles; a teacher cannot read the count, so it is never asked for.
  const reviewsPending = usePendingReviewCount(canModerateReviews(role));
  const reviewsCount = reviewsPending.data?.count ?? 0;
  // Papers to mark, results to publish, retake requests and payments: each role is asked only for what it acts on.
  const attention = useStaffAttention(role);
  // Offline admissions waiting for review, and fee payments waiting for the Master Admin's approval.
  // While the offline admission switch is off the counts are not asked for (the API answers 404).
  const offline = useOfflineAttention(offlineAdmissionEnabled ? role : null);
  // 24 Nov: instructor pay has nothing waiting any more (the Master Admin records payments by hand), so it has no count.
  const staffCounts = { ...attention, admissions: offline.admissions, offlineFees: offline.offlineFees };
  // What each count is made of: the explanations on the sidebar numbers and the "Needs your attention" strip.
  const attentionParts = useAttentionParts(role, { ...staffCounts, exams: pendingCount, reviews: reviewsCount });
  // The strip shows the parts of the page's own item, when that item has something waiting.
  const activeKey = activeNavFor(pathname ?? "/staff", items)?.key ?? null;
  const stripParts = activeKey ? (attentionParts[activeKey] ?? []) : [];

  function toggleCollapsed() {
    setNavCollapsed(!collapsed);
  }

  return (
    <div
      data-surface="staff"
      className={cn(
        "min-h-dvh bg-bg text-text transition-[grid-template-columns] duration-200 motion-reduce:transition-none md:grid",
        collapsed ? "md:grid-cols-[80px_1fr]" : "md:grid-cols-[240px_1fr]",
      )}
    >
      <StaffSidebar items={items} collapsed={collapsed} pendingCount={pendingCount} reviewsCount={reviewsCount} counts={staffCounts} parts={attentionParts} />

      <Drawer side="start" open={drawerOpen} onOpenChange={setDrawerOpen} title={t("common.nav.menu")}>
        <div className="grid gap-4 rounded-card bg-sidebar p-3 text-sidebar-text">
          {role ? <RoleChip role={role} /> : null}
          <nav aria-label={t("common.nav.main")}>
            <StaffNavList items={items} pendingCount={pendingCount} reviewsCount={reviewsCount} counts={staffCounts} parts={attentionParts} onNavigate={() => setDrawerOpen(false)} />
          </nav>
        </div>
        <div className="mt-5 grid gap-3 border-t border-border pt-4 min-[480px]:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <LocalePill />
            <ThemePill />
          </div>
          <Button variant="secondary" onClick={() => void logout()} className="min-h-11 justify-start px-3">
            <LogOut aria-hidden="true" className="size-4" />
            {t("common.nav.logout")}
          </Button>
        </div>
      </Drawer>

      <div className="flex min-w-0 flex-col">
        <header className={cn("sticky top-0 z-20 border-b border-border bg-card", fx.transition, scrolled && "fx:shadow-elev-1")}>
          <div className="flex min-h-14 items-center gap-2 px-4 md:px-6">
            <IconButton
              label={t("common.nav.openMenu")}
              icon={<Menu aria-hidden="true" className="size-5" />}
              onClick={() => setDrawerOpen(true)}
              className="md:hidden"
            />
            <IconButton
              label={collapsed ? t("common.staffNav.expand") : t("common.staffNav.collapse")}
              icon={collapsed ? <PanelLeftOpen aria-hidden="true" className="size-5" /> : <PanelLeftClose aria-hidden="true" className="size-5" />}
              aria-expanded={!collapsed}
              onClick={toggleCollapsed}
              className="hidden md:inline-flex"
            />
            <Logo href="/staff" compact className="min-h-11 shrink-0 text-card-title md:hidden" />
            <div className="hidden min-w-0 flex-1 md:block">
              <StaffQuickSearch />
            </div>
            <div className="ms-auto flex items-center gap-2">
              {canSearch ? (
                <IconButton
                  label={t("common.quickSearch.open")}
                  icon={<Search aria-hidden="true" className="size-5" />}
                  onClick={() => setSearchOpen(true)}
                  className="shrink-0 md:hidden"
                />
              ) : null}
              {/* Under 480 px the language and theme controls move into the menu, so the header fits at large text sizes. */}
              <div className="hidden items-center gap-2 min-[480px]:flex">
                <LocalePill />
                <ThemePill />
              </div>
              <StaffNotificationBell enabled={role !== null && role !== "STUDENT"} />
              <StaffProfileMenu />
            </div>
          </div>
        </header>
        <main className={cn("mx-auto w-full flex-1 px-4 py-6 md:px-6", widePage ? "max-w-[1680px]" : "max-w-[1120px]")}>
          <AttentionStrip parts={stripParts} />
          {children}
        </main>
      </div>
      <UnsavedChangesDialog />
      {canSearch ? (
        <Dialog open={searchOpen} onOpenChange={setSearchOpen} title={t("common.quickSearch.label")}>
          <StaffQuickSearch />
        </Dialog>
      ) : null}
    </div>
  );
}
