"use client";

/**
 * Staff bookstore reads and writes for the overview, orders, customers and settings (contracts 3.5 and 3.7). The shapes shared
 * with the public pages are in `types.ts`; the ones only these pages use are here.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shopRequest } from "@/lib/api/shop/client";
import { shopKeys } from "@/lib/api/shop/keys";
import type {
  CodBlock,
  Courier,
  CustomerDetail,
  CustomerRow,
  DeletePreview,
  Overview,
  OrderAction,
  OrderStatus,
  ReturnInput,
  ShopSettings,
  StaffOrder,
  StaffOrderRow,
  StaffSection,
} from "@/lib/api/shop/types";

/** The status tabs of the orders list: every order status, and the orders that need a step now. */
export type OrderTab = OrderStatus | "NEEDS_ACTION";

export type StaffOrderPage = {
  items: StaffOrderRow[];
  total: number;
  page: number;
  hasMore: boolean;
  counts: Partial<Record<OrderTab, number>>;
};

export type StaffOrderFilters = {
  status?: string;
  payment?: string;
  delivery?: string;
  courier?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
};

export type BulkOrderInput = { ids: string[]; action: "PACK" | "SHIP"; courierId?: string };
export type BulkOrderResult = { changed: number; refused: { id: string; key: string }[] };

export type CustomerPage = { items: CustomerRow[]; total: number; page: number; hasMore: boolean };

/** A courier create or update (ShopCourierInput). */
export type CourierInput = { name: string; trackingUrl?: string | null; active: boolean; position: number };

export type CodBlockInput = { userId?: string; phone?: string; reason: string };

/** The settings body. Every field is sent: a missing one reads as the Java default, not the value on screen. */
export type ShopSettingsInput = ShopSettings;

/** Query string from the filters that have a value. */
export function queryString(params: Record<string, string | number | undefined | null | boolean>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

/* ---------- overview ---------- */

export function useStaffOverview() {
  return useQuery({
    queryKey: shopKeys.staffArea("overview"),
    queryFn: () => shopRequest<Overview>("/api/v1/staff/shop/overview"),
    refetchOnWindowFocus: true,
  });
}

/* ---------- orders ---------- */

export function useStaffOrders(filters: StaffOrderFilters) {
  const qs = queryString({ ...filters });
  return useQuery({
    queryKey: shopKeys.staffList("orders", qs),
    queryFn: () => shopRequest<StaffOrderPage>(`/api/v1/staff/shop/orders${qs}`),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
}

export function useStaffOrder(id: string) {
  return useQuery({
    queryKey: shopKeys.staffItem("orders", id),
    queryFn: () => shopRequest<StaffOrder>(`/api/v1/staff/shop/orders/${id}`),
    enabled: Boolean(id),
  });
}

/** Refreshes what an order write changes: the order, the lists, the overview and the buyer's page. */
function useOrderWriteInvalidation() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("orders") }),
      queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("overview") }),
      queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("customers") }),
    ]);
}

/** One staff step on one order. The answer is the order as it is now. */
export function useOrderAction(id: string) {
  const refresh = useOrderWriteInvalidation();
  return useMutation({
    mutationFn: (action: OrderAction) =>
      shopRequest<StaffOrder>(`/api/v1/staff/shop/orders/${id}/action`, { method: "POST", body: action }),
    onSuccess: () => refresh(),
  });
}

/** Packs or ships many orders. The refused ones come back with their reason keys. */
export function useBulkOrders() {
  const refresh = useOrderWriteInvalidation();
  return useMutation({
    mutationFn: (input: BulkOrderInput) =>
      shopRequest<BulkOrderResult>("/api/v1/staff/shop/orders/bulk", { method: "POST", body: input }),
    onSuccess: () => refresh(),
  });
}

/* ---------- returns, reversed payments and deletes (client round, contracts 3.6) ---------- */

/** Master Admin only: what a delete would take out of stock. Asked only while the delete dialog is open. */
export function useOrderDeletePreview(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...shopKeys.staffItem("orders", id), "delete-preview"] as const,
    queryFn: () => shopRequest<DeletePreview>(`/api/v1/staff/shop/orders/${id}/delete-preview`),
    enabled: enabled && Boolean(id),
    // The preview must show the copies as they are now, so it is never reused from an earlier open.
    staleTime: 0,
  });
}

/** Master Admin only. Removes the order; the answer is nothing (204). `restock` puts the copies still out back in stock. */
export function useDeleteOrder() {
  const queryClient = useQueryClient();
  const refresh = useOrderWriteInvalidation();
  return useMutation({
    mutationFn: ({ id, restock }: { id: string; restock: boolean }) =>
      shopRequest<void>(`/api/v1/staff/shop/orders/${id}?restock=${restock ? "true" : "false"}`, { method: "DELETE" }),
    onSuccess: (_result, { id }) => {
      queryClient.removeQueries({ queryKey: shopKeys.staffItem("orders", id) });
      return refresh();
    },
  });
}

/** Records a return and/or a refund on an order. The answer is the order as it is now. */
export function useOrderReturn() {
  const queryClient = useQueryClient();
  const refresh = useOrderWriteInvalidation();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReturnInput }) =>
      shopRequest<StaffOrder>(`/api/v1/staff/shop/orders/${id}/returns`, { method: "POST", body: input }),
    onSuccess: (order, { id }) => {
      queryClient.setQueryData(shopKeys.staffItem("orders", id), order);
      return refresh();
    },
  });
}

/** Master Admin only: marks every paid online payment of the order as reversed. `note` is required by the API. */
export function useReversePayment() {
  const queryClient = useQueryClient();
  const refresh = useOrderWriteInvalidation();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      shopRequest<StaffOrder>(`/api/v1/staff/shop/orders/${id}/reverse-payment`, { method: "POST", body: { note } }),
    onSuccess: (order, { id }) => {
      queryClient.setQueryData(shopKeys.staffItem("orders", id), order);
      return refresh();
    },
  });
}

/* ---------- customers and COD blocks ---------- */

export function useStaffCustomers(params: { q?: string; page?: number }) {
  const qs = queryString({ ...params });
  return useQuery({
    queryKey: shopKeys.staffList("customers", qs),
    queryFn: () => shopRequest<CustomerPage>(`/api/v1/staff/shop/customers${qs}`),
    placeholderData: keepPreviousData,
  });
}

export function useStaffCustomer(userId: string) {
  return useQuery({
    queryKey: shopKeys.staffItem("customers", userId),
    queryFn: () => shopRequest<CustomerDetail>(`/api/v1/staff/shop/customers/${userId}`),
    enabled: Boolean(userId),
  });
}

export function useCodBlocks() {
  return useQuery({
    queryKey: shopKeys.staffList("cod-blocks"),
    queryFn: () => shopRequest<CodBlock[]>("/api/v1/staff/shop/cod-blocks"),
  });
}

/** Master Admin only. A block on an account, a phone, or both. */
export function useCreateCodBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CodBlockInput) =>
      shopRequest<CodBlock>("/api/v1/staff/shop/cod-blocks", { method: "POST", body: input }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("customers") }),
        queryClient.invalidateQueries({ queryKey: shopKeys.staffList("cod-blocks") }),
        queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("orders") }),
      ]),
  });
}

/** Master Admin only. Takes a block off. */
export function useDeleteCodBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => shopRequest<void>(`/api/v1/staff/shop/cod-blocks/${id}`, { method: "DELETE" }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("customers") }),
        queryClient.invalidateQueries({ queryKey: shopKeys.staffList("cod-blocks") }),
        queryClient.invalidateQueries({ queryKey: shopKeys.staffArea("orders") }),
      ]),
  });
}

/* ---------- couriers and settings ---------- */

export function useCouriers() {
  return useQuery({
    queryKey: shopKeys.staffList("couriers"),
    queryFn: () => shopRequest<Courier[]>("/api/v1/staff/shop/couriers"),
  });
}

/** Master Admin only: add (no id) or edit a courier. Deactivating is an edit with `active: false`. */
export function useSaveCourier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: CourierInput }) =>
      id
        ? shopRequest<Courier>(`/api/v1/staff/shop/couriers/${id}`, { method: "PUT", body: input })
        : shopRequest<Courier>("/api/v1/staff/shop/couriers", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shopKeys.staffList("couriers") }),
  });
}

/** The storefront sections, for the homepage row's choice (read only here; the storefront page edits them). */
export function useStaffSections() {
  return useQuery({
    queryKey: shopKeys.staffList("sections"),
    queryFn: () => shopRequest<StaffSection[]>("/api/v1/staff/shop/sections"),
  });
}

export function useShopSettings() {
  return useQuery({
    queryKey: shopKeys.staffArea("settings"),
    queryFn: () => shopRequest<ShopSettings>("/api/v1/staff/shop/settings"),
  });
}

/** Master Admin only. The answer is the saved settings. */
export function useSaveShopSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ShopSettingsInput) =>
      shopRequest<ShopSettings>("/api/v1/staff/shop/settings", { method: "PUT", body: input }),
    onSuccess: (saved) => {
      queryClient.setQueryData(shopKeys.staffArea("settings"), saved);
    },
  });
}
