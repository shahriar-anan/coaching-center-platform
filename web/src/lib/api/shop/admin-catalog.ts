"use client";

/**
 * The staff catalogue, storefront, discount, stock and review calls (contracts 3.3, 3.4, 3.6, plus the settings read of 3.7).
 * Every write refreshes the whole bookstore, so the public pages and the staff lists agree after a save.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBlob, apiFile, apiRequest, apiUpload } from "@/lib/api/client";
import { shopKeys } from "@/lib/api/shop/keys";
import type {
  AlertWaiting,
  BookInput,
  BookStatus,
  Discount,
  DiscountScope,
  ImportPreview,
  SearchMiss,
  ShopHome,
  ShopSettings,
  StaffBanner,
  StaffBook,
  StaffBookRow,
  StaffCategory,
  StaffReview,
  StaffSection,
  StaffSet,
  StaffWriter,
  StockMove,
  BulkInput,
  SectionKind,
} from "@/lib/api/shop/types";

const base = "/api/v1/staff/shop";

/** A server page of staff rows (50 a page). */
export type StaffPageOf<T> = { items: T[]; total: number; page: number; hasMore: boolean };

export type TaxonomyKind = "categories" | "tags";

export type SectionInput = {
  kind: SectionKind;
  titleEn: string;
  titleBn: string;
  targetId: string | null;
  bookIds: string[];
  maxItems: number;
  visible: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

export type BannerInput = {
  titleEn: string;
  titleBn: string;
  subtitleEn: string | null;
  subtitleBn: string | null;
  linkUrl: string | null;
  visible: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

export type SetInput = {
  titleEn: string;
  titleBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  price: number;
  bookIds: string[];
};

export type DiscountInput = {
  title: string;
  kind: "PERCENT" | "FIXED";
  value: number;
  scope: DiscountScope;
  targetId: string | null;
  bookIds: string[];
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
};

export type BookFilter = {
  q: string;
  category: string;
  status: "" | BookStatus;
  stock: "" | "LOW" | "OUT" | "COUNTED" | "MANUAL";
  sale: boolean;
  page: number;
};

export type StockReason = "RECEIVED" | "DAMAGED" | "CORRECTION" | "LOST";

export type ReviewFilter = { status: "" | "PENDING" | "APPROVED" | "HIDDEN"; bookId: string; page: number };

export type ReviewAction =
  | { id: string; action: "approve" | "hide" }
  | { id: string; action: "feature"; featured: boolean }
  | { id: string; action: "delete" };

export type BookImageAction =
  | { kind: "add"; id: string; file: File }
  | { kind: "remove"; id: string; imageId: string }
  | { kind: "order"; id: string; ids: string[] };

/** The shop's catalogue data changed: refresh the staff lists and the public pages together. */
function useShopWrite<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: shopKeys.all }),
  });
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "" || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

// ---------------------------------------------------------------------------------------------- categories, tags, writers

export function useStaffTaxonomy(kind: TaxonomyKind) {
  return useQuery({
    queryKey: shopKeys.staffList(kind),
    queryFn: ({ signal }) => apiRequest<StaffCategory[]>(`${base}/${kind}`, { signal }),
  });
}

export function useSaveTaxonomy() {
  return useShopWrite((input: { kind: TaxonomyKind; id?: string; titleEn: string; titleBn: string }) => {
    const body = { titleEn: input.titleEn, titleBn: input.titleBn };
    return input.id
      ? apiRequest<StaffCategory>(`${base}/${input.kind}/${input.id}`, { method: "PUT", body })
      : apiRequest<StaffCategory>(`${base}/${input.kind}`, { method: "POST", body });
  });
}

export function useDeleteTaxonomy() {
  return useShopWrite((input: { kind: TaxonomyKind; id: string }) =>
    apiRequest<void>(`${base}/${input.kind}/${input.id}`, { method: "DELETE" }),
  );
}

export function useOrderTaxonomy() {
  return useShopWrite((input: { kind: TaxonomyKind; ids: string[] }) =>
    apiRequest<StaffCategory[]>(`${base}/${input.kind}/order`, { method: "POST", body: { ids: input.ids } }),
  );
}

export function useStaffWriters(q: string) {
  return useQuery({
    queryKey: shopKeys.staffList("writers", q),
    queryFn: ({ signal }) => apiRequest<StaffWriter[]>(`${base}/writers${query({ q })}`, { signal }),
  });
}

export type WriterInput = { nameEn: string; nameBn: string; aboutEn: string | null; aboutBn: string | null };

export function useSaveWriter() {
  return useShopWrite((input: WriterInput & { id?: string }) => {
    const { id, ...body } = input;
    return id
      ? apiRequest<StaffWriter>(`${base}/writers/${id}`, { method: "PUT", body })
      : apiRequest<StaffWriter>(`${base}/writers`, { method: "POST", body });
  });
}

export function useDeleteWriter() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/writers/${id}`, { method: "DELETE" }));
}

/** Publisher names already in use, for suggestions. */
export function usePublishers(q: string) {
  return useQuery({
    queryKey: shopKeys.staffList("publishers", q),
    queryFn: ({ signal }) => apiRequest<string[]>(`${base}/publishers${query({ q })}`, { signal }),
  });
}

// ---------------------------------------------------------------------------------------------------------------- books

export function bookFilterQuery(filter: BookFilter): string {
  return query({
    q: filter.q.trim(),
    category: filter.category,
    status: filter.status,
    stock: filter.stock,
    sale: filter.sale,
    page: filter.page,
  });
}

export function useStaffBooks(filter: BookFilter) {
  const search = bookFilterQuery(filter);
  return useQuery({
    queryKey: shopKeys.staffList("books", search),
    queryFn: ({ signal }) => apiRequest<StaffPageOf<StaffBookRow>>(`${base}/books${search}`, { signal }),
  });
}

/** One book for the editor. Pass undefined (or "new") to skip the call. */
export function useStaffBook(id: string | undefined) {
  const live = Boolean(id) && id !== "new";
  return useQuery({
    queryKey: shopKeys.staffItem("books", id ?? ""),
    enabled: live,
    queryFn: ({ signal }) => apiRequest<StaffBook>(`${base}/books/${id}`, { signal }),
  });
}

export function useSaveBook() {
  return useShopWrite((input: { id?: string; book: BookInput }) =>
    input.id
      ? apiRequest<StaffBook>(`${base}/books/${input.id}`, { method: "PUT", body: input.book })
      : apiRequest<StaffBook>(`${base}/books`, { method: "POST", body: input.book }),
  );
}

export function useBookState() {
  return useShopWrite((input: { id: string; action: "publish" | "hide" }) =>
    apiRequest<StaffBook>(`${base}/books/${input.id}/${input.action}`, { method: "POST" }),
  );
}

export function useDeleteBook() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/books/${id}`, { method: "DELETE" }));
}

export function useDuplicateBook() {
  return useShopWrite((id: string) => apiRequest<StaffBook>(`${base}/books/${id}/duplicate`, { method: "POST" }));
}

export function useBookCover() {
  return useShopWrite((input: { id: string; file: File | null }) => {
    if (input.file) {
      const form = new FormData();
      form.append("file", input.file);
      return apiUpload<StaffBook>(`${base}/books/${input.id}/cover`, form, { method: "PUT" });
    }
    return apiRequest<StaffBook>(`${base}/books/${input.id}/cover`, { method: "DELETE" });
  });
}

export function useBookImages() {
  return useShopWrite((input: BookImageAction) => {
    if (input.kind === "add") {
      const form = new FormData();
      form.append("file", input.file);
      return apiUpload<StaffBook>(`${base}/books/${input.id}/images`, form, { method: "POST" });
    }
    if (input.kind === "remove") {
      return apiRequest<StaffBook>(`${base}/books/${input.id}/images/${input.imageId}`, { method: "DELETE" });
    }
    return apiRequest<StaffBook>(`${base}/books/${input.id}/images/order`, { method: "POST", body: { ids: input.ids } });
  });
}

export function useBookSample(onProgress?: (percent: number) => void) {
  return useShopWrite((input: { id: string; file: File | null }) => {
    if (input.file) {
      const form = new FormData();
      form.append("file", input.file);
      return apiUpload<StaffBook>(`${base}/books/${input.id}/sample`, form, { method: "PUT", onProgress });
    }
    return apiRequest<StaffBook>(`${base}/books/${input.id}/sample`, { method: "DELETE" });
  });
}

export function useBulkBooks() {
  return useShopWrite((input: BulkInput) => apiRequest<{ changed: number }>(`${base}/books/bulk`, { method: "POST", body: input }));
}

/** Uploads a CSV and returns the preview; nothing is saved until the commit. */
export function useImportPreview(onProgress?: (percent: number) => void) {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiUpload<ImportPreview>(`${base}/books/import/preview`, form, { method: "POST", onProgress });
    },
  });
}

export function useImportCommit() {
  return useShopWrite((token: string) =>
    apiRequest<{ created: number; updated: number }>(`${base}/books/import/${token}/commit`, { method: "POST" }),
  );
}

/** The whole catalogue as CSV (UTF-8 with BOM). */
export function exportBooksCsv() {
  return apiFile(`${base}/books.csv`);
}

/** A file the staff may see (a cover, a picture, a sample PDF). These need the sign-in token, so they are fetched as a blob. */
export function loadStaffFile(path: string): Promise<Blob> {
  return apiBlob(path);
}

// ---------------------------------------------------------------------------------------------------------------- sets

export function useStaffSets() {
  return useQuery({
    queryKey: shopKeys.staffList("sets"),
    queryFn: ({ signal }) => apiRequest<StaffSet[]>(`${base}/sets`, { signal }),
  });
}

export function useStaffSet(id: string | undefined) {
  const live = Boolean(id) && id !== "new";
  return useQuery({
    queryKey: shopKeys.staffItem("sets", id ?? ""),
    enabled: live,
    queryFn: ({ signal }) => apiRequest<StaffSet>(`${base}/sets/${id}`, { signal }),
  });
}

export function useSaveSet() {
  return useShopWrite((input: { id?: string; set: SetInput }) =>
    input.id
      ? apiRequest<StaffSet>(`${base}/sets/${input.id}`, { method: "PUT", body: input.set })
      : apiRequest<StaffSet>(`${base}/sets`, { method: "POST", body: input.set }),
  );
}

export function useSetState() {
  return useShopWrite((input: { id: string; action: "publish" | "hide" }) =>
    apiRequest<StaffSet>(`${base}/sets/${input.id}/${input.action}`, { method: "POST" }),
  );
}

export function useDeleteSet() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/sets/${id}`, { method: "DELETE" }));
}

// ---------------------------------------------------------------------------------------------- storefront: sections, banners

export function useStaffSections() {
  return useQuery({
    queryKey: shopKeys.staffList("sections"),
    queryFn: ({ signal }) => apiRequest<StaffSection[]>(`${base}/sections`, { signal }),
  });
}

export function useSaveSection() {
  return useShopWrite((input: { id?: string; section: SectionInput }) =>
    input.id
      ? apiRequest<StaffSection>(`${base}/sections/${input.id}`, { method: "PUT", body: input.section })
      : apiRequest<StaffSection>(`${base}/sections`, { method: "POST", body: input.section }),
  );
}

export function useDeleteSection() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/sections/${id}`, { method: "DELETE" }));
}

export function useOrderSections() {
  return useShopWrite((ids: string[]) => apiRequest<StaffSection[]>(`${base}/sections/order`, { method: "POST", body: { ids } }));
}

export function useStaffBanners() {
  return useQuery({
    queryKey: shopKeys.staffList("banners"),
    queryFn: ({ signal }) => apiRequest<StaffBanner[]>(`${base}/banners`, { signal }),
  });
}

/** A banner save: the fields go in the JSON part `data`, the picture in the part `image` (needed on create). */
export function useSaveBanner() {
  return useShopWrite((input: { id?: string; data: BannerInput; image: File | null }) => {
    const form = new FormData();
    form.append("data", new Blob([JSON.stringify(input.data)], { type: "application/json" }));
    if (input.image) {
      form.append("image", input.image);
    }
    return input.id
      ? apiUpload<StaffBanner>(`${base}/banners/${input.id}`, form, { method: "PUT" })
      : apiUpload<StaffBanner>(`${base}/banners`, form, { method: "POST" });
  });
}

export function useDeleteBanner() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/banners/${id}`, { method: "DELETE" }));
}

export function useOrderBanners() {
  return useShopWrite((ids: string[]) => apiRequest<StaffBanner[]>(`${base}/banners/order`, { method: "POST", body: { ids } }));
}

/** The home as it would show on a day (YYYY-MM-DD), including sections that are still hidden. */
export function useStorefrontPreview(at: string) {
  return useQuery({
    queryKey: shopKeys.staffList("preview", at),
    enabled: at !== "",
    queryFn: ({ signal }) => apiRequest<ShopHome>(`${base}/storefront/preview${query({ at })}`, { signal }),
  });
}

export function useSearchMisses() {
  return useQuery({
    queryKey: shopKeys.staffList("misses"),
    queryFn: ({ signal }) => apiRequest<SearchMiss[]>(`${base}/search-misses`, { signal }),
  });
}

export function useDismissSearchMiss() {
  return useShopWrite((text: string) =>
    apiRequest<void>(`${base}/search-misses/${encodeURIComponent(text)}`, { method: "DELETE" }),
  );
}

// ------------------------------------------------------------------------------------------------------------ discounts

export function useStaffDiscounts() {
  return useQuery({
    queryKey: shopKeys.staffList("discounts"),
    queryFn: ({ signal }) => apiRequest<Discount[]>(`${base}/discounts`, { signal }),
  });
}

export function useSaveDiscount() {
  return useShopWrite((input: { id?: string; discount: DiscountInput }) =>
    input.id
      ? apiRequest<Discount>(`${base}/discounts/${input.id}`, { method: "PUT", body: input.discount })
      : apiRequest<Discount>(`${base}/discounts`, { method: "POST", body: input.discount }),
  );
}

export function useDeleteDiscount() {
  return useShopWrite((id: string) => apiRequest<void>(`${base}/discounts/${id}`, { method: "DELETE" }));
}

/** The settings, read only here (the student price switch and the reviews switch are saved on the settings page). */
export function useShopSettingsRead() {
  return useQuery({
    queryKey: shopKeys.staffList("settings"),
    queryFn: ({ signal }) => apiRequest<ShopSettings>(`${base}/settings`, { signal }),
  });
}

// ----------------------------------------------------------------------------------------------------------------- stock

export function useStockMoves(bookId: string, page: number) {
  return useQuery({
    queryKey: shopKeys.staffList("moves", `${bookId}|${page}`),
    queryFn: ({ signal }) => apiRequest<StaffPageOf<StockMove>>(`${base}/stock/moves${query({ bookId, page })}`, { signal }),
  });
}

export function useAdjustStock() {
  return useShopWrite((input: { bookId: string; delta: number; reason: StockReason; note: string | null }) =>
    apiRequest<StaffBookRow>(`${base}/stock/adjust`, { method: "POST", body: input }),
  );
}

export function useManualStock() {
  return useShopWrite((input: { bookId: string; inStock: boolean }) =>
    apiRequest<StaffBookRow>(`${base}/stock/${input.bookId}/manual`, { method: "PUT", body: { inStock: input.inStock } }),
  );
}

export function useLowStock() {
  return useQuery({
    queryKey: shopKeys.staffList("low"),
    queryFn: ({ signal }) => apiRequest<StaffBookRow[]>(`${base}/stock/low`, { signal }),
  });
}

export function useStockAlerts() {
  return useQuery({
    queryKey: shopKeys.staffList("alerts"),
    queryFn: ({ signal }) => apiRequest<AlertWaiting[]>(`${base}/stock/alerts`, { signal }),
  });
}

// --------------------------------------------------------------------------------------------------------------- reviews

export function useStaffReviews(filter: ReviewFilter) {
  const search = query({ status: filter.status, bookId: filter.bookId, page: filter.page });
  return useQuery({
    queryKey: shopKeys.staffList("reviews", search),
    queryFn: ({ signal }) => apiRequest<StaffPageOf<StaffReview>>(`${base}/reviews${search}`, { signal }),
  });
}

export function useReviewAction() {
  return useShopWrite((input: ReviewAction): Promise<unknown> => {
    if (input.action === "delete") {
      return apiRequest<void>(`${base}/reviews/${input.id}`, { method: "DELETE" });
    }
    if (input.action === "feature") {
      return apiRequest<StaffReview>(`${base}/reviews/${input.id}/feature`, { method: "POST", body: { featured: input.featured } });
    }
    return apiRequest<StaffReview>(`${base}/reviews/${input.id}/${input.action}`, { method: "POST" });
  });
}

