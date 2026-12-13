import type { BookFilter } from "@/lib/api/shop/admin-catalog";

/** Staff book list page size (contracts section 1). */
export const BOOK_PAGE_SIZE = 50;

const STATUSES = ["", "DRAFT", "PUBLISHED", "HIDDEN"] as const;
const STOCKS = ["", "LOW", "OUT", "COUNTED", "MANUAL"] as const;

/** The list's filters, read from the address so a link or Back keeps them. Unknown values fall back to "all". */
export function readBookFilter(params: { get(name: string): string | null }): BookFilter {
  const status = params.get("status") ?? "";
  const stock = params.get("stock") ?? "";
  const page = Number.parseInt(params.get("page") ?? "0", 10);
  return {
    q: params.get("q") ?? "",
    category: params.get("category") ?? "",
    status: (STATUSES as readonly string[]).includes(status) ? (status as BookFilter["status"]) : "",
    stock: (STOCKS as readonly string[]).includes(stock) ? (stock as BookFilter["stock"]) : "",
    sale: params.get("sale") === "1",
    page: Number.isFinite(page) && page > 0 ? page : 0,
  };
}

/** The address for a filter. Empty values and the first page are left out. */
export function writeBookFilter(filter: BookFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.q.trim()) params.set("q", filter.q.trim());
  if (filter.category) params.set("category", filter.category);
  if (filter.status) params.set("status", filter.status);
  if (filter.stock) params.set("stock", filter.stock);
  if (filter.sale) params.set("sale", "1");
  if (filter.page > 0) params.set("page", String(filter.page));
  return params;
}

export function hasBookFilter(filter: BookFilter): boolean {
  return Boolean(filter.q.trim() || filter.category || filter.status || filter.stock || filter.sale);
}
