/**
 * Query keys for the bookstore. Everything sits under ["shop", ...]: the public pages under "public", a student's own under "me"
 * and the staff pages under "staff", so a write can invalidate the group it changes.
 */
export const shopKeys = {
  all: ["shop"] as const,
  public: ["shop", "public"] as const,
  home: () => [...shopKeys.public, "home"] as const,
  books: (query: string) => [...shopKeys.public, "books", query] as const,
  suggest: (q: string) => [...shopKeys.public, "suggest", q] as const,
  book: (id: string) => [...shopKeys.public, "book", id] as const,
  related: (id: string) => [...shopKeys.public, "related", id] as const,
  writer: (id: string) => [...shopKeys.public, "writer", id] as const,
  set: (id: string) => [...shopKeys.public, "set", id] as const,
  categories: () => [...shopKeys.public, "categories"] as const,
  tags: () => [...shopKeys.public, "tags"] as const,
  info: () => [...shopKeys.public, "info"] as const,
  reviews: (bookId: string) => [...shopKeys.public, "reviews", bookId] as const,
  quote: (body: string) => [...shopKeys.public, "quote", body] as const,

  me: ["shop", "me"] as const,
  myOrders: () => [...shopKeys.me, "orders"] as const,
  myOrder: (id: string) => [...shopKeys.me, "order", id] as const,
  lastAddress: () => [...shopKeys.me, "address"] as const,
  wishlist: () => [...shopKeys.me, "wishlist"] as const,
  wishlistIds: () => [...shopKeys.me, "wishlist-ids"] as const,
  alertIds: () => [...shopKeys.me, "alert-ids"] as const,

  staff: ["shop", "staff"] as const,
  staffList: (area: string, query = "") => [...shopKeys.staff, area, "list", query] as const,
  staffItem: (area: string, id: string) => [...shopKeys.staff, area, "item", id] as const,
  staffArea: (area: string) => [...shopKeys.staff, area] as const,
};
