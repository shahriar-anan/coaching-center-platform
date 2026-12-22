/** How an audit action reads on the activity page, and where its item lives (docs/staff-library/PLAN.md Part 3). */

/** Longest first, so OFFLINE_SALE wins over a shorter match. */
const THINGS = ["OFFLINE_SALE", "BOOK_BULK", "COD_BLOCK", "SEARCH_MISS", "SETTINGS", "DISCOUNT", "CATEGORY", "COURIER", "SECTION", "BANNER", "WRITER", "REVIEW", "ORDER", "STOCK", "BOOK", "SET", "TAG"] as const;

export type ActionParts = { thing: string | null; change: string };

/** The change codes that have a translation (`shopActivity.change.<CODE>`). Anything else is shown with `prettify`. */
export const KNOWN_CHANGES = new Set<string>([
  "CREATED",
  "UPDATED",
  "DELETED",
  "PUBLISHED",
  "HIDDEN",
  "DUPLICATED",
  "IMPORTED",
  "ORDERED",
  "FEATURED",
  "CHANGED",
  "ADJUSTED",
  "MANUAL_CHANGED",
  "COVER_CHANGED",
  "IMAGES_CHANGED",
  "SAMPLE_CHANGED",
  "VOIDED",
  "RETURNED",
  "PAYMENT_REVERSED",
  "DISMISSED",
  "CONFIRM",
  "PHONE_CONFIRMED",
  "PACK",
  "SHIP",
  "DELIVER",
  "READY_FOR_PICKUP",
  "COLLECT",
  "CASH_RECEIVED",
  "CANCEL",
  "REFUND",
  "RETURN",
  "NOTE",
  "ADDRESS",
  "PUBLISH",
  "HIDE",
  "SALE_PERCENT",
  "CLEAR_SALE",
  "CATEGORY",
]);

/** "SHOP_BOOK_PUBLISHED" → { thing: "BOOK", change: "PUBLISHED" }; "SHOP_SETTINGS_CHANGED" → { thing: "SETTINGS", change: "CHANGED" }. */
export function splitAction(action: string): ActionParts {
  const rest = action.startsWith("SHOP_") ? action.slice(5) : action;
  for (const thing of THINGS) {
    if (rest === thing) return { thing, change: "" };
    if (rest.startsWith(thing + "_")) return { thing, change: rest.slice(thing.length + 1) };
  }
  return { thing: null, change: rest };
}

/** "CASH_RECEIVED" → "Cash received", for a change with no translation. */
export function prettify(code: string): string {
  const words = code.toLowerCase().split("_").filter(Boolean).join(" ");
  return words ? words[0].toUpperCase() + words.slice(1) : "";
}

/** The staff page an activity row points to, or null. */
export function activityHref(entityType: string, entityId: string | null): string | null {
  switch (entityType) {
    case "SHOP_BOOK":
      return entityId ? `/staff/bookstore/books/${entityId}` : "/staff/bookstore/books";
    case "SHOP_SET":
      return entityId ? `/staff/bookstore/sets/${entityId}` : "/staff/bookstore/sets";
    case "SHOP_ORDER":
      return entityId ? `/staff/bookstore/orders/${entityId}` : "/staff/bookstore/orders";
    case "SHOP_OFFLINE_SALE":
      return entityId ? `/staff/bookstore/offline-sales/${entityId}` : "/staff/bookstore/offline-sales";
    case "SHOP_DISCOUNT":
      return "/staff/bookstore/discounts";
    case "SHOP_WRITER":
      return "/staff/bookstore/writers";
    case "SHOP_CATEGORY":
      return "/staff/bookstore/categories";
    case "SHOP_TAG":
      return "/staff/bookstore/tags";
    case "SHOP_BANNER":
    case "SHOP_SECTION":
      return "/staff/bookstore/storefront";
    case "SHOP_REVIEW":
      return "/staff/bookstore/reviews";
    case "SHOP_COURIER":
      return "/staff/bookstore/settings";
    default:
      return null;
  }
}
