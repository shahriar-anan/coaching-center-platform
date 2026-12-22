// Client round, 22 Dec 2026 (docs/client-round/CONTRACTS.md section 6). The sentences behind the sidebar numbers and the
// "Needs your attention" strip. Bangla does not change with the count, so the "...One" keys read the same as the others.
import type { MessageTree } from "../types";

const staffAttention = {
  heading: "আপনার দেখা দরকার",
  shopOrders: {
    toConfirm: "{count}টি নতুন অর্ডার নিশ্চিত করতে হবে",
    toConfirmOne: "{count}টি নতুন অর্ডার নিশ্চিত করতে হবে",
    toConfirmByPhone: "{count}টি অর্ডার ফোনে নিশ্চিত করতে হবে",
    toConfirmByPhoneOne: "{count}টি অর্ডার ফোনে নিশ্চিত করতে হবে",
    toPack: "{count}টি অর্ডার প্যাক করতে হবে",
    toPackOne: "{count}টি অর্ডার প্যাক করতে হবে",
    toShip: "{count}টি অর্ডার পাঠাতে হবে",
    toShipOne: "{count}টি অর্ডার পাঠাতে হবে",
    refunds: "{count}টি রিফান্ড লিখে রাখতে হবে",
    refundsOne: "{count}টি রিফান্ড লিখে রাখতে হবে",
  },
  shopStock: {
    outOfStock: "{count}টি বই স্টকে নেই",
    outOfStockOne: "{count}টি বই স্টকে নেই",
    lowStock: "{count}টি বইয়ের স্টক কমে আসছে",
    lowStockOne: "{count}টি বইয়ের স্টক কমে আসছে",
  },
  shopReviews: {
    pending: "{count}টি রিভিউ অনুমোদনের অপেক্ষায়",
    pendingOne: "{count}টি রিভিউ অনুমোদনের অপেক্ষায়",
  },
} satisfies MessageTree;

export default staffAttention;
