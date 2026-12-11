/**
 * A random id the browser keeps for likes (blog and materials plan, section 3.2). A visitor's like is counted once per browser; the
 * id only ever leaves the browser in the X-Browser-Id header of a like.
 */
const KEY = "symam-browser-id";

export function browserId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return saved;
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    // Private browsing may refuse storage: the like then counts for the account only, or not at all.
    return null;
  }
}
