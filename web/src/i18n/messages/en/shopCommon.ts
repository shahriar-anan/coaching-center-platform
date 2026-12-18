import type { MessageTree } from "../types";

/** The bookstore kit: covers, cards, prices and stock (docs/bookstore). */
const shopCommon = {
  coverAlt: "Cover of {title}",
  by: "by {writers}",
  seeAll: "See All",
  addToCart: "Add to Cart",
  notifyMe: "Notify Me",
  shelfPrevious: "Previous books",
  shelfNext: "More books",
  buyNow: "Buy now",
  details: "Details",
  availability: {
    inStock: "In stock",
    low: "Only {count} left",
    lowOne: "Only 1 left",
    out: "Out of stock",
  },
  badge: {
    NEW: "New",
    BEST: "Best Seller",
    SALE: "Sale",
    OWN: "SYMAM LAW",
    LOW: "Few left",
  },
  price: {
    off: "{percent}% off",
    list: "List price",
    student: "Student price",
    until: "Sale ends {date}",
  },
  rating: "Rated {average} out of 5 (reviews: {count})",
  set: {
    books: "Books: {count}",
    save: "Save {amount}",
    label: "Book set",
  },
  empty: "No books to show yet.",
  loadFailed: "The books couldn't be loaded. Try again.",
} satisfies MessageTree;

export default shopCommon;
