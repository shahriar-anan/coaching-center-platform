"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Logo } from "@/components/shell/logo";
import { activeNavFor, groupStaffNav, type StaffNavChild, type StaffNavItem, type StaffNavKey } from "@/components/shell/staff-nav";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { coursesEnabled, offlineAdmissionEnabled } from "@/lib/config";

// The dark sidebar keeps its own hover colour; the UI overhaul adds only the transition and the icon slide.
const ROW =
  "group relative flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-label text-sidebar-text fx-transition hover:bg-sidebar-hover";
const CURRENT = "bg-sidebar-active font-semibold text-sidebar-on-active hover:bg-sidebar-active";

/** The bar on the left edge of the current item. Colour alone does not mark it, so screen readers also get `aria-current`. */
function CurrentBar() {
  return <span aria-hidden="true" className="absolute inset-y-2 start-0 w-1 rounded-full bg-sidebar-accent" />;
}

/** One sidebar item. With sub-items it is an accordion button; on the collapsed rail it is an icon link to its page. */
function NavEntry({
  item,
  current,
  currentChild,
  open,
  collapsed,
  badge,
  onToggle,
  onNavigate,
}: {
  item: StaffNavItem;
  current: boolean;
  currentChild?: StaffNavChild["key"];
  open: boolean;
  collapsed: boolean;
  badge: ReactNode;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const { t } = useLocale();
  const Icon = item.icon;
  const label = t(`common.staffNav.${item.labelKey ?? item.key}`);
  const body = (
    <>
      {current ? <CurrentBar /> : null}
      <Icon aria-hidden="true" className="size-5 shrink-0 fx-transition fx:group-hover:translate-x-0.5" />
      {/* A long label (such as "Staff and online instructor pay") wraps onto a second line instead of being cut off. */}
      <span className={cn("min-w-0 flex-1 py-1.5 text-start leading-snug break-words line-clamp-2", collapsed && "sr-only")}>{label}</span>
      {badge}
    </>
  );

  if (item.children && !collapsed) {
    const listId = `staff-nav-sub-${item.key}`;
    return (
      <>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={onToggle}
          className={cn(ROW, current && (currentChild ? "font-semibold text-sidebar-on-active" : CURRENT))}
        >
          {body}
          <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
        </button>
        {/* The list always renders, so it can animate open and shut; `inert` keeps the closed links out of the tab order. */}
        <div
          className={cn(
            "grid fx-transition fx:transition-[grid-template-rows,opacity] duration-200",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
          inert={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <ul id={listId} className="mt-1 grid gap-1">
              {item.children.map((child) => {
                const selected = currentChild === child.key;
                return (
                  <li key={child.key}>
                    <Link
                      href={child.href}
                      prefetch
                      onClick={onNavigate}
                      aria-current={selected ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-control ps-11 pe-3 text-label text-sidebar-text transition-colors hover:bg-sidebar-hover",
                        selected && "bg-sidebar-active font-semibold text-sidebar-on-active hover:bg-sidebar-active",
                      )}
                    >
                      {t(`common.staffNav.${child.key}`)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </>
    );
  }

  return (
    <Link
      href={item.href}
      prefetch
      onClick={onNavigate}
      aria-current={current ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(ROW, collapsed && "justify-center px-0", current && CURRENT)}
    >
      {body}
    </Link>
  );
}

/**
 * The sidebar's pages: sections with uppercase labels, an icon on every item, and an accordion for
 * items with sub-items. One accordion is open at a time; the page's own item opens when the page
 * changes. On the collapsed rail the labels are hidden for screen readers only.
 */
export function StaffNavList({
  items,
  collapsed = false,
  pendingCount = 0,
  reviewsCount = 0,
  counts = {},
  onNavigate = () => undefined,
}: {
  items: StaffNavItem[];
  collapsed?: boolean;
  /** What waits for the signed-in person, per item. The Exams and Reviews counts above are used when this has none for them. */
  counts?: Partial<Record<StaffNavKey, number>>;
  /** Changes waiting to be published, shown as a count on the Exams item. */
  pendingCount?: number;
  /** Reviews waiting for approval, shown as a count on the Reviews item. */
  reviewsCount?: number;
  onNavigate?: () => void;
}) {
  const { t } = useLocale();
  const { formatNumber } = useFormat();
  const pathname = usePathname() ?? "/staff";
  const active = activeNavFor(pathname, items);
  const activeKey = active?.key ?? null;
  const [openKey, setOpenKey] = useState<StaffNavKey | null>(activeKey);
  const [seenKey, setSeenKey] = useState<StaffNavKey | null>(activeKey);
  // A page with a different item opens that item. The state is set during render, so there is no flash.
  if (seenKey !== activeKey) {
    setSeenKey(activeKey);
    setOpenKey(activeKey);
  }

  return (
    <div className="grid gap-4">
      {groupStaffNav(items)
        // The offline admission group is hidden while the feature switch is off (its pages answer 404 then).
        .filter(({ group }) => offlineAdmissionEnabled || group !== "offline")
        // Online courses (stage U): the course pages are hidden while the courses switch is off.
        .map((section) => ({ ...section, items: coursesEnabled ? section.items : section.items.filter((item) => !item.key.startsWith("course")) }))
        .filter((section) => section.items.length > 0)
        .map(({ group, items: groupItems }) => (
        <section key={group} aria-labelledby={`staff-nav-${group}`} className="grid gap-1 border-t border-sidebar-line pt-3 first:border-t-0 first:pt-0">
          <h2
            id={`staff-nav-${group}`}
            className={cn("mb-1 flex", collapsed && "sr-only")}
          >
            <span className="inline-flex items-center rounded-control bg-[#c8962e] px-3.5 py-1.5 font-display text-label font-extrabold text-[#14213d]">
              {t(`common.staffNavGroup.${group}`)}
            </span>
          </h2>
          {collapsed ? <hr aria-hidden="true" className="mx-2 border-sidebar-line" /> : null}
          <ul className="grid gap-1">
            {groupItems.map((item) => {
              // A count says how many things in that section wait for this person. Exams counts changes waiting to be published and
              // Reviews counts reviews waiting for approval; the other sections say what they wait for under `staffNav.waiting`.
              const count = counts[item.key] ?? (item.key === "exams" ? pendingCount : item.key === "reviews" ? reviewsCount : 0);
              const countLabel =
                count === 0
                  ? ""
                  : item.key === "reviews"
                    ? t("common.staffNav.pendingReviews", { count: formatNumber(count) })
                    : item.key === "exams"
                      ? t("common.staffNav.pendingChanges", { count: formatNumber(count) })
                      : t(`common.staffNav.waiting.${item.key}`, { count: formatNumber(count) });
              // A long count is cut to 99+, so the pill stays one size.
              const shown = count > 99 ? `${formatNumber(99)}+` : formatNumber(count);
              const badge =
                count > 0 ? (
                  collapsed ? (
                    <>
                      <span key={count} aria-hidden="true" className="absolute end-2 top-2 size-2.5 rounded-full bg-warn-fill fx:animate-pop" />
                      <span className="sr-only">{countLabel}</span>
                    </>
                  ) : (
                    <span key={count} className="min-w-6 rounded-full bg-warn-fill px-2 text-center text-pill font-bold tabular-nums text-on-warn fx:animate-pop">
                      <span aria-hidden="true">{shown}</span>
                      <span className="sr-only">{countLabel}</span>
                    </span>
                  )
                ) : null;
              return (
                <li key={item.key} className="relative">
                  <NavEntry
                    item={item}
                    current={activeKey === item.key}
                    currentChild={activeKey === item.key ? active?.child : undefined}
                    open={openKey === item.key}
                    collapsed={collapsed}
                    badge={badge}
                    onToggle={() => setOpenKey(openKey === item.key ? null : item.key)}
                    onNavigate={onNavigate}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The desktop sidebar: 240 px, or an 80 px icon rail when collapsed. The shell sets the column width. */
export function StaffSidebar({
  items,
  collapsed,
  pendingCount,
  reviewsCount,
  counts,
}: {
  items: StaffNavItem[];
  collapsed: boolean;
  pendingCount: number;
  reviewsCount: number;
  counts?: Partial<Record<StaffNavKey, number>>;
}) {
  const { t } = useLocale();
  return (
    <aside
      data-collapsed={collapsed || undefined}
      className="hidden border-e border-sidebar-line bg-sidebar text-sidebar-text md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:gap-4 md:py-4"
    >
      <div className={cn("flex min-h-11 items-center", collapsed ? "justify-center px-2" : "px-4")}>
        <Logo href="/staff" tone="rail" wordmark={!collapsed} className="min-w-0" />
      </div>
      <nav
        aria-label={t("common.nav.main")}
        className={cn(
          "min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          collapsed ? "px-2" : "px-3",
        )}
      >
        <StaffNavList items={items} collapsed={collapsed} pendingCount={pendingCount} reviewsCount={reviewsCount} counts={counts} />
      </nav>
    </aside>
  );
}
