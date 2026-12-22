"use client";

/**
 * The bookstore's attention counts for the staff sidebar and the "Needs your attention" strip (CONTRACTS 3.9). Asked for only
 * by the roles that act on the bookstore, and only while the bookstore is on. It refreshes every half minute, like the other counts.
 */

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { shopKeys } from "@/lib/api/shop/keys";
import type { ShopAttention } from "@/lib/api/shop/types";

const REFRESH_MS = 30_000;

export const shopAttentionKey = [...shopKeys.staff, "attention"] as const;

export function useShopAttention(enabled: boolean) {
  return useQuery({
    queryKey: shopAttentionKey,
    queryFn: ({ signal }) => apiRequest<ShopAttention>("/api/v1/staff/shop/attention", { signal }),
    enabled,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}
