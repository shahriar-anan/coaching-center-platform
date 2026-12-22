// Client round, 22 Dec 2026 (docs/client-round/CONTRACTS.md section 6). The sentences behind the sidebar numbers and the
// "Needs your attention" strip. A "...One" key is the sentence for a count of one.
import type { MessageTree } from "../types";

const staffAttention = {
  heading: "Needs your attention",
  shopOrders: {
    toConfirm: "{count} new orders to confirm",
    toConfirmOne: "1 new order to confirm",
    toConfirmByPhone: "{count} to confirm by phone",
    toConfirmByPhoneOne: "1 to confirm by phone",
    toPack: "{count} to pack",
    toPackOne: "1 to pack",
    toShip: "{count} to ship",
    toShipOne: "1 to ship",
    refunds: "{count} refunds to record",
    refundsOne: "1 refund to record",
  },
  shopStock: {
    outOfStock: "{count} out of stock",
    outOfStockOne: "1 out of stock",
    lowStock: "{count} running low",
    lowStockOne: "1 running low",
  },
  shopReviews: {
    pending: "{count} reviews waiting for approval",
    pendingOne: "1 review waiting for approval",
  },
} satisfies MessageTree;

export default staffAttention;
