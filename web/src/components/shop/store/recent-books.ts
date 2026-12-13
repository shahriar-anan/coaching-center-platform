"use client";

/**
 * Books the visitor opened lately, kept in the browser as card snapshots (the API has no lookup by id list). Twelve at most, newest
 * first. The snapshot can be a little old; the book page itself always asks the server.
 */
import { useSyncExternalStore } from "react";
import type { BookCard, BookDetail } from "@/lib/api/shop/types";

export const RECENT_KEY = "cc-shop-recent";
export const RECENT_LIMIT = 12;

const EMPTY: BookCard[] = [];
const listeners = new Set<() => void>();
let cachedText: string | null = null;
let cached: BookCard[] = EMPTY;

function parse(text: string | null): BookCard[] {
  if (!text) return EMPTY;
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return EMPTY;
    return (value as BookCard[]).filter((item) => item && typeof item.id === "string" && typeof item.title === "string").slice(0, RECENT_LIMIT);
  } catch {
    return EMPTY;
  }
}

function readText(): string | null {
  try {
    return window.localStorage.getItem(RECENT_KEY);
  } catch {
    return null;
  }
}

function readRecent(): BookCard[] {
  if (typeof window === "undefined") return EMPTY;
  const text = readText();
  if (text !== cachedText) {
    cachedText = text;
    cached = parse(text);
  }
  return cached;
}

/** The card part of a book: what the shelves show, without the description and the rest. */
export function cardOf(book: BookDetail): BookCard {
  return {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle,
    language: book.language,
    writers: book.writers,
    publisher: book.publisher,
    coverUrl: book.coverUrl,
    price: book.price,
    availability: book.availability,
    stockLeft: book.stockLeft,
    badges: book.badges,
    rating: book.rating,
    own: book.own,
    categoryId: book.categoryId,
  };
}

/** Puts a book at the front of the list (or moves it there). */
export function rememberRecent(book: BookCard): void {
  if (typeof window === "undefined") return;
  const next = [book, ...readRecent().filter((item) => item.id !== book.id)].slice(0, RECENT_LIMIT);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: nothing is remembered.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === RECENT_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The recent books, without `exceptId` (the book on screen). Empty on the server and on the first render. */
export function useRecentBooks(exceptId: string): BookCard[] {
  const all = useSyncExternalStore(subscribe, readRecent, () => EMPTY);
  return all.filter((item) => item.id !== exceptId);
}
