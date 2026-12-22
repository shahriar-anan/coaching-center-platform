"use client";

/** Offline book sales: the staff calls (docs/staff-library/PLAN.md 3.3). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { shopKeys } from "@/lib/api/shop/keys";
import type {
  DeletePreview,
  OfflineCourier,
  OfflineDiscountInput,
  OfflineSaleStatus,
  ReturnInput,
  ReturnView,
} from "@/lib/api/shop/types";

const base = "/api/v1/staff/shop/offline-sales";

/** Sales per page on the list. */
const PAGE_SIZE = 50;

export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "CARD" | "OTHER";
export const PAYMENT_METHODS: readonly PaymentMethod[] = ["CASH", "BKASH", "NAGAD", "CARD", "OTHER"];
export type OfflineLineInput = { bookId?: string; setId?: string; qty: number; unitPrice: number };
export type OfflineSaleInput = {
  soldOn: string;
  buyerName?: string;
  buyerPhone?: string;
  paymentMethod: PaymentMethod;
  note?: string;
  lines: OfflineLineInput[];
  saleDiscount?: OfflineDiscountInput | null;
  courier?: {
    name: string;
    phone: string;
    district: string;
    area?: string;
    addressLine: string;
    courierId?: string | null;
    collectAmount: number;
  } | null;
};
export type OfflineLine = {
  id: string;
  bookId: string | null;
  setId: string | null;
  title: string;
  qty: number;
  unitPrice: number;
  listPrice: number;
  lineTotal: number;
  returnedQty: number;
};
export type OfflineSale = {
  id: string;
  saleCode: string;
  soldOn: string;
  buyerName: string | null;
  buyerPhone: string | null;
  paymentMethod: PaymentMethod;
  note: string | null;
  listTotal: number;
  total: number;
  itemCount: number;
  createdById: string;
  createdByName: string | null;
  createdAt: string;
  voidedAt: string | null;
  voidedByName: string | null;
  voidReason: string | null;
  lines: OfflineLine[];
  subtotal: number;
  saleDiscount: number;
  saleDiscountPercent?: number | null;
  courier?: OfflineCourier | null;
  status: OfflineSaleStatus;
  returns: ReturnView[];
  refunded: number;
};
export type OfflineSaleRow = {
  id: string;
  saleCode: string;
  soldOn: string;
  buyerName: string | null;
  paymentMethod: PaymentMethod;
  total: number;
  itemCount: number;
  createdByName: string | null;
  voided: boolean;
  status: OfflineSaleStatus;
};
export type OfflineTotals = { count: number; amount: number; byMethod: Record<PaymentMethod, number> };
export type OfflineSalePage = { items: OfflineSaleRow[]; page: number; size: number; total: number; totals: OfflineTotals };
export type CashRow = { soldOn: string; staffId: string; staffName: string | null; paymentMethod: PaymentMethod; count: number; amount: number };
export type OfflinePrice = { bookId: string | null; setId: string | null; title: string; listPrice: number; stockQty: number | null; counted: boolean };
export type StaffName = { id: string; name: string };
export type OfflineFilter = {
  from?: string;
  to?: string;
  method?: PaymentMethod | "";
  staff?: string;
  q?: string;
  status?: "ALL" | "ACTIVE" | "VOID";
};

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "" || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** The shop's sales changed: refresh the staff lists and the public pages together. */
function useShopWrite<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: shopKeys.all }),
  });
}

/** One page of the sales list, with the filters and the totals of the filtered sales. */
export function useOfflineSales(filter: OfflineFilter, page: number) {
  const qs = query({ ...filter, page, size: PAGE_SIZE });
  return useQuery({
    queryKey: shopKeys.staffList("offline-sales", qs),
    queryFn: ({ signal }) => apiRequest<OfflineSalePage>(`${base}${qs}`, { signal }),
  });
}

/** One sale with its lines. */
export function useOfflineSale(id: string) {
  return useQuery({
    queryKey: shopKeys.staffList("offline-sale", id),
    queryFn: ({ signal }) => apiRequest<OfflineSale>(`${base}/${id}`, { signal }),
  });
}

/** The cash taken per day, staff member and payment method, for the dates given. Waits until both dates are set. */
export function useCashSummary(from: string, to: string) {
  const qs = query({ from, to });
  return useQuery({
    queryKey: shopKeys.staffList("offline-cash", from + ":" + to),
    enabled: Boolean(from && to),
    queryFn: ({ signal }) => apiRequest<CashRow[]>(`${base}/cash-summary${qs}`, { signal }),
  });
}

/** The staff members who can be picked in the staff filter. */
export function useOfflineStaff() {
  return useQuery({
    queryKey: shopKeys.staffList("offline-staff"),
    queryFn: ({ signal }) => apiRequest<StaffName[]>(`${base}/staff`, { signal }),
  });
}

/** The price a book or set sells at now, and its stock count. Called when a line is added, not kept in a cache. */
export async function fetchOfflinePrice(item: { bookId?: string; setId?: string }): Promise<OfflinePrice> {
  return apiRequest<OfflinePrice>(`${base}/price${query({ bookId: item.bookId, setId: item.setId })}`);
}

/** Records a sale at the counter. */
export function useCreateOfflineSale() {
  return useShopWrite((input: OfflineSaleInput) => apiRequest<OfflineSale>(base, { method: "POST", body: input }));
}

/** Voids a sale with a reason. The copies go back to the stock. */
export function useVoidOfflineSale() {
  return useShopWrite((input: { id: string; reason: string }) =>
    apiRequest<OfflineSale>(`${base}/${input.id}/void`, { method: "POST", body: { reason: input.reason } }),
  );
}

/** What a delete would remove: the code and the copies still out, for the delete dialog. Waits until enabled. */
export function useOfflineDeletePreview(id: string, enabled: boolean) {
  return useQuery({
    queryKey: shopKeys.staffItem("offline-delete-preview", id),
    enabled: enabled && Boolean(id),
    queryFn: ({ signal }) => apiRequest<DeletePreview>(`${base}/${id}/delete-preview`, { signal }),
  });
}

/** Deletes a sale for good (Master Admin only). `restock` puts the copies still out back in stock. */
export function useDeleteOfflineSale() {
  return useShopWrite((input: { id: string; restock: boolean }) =>
    apiRequest<void>(`${base}/${input.id}?restock=${input.restock ? "true" : "false"}`, { method: "DELETE" }),
  );
}

/** Records copies coming back and/or a refund on a sale. Answers the sale as it now is. */
export function useOfflineReturn() {
  return useShopWrite((input: { id: string; body: ReturnInput }) =>
    apiRequest<OfflineSale>(`${base}/${input.id}/returns`, { method: "POST", body: input.body }),
  );
}

/** The sales that match the list filters, as a CSV download path. */
export function offlineCsvPath(filter: OfflineFilter): string {
  return `/api/v1/staff/shop/offline-sales.csv${query({ ...filter })}`;
}

/** A sale's receipt, as a PDF path. */
export function offlineReceiptPath(id: string): string {
  return `${base}/${id}/receipt.pdf`;
}

/** Today's date in Dhaka as YYYY-MM-DD. */
export function todayInDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}
