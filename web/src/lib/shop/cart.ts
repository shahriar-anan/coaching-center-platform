"use client";

/**
 * The browser's cart. It lives in local storage until checkout; prices and stock are checked by the server's quote. Tabs share it
 * through the `storage` event.
 */
import { useSyncExternalStore } from "react";
import type { CartItem } from "@/lib/api/shop/types";

export const CART_KEY = "cc-shop-cart";
export const MAX_QTY = 20;

const EMPTY: CartItem[] = [];
const listeners = new Set<() => void>();
/** The last parsed value, so the snapshot keeps its identity until the stored text changes. */
let cachedText: string | null = null;
let cached: CartItem[] = EMPTY;
/** Used when storage is blocked: the cart then lasts for this page only. */
let memory: string | null = null;

export function sameItem(a: CartItem, b: CartItem): boolean {
  return a.bookId === b.bookId && a.setId === b.setId;
}

function clampQty(qty: number): number {
  return Number.isFinite(qty) ? Math.min(MAX_QTY, Math.max(1, Math.floor(qty))) : 1;
}

function parse(text: string | null): CartItem[] {
  if (!text) return EMPTY;
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return EMPTY;
    const items: CartItem[] = [];
    for (const entry of value as CartItem[]) {
      if (!entry || typeof entry.qty !== "number" || Boolean(entry.bookId) === Boolean(entry.setId)) continue;
      const item: CartItem = entry.bookId ? { bookId: entry.bookId, qty: clampQty(entry.qty) } : { setId: entry.setId, qty: clampQty(entry.qty) };
      if (!items.some((existing) => sameItem(existing, item))) items.push(item);
    }
    return items;
  } catch {
    return EMPTY;
  }
}

function readText(): string | null {
  try {
    return window.localStorage.getItem(CART_KEY);
  } catch {
    return memory;
  }
}

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return EMPTY;
  const text = readText();
  if (text !== cachedText) {
    cachedText = text;
    cached = parse(text);
  }
  return cached;
}

export function writeCart(items: CartItem[]): void {
  const text = JSON.stringify(items);
  memory = text;
  try {
    window.localStorage.setItem(CART_KEY, text);
  } catch {
    // Blocked or full storage: the cart lasts for this page only.
  }
  listeners.forEach((listener) => listener());
}

export function addToCart(item: CartItem): void {
  const items = readCart();
  const found = items.find((existing) => sameItem(existing, item));
  writeCart(
    found
      ? items.map((existing) => (existing === found ? { ...existing, qty: clampQty(existing.qty + item.qty) } : existing))
      : [...items, { ...item, qty: clampQty(item.qty) }],
  );
}

export function setCartQty(item: CartItem, qty: number): void {
  writeCart(readCart().map((existing) => (sameItem(existing, item) ? { ...existing, qty: clampQty(qty) } : existing)));
}

export function removeFromCart(item: CartItem): void {
  writeCart(readCart().filter((existing) => !sameItem(existing, item)));
}

export function clearCart(): void {
  writeCart([]);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CART_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The cart and its actions. `count` is the number of copies. Empty on the server and on the first render. */
export function useCart() {
  const items = useSyncExternalStore(subscribe, readCart, () => EMPTY);
  return {
    items,
    count: items.reduce((sum, item) => sum + item.qty, 0),
    add: addToCart,
    setQty: setCartQty,
    remove: removeFromCart,
    clear: clearCart,
  };
}
