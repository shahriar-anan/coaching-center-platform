import {
  Award,
  Activity,
  Banknote,
  BookOpen,
  Boxes,
  Calculator,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileCheck,
  FilePenLine,
  GraduationCap,
  HandCoins,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  MessageSquareQuote,
  Newspaper,
  Package,
  Receipt,
  ScrollText,
  RotateCcw,
  ShieldCheck,
  Tags,
  Trophy,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Clapperboard,
  FileText,
  PenLine,
  Book,
  Images,
  Percent,
  Settings,
  Star,
  Store,
  Truck,
  Warehouse,
  Layers,
  Feather,
  Contact,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/api/exam/types";
import { shopEnabled } from "@/lib/config";

export type StaffNavKey =
  | "dashboard"
  | "categories"
  | "modules"
  | "exams"
  | "participation"
  | "submissions"
  | "students"
  | "directEnrol"
  | "instructors"
  | "admins"
  | "payments"
  | "audit"
  | "account"
  | "orders"
  | "installments"
  | "announcements"
  | "noticeBoard"
  | "reviews"
  | "retakeRequests"
  | "systemStatus"
  | "homepageVideo"
  | "prepTracks"
  | "successStories"
  | "staffPay"
  | "myPay"
  | "admissions"
  | "offlineFees"
  | "offlineBatches"
  | "courses"
  | "courseCategories"
  | "courseInstructors"
  | "coursePackages"
  | "accounting"
  | "finance"
  | "paymentRecords"
  | "blog"
  | "materials"
  | "shopOverview"
  | "shopOrders"
  | "shopBooks"
  | "shopCategories"
  | "shopTags"
  | "shopWriters"
  | "shopSets"
  | "shopStorefront"
  | "shopDiscounts"
  | "shopStock"
  | "shopReviews"
  | "shopCustomers"
  | "shopSettings"
  | "shopOfflineSales"
  | "shopActivity";

/**
 * The sidebar groups, in the order they show. Group names are in `common.staffNavGroup`. Exams and Courses each have their own
 * group (12 Dec 2026); the Courses group hides while the courses switch is off (staff-sidebar.tsx).
 */
export type StaffNavGroup = "overview" | "exams" | "courses" | "bookstore" | "people" | "money" | "offline" | "website" | "admin";

export const STAFF_NAV_GROUP_ORDER: StaffNavGroup[] = ["overview", "exams", "courses", "bookstore", "people", "money", "offline", "website", "admin"];

export type StaffNavAccess = Partial<Record<Exclude<Role, "STUDENT">, "full" | "read" | "assigned">>;

/** A sub-item under an accordion item. It takes its parent's access unless it sets its own. */
export type StaffNavChild = {
  key: "modulesAll" | "modulesCreate" | "examsAll" | "examsCreate";
  /** A path with no query. A child that opens a page with a query (the Exams create action) carries it in the href and is never shown as the current page. */
  href: string;
  access?: StaffNavAccess;
};

/** A label under `common.staffNav` that replaces the item's own label for one role. */
export type StaffNavLabelKey = "myExams";

export type StaffNavItem = {
  key: StaffNavKey;
  group: StaffNavGroup;
  /** Route under `/staff`. For an accordion item this is the page its icon opens when the rail is collapsed. */
  href: string;
  /** The role may open the page. "read" means it is visible but the page is read-only for that role. */
  access: StaffNavAccess;
  icon: LucideIcon;
  /** Sub-items: they show in an accordion when the sidebar is open. */
  children?: StaffNavChild[];
  /** A different label for some roles, such as the teacher's "My exams". Set per role by `staffNavFor`. */
  roleLabels?: Partial<Record<Exclude<Role, "STUDENT">, StaffNavLabelKey>>;
  /** The key under `common.staffNav` to read the label from, for the role `staffNavFor` was given. Absent on the table itself. */
  labelKey?: string;
};

/** The one table of staff navigation. Items are listed in the order they show within each group. */
export const STAFF_NAV: StaffNavItem[] = [
  {
    key: "dashboard",
    group: "overview",
    href: "/staff",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "full" },
    icon: LayoutDashboard,
  },
  {
    key: "categories",
    group: "exams",
    href: "/staff/categories",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Tags,
  },
  {
    key: "modules",
    group: "exams",
    href: "/staff/modules",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Package,
    children: [
      { key: "modulesAll", href: "/staff/modules" },
      { key: "modulesCreate", href: "/staff/modules/new", access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" } },
    ],
  },
  {
    key: "exams",
    group: "exams",
    href: "/staff/exams",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "assigned" },
    icon: ClipboardList,
    roleLabels: { INSTRUCTOR: "myExams" },
    children: [
      { key: "examsAll", href: "/staff/exams" },
      { key: "examsCreate", href: "/staff/exams?new=1", access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" } },
    ],
  },
  {
    key: "participation",
    group: "exams",
    href: "/staff/participation",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "full" },
    icon: Trophy,
  },
  {
    key: "submissions",
    group: "exams",
    href: "/staff/submissions",
    access: { MASTER_ADMIN: "full", INSTRUCTOR: "full" },
    icon: ClipboardCheck,
  },
  {
    key: "retakeRequests",
    group: "exams",
    href: "/staff/retake-requests",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: RotateCcw,
  },
  {
    key: "announcements",
    group: "exams",
    href: "/staff/announcements",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Megaphone,
  },
  {
    key: "reviews",
    group: "exams",
    href: "/staff/reviews",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "read" },
    icon: MessageSquareQuote,
  },
  {
    key: "courses",
    group: "courses",
    href: "/staff/courses",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "full" },
    icon: BookOpen,
  },
  {
    key: "courseCategories",
    group: "courses",
    href: "/staff/courses/categories",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Tags,
  },
  {
    key: "coursePackages",
    group: "courses",
    href: "/staff/courses/packages",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Boxes,
  },
  {
    key: "courseInstructors",
    group: "courses",
    href: "/staff/courses/instructors",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: UserCheck,
  },
  {
    key: "shopOverview",
    group: "bookstore",
    href: "/staff/bookstore",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Store,
  },
  {
    key: "shopOrders",
    group: "bookstore",
    href: "/staff/bookstore/orders",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Truck,
  },
  {
    key: "shopOfflineSales",
    group: "bookstore",
    href: "/staff/bookstore/offline-sales",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Receipt,
  },
  {
    key: "shopBooks",
    group: "bookstore",
    href: "/staff/bookstore/books",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Book,
  },
  {
    key: "shopCategories",
    group: "bookstore",
    href: "/staff/bookstore/categories",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Layers,
  },
  {
    key: "shopTags",
    group: "bookstore",
    href: "/staff/bookstore/tags",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Tags,
  },
  {
    key: "shopWriters",
    group: "bookstore",
    href: "/staff/bookstore/writers",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Feather,
  },
  {
    key: "shopSets",
    group: "bookstore",
    href: "/staff/bookstore/sets",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Boxes,
  },
  {
    key: "shopStorefront",
    group: "bookstore",
    href: "/staff/bookstore/storefront",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Images,
  },
  {
    key: "shopDiscounts",
    group: "bookstore",
    href: "/staff/bookstore/discounts",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Percent,
  },
  {
    key: "shopStock",
    group: "bookstore",
    href: "/staff/bookstore/stock",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Warehouse,
  },
  {
    key: "shopReviews",
    group: "bookstore",
    href: "/staff/bookstore/reviews",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Star,
  },
  {
    key: "shopCustomers",
    group: "bookstore",
    href: "/staff/bookstore/customers",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Contact,
  },
  {
    key: "shopSettings",
    group: "bookstore",
    href: "/staff/bookstore/settings",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Settings,
  },
  {
    key: "shopActivity",
    group: "bookstore",
    href: "/staff/bookstore/activity",
    access: { MASTER_ADMIN: "full" },
    icon: Activity,
  },
  {
    key: "students",
    group: "people",
    href: "/staff/students",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Users,
  },
  { key: "directEnrol", group: "people", href: "/staff/enrol", access: { MASTER_ADMIN: "full" }, icon: UserPlus },
  { key: "instructors", group: "people", href: "/staff/instructors", access: { MASTER_ADMIN: "full" }, icon: UserCheck },
  { key: "admins", group: "people", href: "/staff/admins", access: { MASTER_ADMIN: "full" }, icon: ShieldCheck },
  {
    // Accounting (accounting-plan.md, 4.6) replaces Instructor payments and Offline instructors. The Master Admin only.
    key: "accounting",
    group: "money",
    href: "/staff/accounting",
    access: { MASTER_ADMIN: "full" },
    icon: Calculator,
  },
  {
    key: "finance",
    group: "money",
    href: "/staff/finance",
    access: { MASTER_ADMIN: "full" },
    icon: Landmark,
  },
  {
    key: "paymentRecords",
    group: "money",
    href: "/staff/payment-records",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: FilePenLine,
  },
  {
    key: "payments",
    group: "money",
    href: "/staff/payments",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "read" },
    icon: CreditCard,
  },
  {
    key: "orders",
    group: "money",
    href: "/staff/orders",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "read" },
    icon: Receipt,
  },
  {
    key: "installments",
    group: "money",
    href: "/staff/installments",
    access: { MASTER_ADMIN: "full" },
    icon: CalendarClock,
  },
  {
    key: "staffPay",
    group: "money",
    href: "/staff/pay",
    access: { MASTER_ADMIN: "full" },
    icon: HandCoins,
  },
  {
    key: "admissions",
    group: "offline",
    href: "/staff/admissions",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: FileCheck,
  },
  {
    key: "offlineFees",
    group: "offline",
    href: "/staff/offline-fees",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Banknote,
  },
  {
    key: "offlineBatches",
    group: "offline",
    href: "/staff/offline-batches",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: GraduationCap,
  },
  { key: "audit", group: "admin", href: "/staff/audit", access: { MASTER_ADMIN: "full" }, icon: ScrollText },
  {
    key: "systemStatus",
    group: "admin",
    href: "/staff/system-status",
    access: { MASTER_ADMIN: "full" },
    icon: Activity,
  },
  {
    key: "noticeBoard",
    group: "website",
    href: "/staff/notice-board",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Newspaper,
  },
  {
    key: "blog",
    group: "website",
    href: "/staff/blog",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: PenLine,
  },
  {
    key: "materials",
    group: "website",
    href: "/staff/materials",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: FileText,
  },
  {
    key: "homepageVideo",
    group: "website",
    href: "/staff/homepage-video",
    access: { MASTER_ADMIN: "full" },
    icon: Clapperboard,
  },
  {
    key: "prepTracks",
    group: "website",
    href: "/staff/prep-tracks",
    access: { MASTER_ADMIN: "full" },
    icon: ListChecks,
  },
  {
    key: "successStories",
    group: "website",
    href: "/staff/success-stories",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" },
    icon: Award,
  },
  {
    key: "myPay",
    group: "admin",
    href: "/staff/my-pay",
    access: { SYSTEM_ADMIN: "full", INSTRUCTOR: "full" },
    icon: Wallet,
  },
  {
    key: "account",
    group: "admin",
    href: "/staff/account",
    access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full", INSTRUCTOR: "full" },
    icon: UserCog,
  },
];

/** The items a role sees, in order. Items the role may not open are absent, not disabled. Sub-items the role may not open are removed too. */
export function staffNavFor(role: Role | null | undefined): StaffNavItem[] {
  if (!role || role === "STUDENT") {
    return [];
  }
  // The bookstore group shows only while its switch is on.
  return STAFF_NAV.filter((item) => Boolean(item.access[role]) && (shopEnabled || item.group !== "bookstore")).map((item) => {
    const children = item.children?.filter((child) => Boolean((child.access ?? item.access)[role]));
    const labelKey = item.roleLabels?.[role] ?? item.key;
    return { ...item, children: children?.length ? children : undefined, labelKey };
  });
}

/** The items grouped for the sidebar. A group the role cannot see at all is left out. */
export function groupStaffNav(items: StaffNavItem[]): { group: StaffNavGroup; items: StaffNavItem[] }[] {
  return STAFF_NAV_GROUP_ORDER.map((group) => ({
    group,
    items: items.filter((item) => item.group === group),
  })).filter((section) => section.items.length > 0);
}

/**
 * The item and sub-item for a path. A sub-item wins when its page is exactly this path. Otherwise the
 * item whose route is the longest match wins; the dashboard matches only the exact path. Returns
 * `null` when no item matches.
 */
export function activeNavFor(pathname: string, items: StaffNavItem[]): { key: StaffNavKey; child?: StaffNavChild["key"] } | null {
  for (const item of items) {
    const child = item.children?.find((candidate) => candidate.href === pathname);
    if (child) {
      return { key: item.key, child: child.key };
    }
  }
  let best: StaffNavItem | null = null;
  for (const item of items) {
    const matches = item.href === "/staff" || item.key === "shopOverview" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (!best || item.href.length > best.href.length)) {
      best = item;
    }
  }
  return best ? { key: best.key } : null;
}

/** The accordion item to open for a path: the active item when it has sub-items, otherwise none. */
export function openNavFor(pathname: string, items: StaffNavItem[]): StaffNavKey | null {
  const active = activeNavFor(pathname, items);
  const item = active ? items.find((candidate) => candidate.key === active.key) : undefined;
  return item?.children?.length ? item.key : null;
}

/** The key the sidebar remembers its collapsed state under, in this browser. */
export const NAV_COLLAPSED_KEY = "cc-staff-nav-collapsed";

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Some browsers throw on access when storage is blocked.
    return null;
  }
}

/** Whether the sidebar was left collapsed. Blocked or broken storage reads as expanded. */
export function readNavCollapsed(storage: Pick<Storage, "getItem"> | null = browserStorage()): boolean {
  try {
    return storage?.getItem(NAV_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Remembers the sidebar state. Blocked or full storage is ignored: the choice then lasts for this page only. */
export function writeNavCollapsed(collapsed: boolean, storage: Pick<Storage, "setItem"> | null = browserStorage()): void {
  try {
    storage?.setItem(NAV_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Nothing to do: the sidebar still works for this visit.
  }
}

const navListeners = new Set<() => void>();
/** The choice made on this page. It wins over storage, so the toggle still works when storage is blocked. */
let navMemory: boolean | null = null;

/** For `useSyncExternalStore`: the sidebar re-reads its state when the person toggles it. */
export function subscribeNavCollapsed(listener: () => void): () => void {
  navListeners.add(listener);
  return () => {
    navListeners.delete(listener);
  };
}

/** The sidebar state now: the choice made on this page, else the one stored in this browser. */
export function currentNavCollapsed(): boolean {
  return navMemory ?? readNavCollapsed();
}

/** Sets the sidebar state, remembers it in this browser, and tells the sidebar to re-read it. */
export function setNavCollapsed(collapsed: boolean): void {
  navMemory = collapsed;
  writeNavCollapsed(collapsed);
  navListeners.forEach((listener) => listener());
}
