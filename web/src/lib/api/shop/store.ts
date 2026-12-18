/**
 * The public bookstore's calls (contracts 3.1, the routes of agent B). Filters live in the address, so the list helpers below turn
 * the address into a request and back again.
 */
import { useEffect, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { shopRequest } from "@/lib/api/shop/client";
import { shopKeys } from "@/lib/api/shop/keys";
import type {
  BookDetail,
  BookPage,
  CategoryCount,
  Lang,
  Related,
  SetDetail,
  ShopHome,
  ShopInfo,
  Suggestions,
  TagCount,
  WriterPage,
} from "@/lib/api/shop/types";

export const BOOK_SORTS = ["RELEVANCE", "NEWEST", "BEST", "PRICE_ASC", "PRICE_DESC", "DISCOUNT"] as const;
export type BookSort = (typeof BOOK_SORTS)[number];
const LANGS: Lang[] = ["BN", "EN", "BOTH"];

/**
 * The browse filters. Empty or unset means "not filtered". `sort` unset means the server's default. Subjects, tags, writers and
 * publishers are lists: several values in one widen the list (PLAN L3); they repeat in the address (`category=a&category=b`).
 */
export type BookFilters = {
  q?: string;
  category?: string[];
  tag?: string[];
  writer?: string[];
  publisher?: string[];
  lang?: Lang;
  min?: number;
  max?: number;
  inStock?: boolean;
  sale?: boolean;
  own?: boolean;
  sort?: BookSort;
};

function text(value: string | null): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? undefined : trimmed;
}

function amount(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** The non-empty, distinct values of a repeated parameter, or undefined when there are none. */
function list(values: string[]): string[] | undefined {
  const clean = [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  return clean.length > 0 ? clean : undefined;
}

/** A list with one value added or taken away, as a tick box does. */
export function toggled(values: string[] | undefined, value: string): string[] | undefined {
  const current = values ?? [];
  const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
  return next.length > 0 ? next : undefined;
}

/** Reads the browse filters from an address. Unknown or bad values are dropped, not errors. */
export function parseBookFilters(params: URLSearchParams): BookFilters {
  const lang = params.get("lang");
  const sort = params.get("sort")?.trim().toUpperCase();
  return {
    q: text(params.get("q")),
    category: list(params.getAll("category")),
    tag: list(params.getAll("tag")),
    writer: list(params.getAll("writer")),
    publisher: list(params.getAll("publisher")),
    lang: LANGS.find((value) => value === lang),
    min: amount(params.get("min")),
    max: amount(params.get("max")),
    inStock: params.get("inStock") === "true" ? true : undefined,
    sale: params.get("sale") === "true" ? true : undefined,
    own: params.get("own") === "true" ? true : undefined,
    sort: BOOK_SORTS.find((value) => value === sort),
  };
}

/** The filters as query parameters, without a page. Empty filters are left out. */
export function bookParams(filters: BookFilters): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  };
  set("q", filters.q?.trim());
  for (const key of ["category", "tag", "writer", "publisher"] as const) {
    for (const value of filters[key] ?? []) params.append(key, value);
  }
  set("lang", filters.lang);
  set("min", filters.min);
  set("max", filters.max);
  if (filters.inStock) params.set("inStock", "true");
  if (filters.sale) params.set("sale", "true");
  if (filters.own) params.set("own", "true");
  set("sort", filters.sort);
  return params;
}

/** How many filters are in use (the search text counts as one, and each ticked value as one). */
export function filterCount(filters: BookFilters): number {
  const ticked = (filters.category?.length ?? 0) + (filters.tag?.length ?? 0) + (filters.writer?.length ?? 0) + (filters.publisher?.length ?? 0);
  return ticked + [
    filters.q,
    filters.lang,
    filters.min,
    filters.max,
    filters.inStock,
    filters.sale,
    filters.own,
  ].filter((value) => value !== undefined && value !== "" && value !== false).length;
}

/** A value after the wait: the search box waits for the typing to stop before it asks the server. */
export function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export function useShopHome() {
  return useQuery({
    queryKey: shopKeys.home(),
    queryFn: ({ signal }) => shopRequest<ShopHome>("/api/v1/public/shop/home", { signal }),
  });
}

/** Books a page at a time (24 each). The query key is the filters without the page. */
export function useBooks(filters: BookFilters) {
  const query = bookParams(filters).toString();
  return useInfiniteQuery({
    queryKey: shopKeys.books(query),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams(query);
      params.set("page", String(pageParam));
      return shopRequest<BookPage>(`/api/v1/public/shop/books?${params.toString()}`, { signal });
    },
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

/** Suggestions for the search box. Nothing is asked until the text is at least two characters, and it waits 250 ms. */
export function useSuggest(q: string) {
  const term = useDebounced(q.trim(), 250);
  const ready = term.length >= 2;
  return useQuery({
    queryKey: shopKeys.suggest(term),
    enabled: ready,
    queryFn: ({ signal }) =>
      shopRequest<Suggestions>(`/api/v1/public/shop/suggest?${new URLSearchParams({ q: term }).toString()}`, { signal }),
  });
}

export function useBook(id: string) {
  return useQuery({
    queryKey: shopKeys.book(id),
    enabled: id !== "",
    queryFn: ({ signal }) => shopRequest<BookDetail>(`/api/v1/public/shop/books/${id}`, { signal }),
  });
}

export function useRelated(id: string) {
  return useQuery({
    queryKey: shopKeys.related(id),
    enabled: id !== "",
    queryFn: ({ signal }) => shopRequest<Related>(`/api/v1/public/shop/books/${id}/related`, { signal }),
  });
}

export function useWriter(id: string) {
  return useQuery({
    queryKey: shopKeys.writer(id),
    enabled: id !== "",
    queryFn: ({ signal }) => shopRequest<WriterPage>(`/api/v1/public/shop/writers/${id}`, { signal }),
  });
}

export function useSet(id: string) {
  return useQuery({
    queryKey: shopKeys.set(id),
    enabled: id !== "",
    queryFn: ({ signal }) => shopRequest<SetDetail>(`/api/v1/public/shop/sets/${id}`, { signal }),
  });
}

export function useShopCategories() {
  return useQuery({
    queryKey: shopKeys.categories(),
    queryFn: ({ signal }) => shopRequest<CategoryCount[]>("/api/v1/public/shop/categories", { signal }),
  });
}

export function useShopTags() {
  return useQuery({
    queryKey: shopKeys.tags(),
    queryFn: ({ signal }) => shopRequest<TagCount[]>("/api/v1/public/shop/tags", { signal }),
  });
}

export function useShopInfo() {
  return useQuery({
    queryKey: shopKeys.info(),
    queryFn: ({ signal }) => shopRequest<ShopInfo>("/api/v1/public/shop/info", { signal }),
  });
}
