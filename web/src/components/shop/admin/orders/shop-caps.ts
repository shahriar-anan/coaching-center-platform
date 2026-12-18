import type { PillTone } from "@/components/ui/pill";
import type { Role } from "@/lib/api/exam/types";
import type { OrderStatus } from "@/lib/api/shop/types";

/**
 * What the bookstore lets a staff role do (contracts section 5). The API checks every call; this table only decides what the screens
 * show. `useRole()` has no shop rows yet, so the table lives here.
 */
export type ShopCaps = {
  /** Every staff read. */
  view: boolean;
  /** Drafts, catalogue edits, hidden storefront items, review approval. */
  edit: boolean;
  /** Order steps except money, stock adjustments, customers, the COD block list. */
  orders: boolean;
  /** Publish, hide, make storefront items visible. */
  publish: boolean;
  /** Prices, discounts, cancel, refund, cash received, couriers, adding a COD block, settings. */
  money: boolean;
  /** Every delete, and removing a COD block. Master Admin only. */
  delete: boolean;
};

const NOTHING: ShopCaps = { view: false, edit: false, orders: false, publish: false, money: false, delete: false };
const ALL: ShopCaps = { view: true, edit: true, orders: true, publish: true, money: true, delete: true };
const SYSTEM_ADMIN: ShopCaps = { view: true, edit: true, orders: true, publish: true, money: true, delete: false };

export function shopCaps(role: Role | null | undefined): ShopCaps {
  if (role === "MASTER_ADMIN") return ALL;
  if (role === "SYSTEM_ADMIN") return SYSTEM_ADMIN;
  return NOTHING;
}

/** The tone of a status pill. Colour only reinforces the word. */
export function statusTone(status: OrderStatus | "NEEDS_ACTION"): PillTone {
  switch (status) {
    case "NEEDS_ACTION":
    case "AWAITING_PAYMENT":
      return "warn";
    case "DELIVERED":
    case "COLLECTED":
      return "ok";
    case "CANCELLED":
    case "RETURNED":
      return "danger";
    case "EXPIRED":
      return "muted";
    default:
      return "accent";
  }
}
