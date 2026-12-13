"use client";

import { useMemo } from "react";
import { useRole } from "@/lib/auth/guards";

/**
 * What the signed-in staff member may do in the bookstore (contracts section 5). Both admins edit, handle orders and stock and
 * reply to reviews; only the Master Admin publishes, deletes, sets prices and discounts, and changes money. The server checks
 * every call: this only decides which controls show.
 */
export type ShopCan = { edit: boolean; orders: boolean; publish: boolean; money: boolean };

export function shopCanFor(isMasterAdmin: boolean, isSystemAdmin: boolean): ShopCan {
  const admin = isMasterAdmin || isSystemAdmin;
  return { edit: admin, orders: admin, publish: isMasterAdmin, money: isMasterAdmin };
}

export function useShopCan(): ShopCan {
  const role = useRole();
  return useMemo(() => shopCanFor(role.isMasterAdmin, role.isSystemAdmin), [role.isMasterAdmin, role.isSystemAdmin]);
}
