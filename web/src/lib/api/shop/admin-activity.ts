"use client";

/** Library activity and book facts (docs/staff-library/PLAN.md 4.4). */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { shopKeys } from "@/lib/api/shop/keys";

const base = "/api/v1/staff/shop";

/** The item types of the activity filter, in filter order. The API has the same list. */
export type ActivityType = "BOOKS" | "STOCK" | "SETS" | "ORDERS" | "OFFLINE" | "PRICES" | "CATALOG" | "STOREFRONT" | "REVIEWS" | "SETTINGS";

export const ACTIVITY_TYPES: readonly ActivityType[] = [
  "BOOKS",
  "STOCK",
  "SETS",
  "ORDERS",
  "OFFLINE",
  "PRICES",
  "CATALOG",
  "STOREFRONT",
  "REVIEWS",
  "SETTINGS",
];

export type ActivityRow = {
  id: string;
  at: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  entityLabel: string | null;
};

export type ActivityPage = { items: ActivityRow[]; page: number; size: number; total: number };

export type BookFacts = { lastChangedAt: string | null; lastChangedByName: string | null; soldOnline: number; soldOffline: number };

export type ActivityFilter = { from?: string; to?: string; staff?: string; type?: ActivityType | "" };

export type ActivityStaff = { id: string; name: string };

const PAGE_SIZE = 50;

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "" || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** One page of the bookstore changes, newest first. Empty filters are left out of the request. */
export function useShopActivity(filter: ActivityFilter, page: number) {
  const search = query({ from: filter.from, to: filter.to, staff: filter.staff, type: filter.type, page, size: PAGE_SIZE });
  return useQuery({
    queryKey: shopKeys.staffList("activity", search),
    queryFn: ({ signal }) => apiRequest<ActivityPage>(`${base}/activity${search}`, { signal }),
  });
}

/** The Master and System Admins, for the staff filter. */
export function useActivityStaff() {
  return useQuery({
    queryKey: shopKeys.staffList("activity-staff"),
    queryFn: ({ signal }) => apiRequest<ActivityStaff[]>(`${base}/activity/staff`, { signal }),
  });
}

/** The last change and the copies sold of one book, for its editor. Pass undefined (or "new") to skip the call. */
export function useBookFacts(bookId: string | undefined) {
  return useQuery({
    queryKey: shopKeys.staffList("book-facts", bookId ?? ""),
    enabled: Boolean(bookId) && bookId !== "new",
    queryFn: ({ signal }) => apiRequest<BookFacts>(`${base}/books/${bookId}/facts`, { signal }),
  });
}
