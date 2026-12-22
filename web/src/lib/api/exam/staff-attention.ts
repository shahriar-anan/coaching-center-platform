"use client";

/**
 * What needs the signed-in staff member's attention, as one number per sidebar item. Each number is asked for only by the roles
 * that act on it, so a role never calls a route it may not read. The queries sit under `staffHome`, so a marking change, a
 * publish or an order decision refreshes them, and they refresh on their own every half minute.
 *
 * `useAttentionParts` says what each number is made of (one line per part), for the sidebar popovers and the "Needs your
 * attention" strip. Zero parts are left out.
 */

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { staffHomeKeys, type ParticipationSummary } from "@/lib/api/exam/staff-home";
import type { StaffNavKey } from "@/components/shell/staff-nav";
import type { PageResponse, Role } from "@/lib/api/exam/types";
import { useShopAttention } from "@/lib/api/shop/attention";
import type { ShopAttention } from "@/lib/api/shop/types";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { shopEnabled } from "@/lib/config";

export type AttentionCounts = Partial<Record<StaffNavKey, number>>;

/** One part of a count: its sentence, how many, and the page it opens. No `href` = no link (the page itself, or nothing to open). */
export type AttentionPart = { label: string; count: number; href?: string };
export type AttentionParts = Partial<Record<StaffNavKey, AttentionPart[]>>;

const REFRESH_MS = 30_000;

/** Retake requests waiting for the Master Admin or the System Admin to decide. The list holds pending requests only. */
export const pendingRetakesKey = ["staffHome", "pendingRetakeRequests"] as const;

/** The bookstore's pages the parts link to, with the filters they open. */
export const BOOKSTORE_ORDERS_HREF = "/staff/bookstore/orders";
export const BOOKSTORE_STOCK_HREF = "/staff/bookstore/stock";
export const BOOKSTORE_REVIEWS_HREF = "/staff/bookstore/reviews";

/** The counts that already existed before the bookstore's, and the sentence each one reads with (`common.staffNav`). */
const EXISTING_KEYS = ["exams", "reviews", "submissions", "participation", "retakeRequests", "orders", "payments", "admissions", "offlineFees"] as const;

/** Bookstore counts are for the Master Admin and the System Admin, and only while the bookstore is on. */
function bookstoreFor(role: Role | null | undefined): boolean {
  return (role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN") && shopEnabled;
}

export function useStaffAttention(role: Role | null | undefined): AttentionCounts {
  const marker = role === "MASTER_ADMIN" || role === "INSTRUCTOR";
  const decider = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const master = role === "MASTER_ADMIN";
  const shopOn = bookstoreFor(role);

  // Papers to mark, and results ready to publish. The API limits the counts to the papers this role can see.
  const summary = useQuery({
    queryKey: staffHomeKeys.summary,
    queryFn: () => apiRequest<ParticipationSummary>("/api/v1/live-exam-participation/summary"),
    enabled: marker,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const retakes = useQuery({
    queryKey: pendingRetakesKey,
    queryFn: async () => (await apiRequest<unknown[]>("/api/v1/retake-requests?status=PENDING")).length,
    enabled: decider,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  // Orders still open at the gateway, which the Master Admin confirms or rejects.
  const orders = useQuery({
    queryKey: staffHomeKeys.openOrders,
    queryFn: async () => (await apiRequest<PageResponse<unknown>>("/api/v1/live-exam-orders?status=INITIATED&size=1")).totalElements,
    enabled: master,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const shop = useShopAttention(shopOn);

  return {
    submissions: marker ? (summary.data?.awaitingMarking ?? 0) : 0,
    participation: master ? (summary.data?.draftsAwaitingPublish ?? 0) : 0,
    retakeRequests: decider ? (retakes.data ?? 0) : 0,
    orders: master ? (orders.data ?? 0) : 0,
    payments: master ? (orders.data ?? 0) : 0,
    shopOrders: shopOn ? shopOrderCount(shop.data) : 0,
    shopStock: shopOn ? (shop.data?.outOfStock ?? 0) + (shop.data?.lowStock ?? 0) : 0,
    shopReviews: shopOn ? (shop.data?.reviewsPending ?? 0) : 0,
  };
}

/** New orders to confirm, to pack, to ship, and refunds to record. Shipped and ready-for-pickup orders are not in it. */
function shopOrderCount(shop: ShopAttention | undefined): number {
  if (!shop) return 0;
  return shop.toConfirm + shop.toPack + shop.toShip + shop.refundsDue;
}

/** Turns a message key and a count into its sentence. */
export type AttentionSay = (key: string, count: number) => string;

/**
 * The parts of every count. The bookstore's counts come from `shop` (undefined while it is not asked for); the others from
 * `counts`. `say` writes each sentence. A part with a count of zero is left out, and so is an item with no parts.
 */
export function buildAttentionParts(counts: AttentionCounts, shop: ShopAttention | undefined, say: AttentionSay): AttentionParts {
  const parts: AttentionParts = {};
  const add = (key: StaffNavKey, part: AttentionPart) => {
    if (part.count <= 0) return;
    parts[key] = [...(parts[key] ?? []), part];
  };
  const part = (key: string, count: number, href?: string): AttentionPart => ({ label: say(key, count), count, href });

  if (shop) {
    add("shopOrders", part("staffAttention.shopOrders.toConfirm", shop.toConfirm, `${BOOKSTORE_ORDERS_HREF}?status=PLACED`));
    add("shopOrders", part("staffAttention.shopOrders.toConfirmByPhone", shop.toConfirmByPhone, `${BOOKSTORE_ORDERS_HREF}?status=PLACED`));
    add("shopOrders", part("staffAttention.shopOrders.toPack", shop.toPack, `${BOOKSTORE_ORDERS_HREF}?status=CONFIRMED`));
    add("shopOrders", part("staffAttention.shopOrders.toShip", shop.toShip, `${BOOKSTORE_ORDERS_HREF}?status=PACKED`));
    add("shopOrders", part("staffAttention.shopOrders.refunds", shop.refundsDue));
    add("shopStock", part("staffAttention.shopStock.outOfStock", shop.outOfStock, `${BOOKSTORE_STOCK_HREF}?stock=OUT`));
    add("shopStock", part("staffAttention.shopStock.lowStock", shop.lowStock, `${BOOKSTORE_STOCK_HREF}?stock=LOW`));
    add("shopReviews", part("staffAttention.shopReviews.pending", shop.reviewsPending, BOOKSTORE_REVIEWS_HREF));
  }

  for (const key of EXISTING_KEYS) {
    const count = counts[key] ?? 0;
    const sentence = key === "exams" ? "common.staffNav.pendingChanges" : key === "reviews" ? "common.staffNav.pendingReviews" : `common.staffNav.waiting.${key}`;
    add(key, { label: say(sentence, count), count });
  }
  return parts;
}

/**
 * The parts of each count, for the signed-in role. `counts` is the map the sidebar shows (the exams and reviews counts are
 * passed in by the shell, as the sidebar reads them).
 */
export function useAttentionParts(role: Role | null | undefined, counts: AttentionCounts): AttentionParts {
  const { t } = useLocale();
  const { formatNumber } = useFormat();
  const shop = useShopAttention(bookstoreFor(role));
  // A count of one uses the singular sentence where the bookstore message has one (see staffAttention.ts).
  const say: AttentionSay = (key, count) => {
    const oneKey = key.startsWith("staffAttention.") && count === 1 ? `${key}One` : key;
    return t(oneKey, { count: formatNumber(count) });
  };
  return buildAttentionParts(counts, bookstoreFor(role) ? shop.data : undefined, say);
}
