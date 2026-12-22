// Client round, 22 Dec 2026 (docs/client-round/CONTRACTS.md section 6). Filled by the owning agent.
import type { MessageTree } from "../types";

/** The courier slip print page (client round, PLAN F11). */
const shopSlips = {
  title: "কুরিয়ার স্লিপ",
  print: "প্রিন্ট করুন",
  count: "{count}টি স্লিপ",
  noneChosen: "আগে একটি বিক্রি বা কয়েকটি অর্ডার বেছে নিন, তারপর তাদের কুরিয়ার স্লিপ প্রিন্ট করুন।",
  empty: "প্রিন্ট করার কিছু নেই।",
  from: "প্রেরক",
  to: "প্রাপক",
  date: "তারিখ",
  collectOnDelivery: "ডেলিভারির সময় টাকা নিন",
  paid: "আগেই পরিশোধিত, কিছু নেওয়ার নেই",
  courier: "কুরিয়ার",
  noCourier: "এখনও পাঠানো হয়নি",
  weight: "ওজন",
  grams: "{count} গ্রাম",
  copies: "কপি",
  contents: "বইয়ের তালিকা",
  bookTitle: "বই",
  qty: "সংখ্যা",
  more: "আরও {count}টি",
  footer: "সাবধানে রাখুন: বই",
} satisfies MessageTree;

export default shopSlips;
