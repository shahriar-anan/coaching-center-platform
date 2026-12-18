import type { MessageTree } from "../types";

/** The bookstore kit: covers, cards, prices and stock (docs/bookstore). */
const shopCommon = {
  coverAlt: "{title} বইয়ের প্রচ্ছদ",
  by: "লেখক: {writers}",
  seeAll: "সব দেখুন",
  addToCart: "কার্টে যোগ করুন",
  notifyMe: "স্টকে এলে জানান",
  shelfPrevious: "আগের বই",
  shelfNext: "আরও বই",
  buyNow: "এখনই কিনুন",
  details: "বিস্তারিত",
  availability: {
    inStock: "স্টকে আছে",
    low: "আর মাত্র {count}টি আছে",
    lowOne: "আর মাত্র ১টি আছে",
    out: "স্টকে নেই",
  },
  badge: {
    NEW: "নতুন",
    BEST: "সর্বাধিক বিক্রিত",
    SALE: "ছাড়",
    OWN: "SYMAM LAW",
    LOW: "সীমিত",
  },
  price: {
    off: "{percent}% ছাড়",
    list: "মূল দাম",
    student: "শিক্ষার্থী মূল্য",
    until: "ছাড় চলবে {date} পর্যন্ত",
  },
  rating: "৫-এর মধ্যে {average} রেটিং ({count}টি রিভিউ)",
  set: {
    books: "{count}টি বই",
    save: "{amount} সাশ্রয়",
    label: "বইয়ের সেট",
  },
  empty: "এখনো দেখানোর মতো কোনো বই নেই।",
  loadFailed: "বইগুলো লোড করা যায়নি। আবার চেষ্টা করুন।",
} satisfies MessageTree;

export default shopCommon;
