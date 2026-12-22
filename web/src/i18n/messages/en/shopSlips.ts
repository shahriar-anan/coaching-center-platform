// Client round, 22 Dec 2026 (docs/client-round/CONTRACTS.md section 6). Filled by the owning agent.
import type { MessageTree } from "../types";

/** The courier slip print page (client round, PLAN F11). */
const shopSlips = {
  title: "Courier Slips",
  print: "Print",
  count: "{count} slips",
  noneChosen: "Choose a sale or some orders first, then print their courier slips.",
  empty: "There is nothing to print.",
  from: "From",
  to: "To",
  date: "Date",
  collectOnDelivery: "COLLECT ON DELIVERY",
  paid: "PAID, nothing to collect",
  courier: "Courier",
  noCourier: "Not sent yet",
  weight: "Weight",
  grams: "{count} g",
  copies: "Copies",
  contents: "Contents",
  bookTitle: "Book",
  qty: "Qty",
  more: "+{count} more",
  footer: "Handle with care: books",
} satisfies MessageTree;

export default shopSlips;
