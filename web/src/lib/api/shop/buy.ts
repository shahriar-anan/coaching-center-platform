"use client";

/**
 * The buyer's side of the bookstore: the quote, checkout, the student's orders, the wishlist, stock alerts and reviews
 * (contracts 3.1 D, 3.2). Everything here is a call the browser makes; the cart itself lives in `lib/shop/cart.ts`.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shopRequest } from "./client";
import { shopKeys } from "./keys";
import { useUser } from "@/lib/auth/session-context";
import type {
  Address,
  BookCard,
  CartItem,
  CheckoutRequest,
  DeliveryKind,
  MyOrder,
  MyOrderRow,
  OrderStarted,
  Quote,
  QuoteRequest,
  Review,
  ReviewPage,
  ShopInfo,
} from "./types";

/** The cart as the quote and checkout take it: the book or set id and the quantity, nothing else. */
export function cartBody(items: CartItem[]): CartItem[] {
  return items.map((item) => (item.bookId ? { bookId: item.bookId, qty: item.qty } : { setId: item.setId, qty: item.qty }));
}

/**
 * The server's price for the cart, asked again whenever the cart or the delivery choice changes. The result is never kept
 * over a newer one, so a total shown here is the one the server gave for these items.
 */
export function useQuote(items: CartItem[], deliveryKind: DeliveryKind | null) {
  const body: QuoteRequest = { items: cartBody(items), deliveryKind };
  const key = JSON.stringify(body);
  return useQuery({
    queryKey: shopKeys.quote(key),
    enabled: items.length > 0,
    queryFn: ({ signal }) => shopRequest<Quote>("/api/v1/public/shop/quote", { method: "POST", body, signal }),
  });
}

/** The delivery fees, the free-delivery amount and the payment options (the public info). Used for the fee estimates in the cart. */
export function useDeliveryInfo() {
  return useQuery({
    queryKey: shopKeys.info(),
    queryFn: ({ signal }) => shopRequest<ShopInfo>("/api/v1/public/shop/info", { signal }),
  });
}

/** Places the order. The cart is cleared by the page only once the order exists (a sent order, or one left waiting for payment). */
export function usePlaceOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CheckoutRequest) => shopRequest<OrderStarted>("/api/v1/shop/orders", { method: "POST", body }),
    // A failed call can still have made an order (a 503 while the gateway is down), so the lists are asked again either way.
    onSettled: () => client.invalidateQueries({ queryKey: shopKeys.me }),
  });
}

/**
 * The address of the buyer's newest order, to fill the checkout form. Null when there is none: the API answers 204 then, and
 * the client gives back undefined, which a query cannot hold.
 */
export function useLastAddress() {
  const user = useUser();
  return useQuery({
    queryKey: shopKeys.lastAddress(),
    enabled: Boolean(user),
    queryFn: async ({ signal }): Promise<Address | null> =>
      (await shopRequest<Address | undefined>("/api/v1/shop/last-address", { signal })) ?? null,
  });
}

export function useMyOrders() {
  return useQuery({
    queryKey: shopKeys.myOrders(),
    queryFn: ({ signal }) => shopRequest<MyOrderRow[]>("/api/v1/shop/orders", { signal }),
  });
}

export function useMyOrder(id: string) {
  return useQuery({
    queryKey: shopKeys.myOrder(id),
    enabled: id !== "",
    queryFn: ({ signal }) => shopRequest<MyOrder>(`/api/v1/shop/orders/${id}`, { signal }),
  });
}

/** Starts a new payment try for an order that still waits for payment. The answer has the gateway page to go to. */
export function usePayOrder(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => shopRequest<OrderStarted>(`/api/v1/shop/orders/${id}/pay`, { method: "POST" }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: shopKeys.myOrder(id) });
      void client.invalidateQueries({ queryKey: shopKeys.myOrders() });
    },
  });
}

/** Cancels an order that is still Placed or waiting for payment. The new state of the order goes straight into the cache. */
export function useCancelOrder(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => shopRequest<MyOrder>(`/api/v1/shop/orders/${id}/cancel`, { method: "POST" }),
    onSuccess: (order) => {
      client.setQueryData(shopKeys.myOrder(id), order);
      void client.invalidateQueries({ queryKey: shopKeys.myOrders() });
    },
  });
}

/** The books on the buyer's wishlist, as the book cards. */
export function useWishlist() {
  const user = useUser();
  return useQuery({
    queryKey: shopKeys.wishlist(),
    enabled: user?.role === "STUDENT",
    queryFn: ({ signal }) => shopRequest<BookCard[]>("/api/v1/shop/wishlist", { signal }),
  });
}

/** The ids on the wishlist, for the hearts. Only asked for a signed-in student: a visitor sees the hearts as sign-in links. */
export function useWishlistIds() {
  const user = useUser();
  return useQuery({
    queryKey: shopKeys.wishlistIds(),
    enabled: user?.role === "STUDENT",
    queryFn: ({ signal }) => shopRequest<string[]>("/api/v1/shop/wishlist/ids", { signal }),
  });
}

/**
 * Puts a book on the wishlist or takes it off. The heart changes at once and goes back if the API refuses it.
 */
export function useToggleWishlist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ bookId, on }: { bookId: string; on: boolean }) =>
      shopRequest<void>(`/api/v1/shop/wishlist/${bookId}`, { method: on ? "PUT" : "DELETE" }),
    onMutate: async ({ bookId, on }) => {
      await client.cancelQueries({ queryKey: shopKeys.wishlistIds() });
      const previous = client.getQueryData<string[]>(shopKeys.wishlistIds());
      client.setQueryData<string[]>(shopKeys.wishlistIds(), (current = []) =>
        on ? [...current.filter((id) => id !== bookId), bookId] : current.filter((id) => id !== bookId),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      client.setQueryData(shopKeys.wishlistIds(), context?.previous);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: shopKeys.wishlistIds() });
      void client.invalidateQueries({ queryKey: shopKeys.wishlist() });
    },
  });
}

/** The ids of the books the student asked to hear about when they are back in stock. Only asked for a signed-in student. */
export function useAlertIds() {
  const user = useUser();
  return useQuery({
    queryKey: shopKeys.alertIds(),
    enabled: Boolean(user),
    queryFn: ({ signal }) => shopRequest<string[]>("/api/v1/shop/stock-alerts/ids", { signal }),
  });
}

/** Adds or removes the back-in-stock wait for a book. The ids are changed at once and put back if the API refuses. */
export function useToggleAlert() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ bookId, on }: { bookId: string; on: boolean }) =>
      shopRequest<void>(`/api/v1/shop/stock-alerts/${bookId}`, { method: on ? "PUT" : "DELETE" }),
    onMutate: async ({ bookId, on }) => {
      await client.cancelQueries({ queryKey: shopKeys.alertIds() });
      const previous = client.getQueryData<string[]>(shopKeys.alertIds());
      client.setQueryData<string[]>(shopKeys.alertIds(), (current = []) =>
        on ? [...current.filter((id) => id !== bookId), bookId] : current.filter((id) => id !== bookId),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      client.setQueryData(shopKeys.alertIds(), context?.previous);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: shopKeys.alertIds() });
    },
  });
}

/** The reviews of a book, a page at a time. The first page carries the summary and what the caller may do. */
export function useReviews(bookId: string) {
  return useInfiniteQuery({
    queryKey: shopKeys.reviews(bookId),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      shopRequest<ReviewPage>(`/api/v1/public/shop/books/${bookId}/reviews?page=${pageParam}`, { signal }),
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });
}

/** Creates the caller's review of a book, or replaces it. The review's status follows the admin's moderation setting. */
export function useSaveReview(bookId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { rating: number; body: string | null }) =>
      shopRequest<Review>(`/api/v1/shop/books/${bookId}/review`, { method: "PUT", body: input }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: shopKeys.reviews(bookId) });
      void client.invalidateQueries({ queryKey: shopKeys.book(bookId) });
    },
  });
}

/** Deletes the caller's own review of a book. */
export function useDeleteReview(bookId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => shopRequest<void>(`/api/v1/shop/books/${bookId}/review`, { method: "DELETE" }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: shopKeys.reviews(bookId) });
      void client.invalidateQueries({ queryKey: shopKeys.book(bookId) });
    },
  });
}
