"use client";

/**
 * The courier slips of one offline sale or of several online orders (client round, contracts 3.7). Read only: the print page asks
 * for them and shows them; nothing is written.
 */

import { useQuery } from "@tanstack/react-query";
import { shopRequest } from "@/lib/api/shop/client";
import { shopKeys } from "@/lib/api/shop/keys";
import { queryString } from "@/lib/api/shop/admin-orders";
import type { SlipSheet } from "@/lib/api/shop/types";

/** Either one offline sale, or the ids of up to 50 online orders. */
export type SlipQuery = { sale?: string; orders?: string[] };

/** The slips for the query. Disabled while the query names nothing, so an empty address shows no request. */
export function useSlips(query: SlipQuery) {
  const orders = query.orders?.filter((id) => id.length > 0) ?? [];
  const qs = queryString({ sale: query.sale, orders: orders.length > 0 ? orders.join(",") : undefined });
  return useQuery({
    queryKey: shopKeys.staffList("slips", qs),
    queryFn: () => shopRequest<SlipSheet>(`/api/v1/staff/shop/slips${qs}`),
    enabled: Boolean(query.sale) || orders.length > 0,
  });
}
