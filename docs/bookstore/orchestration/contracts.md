# Bookstore contract

The single source of truth for every agent. JSON names are exactly as below. The web types file
`web/src/lib/api/shop/types.ts` (phase 0) mirrors section 4 word for word. If this file and the types file differ, stop and ask
the orchestrator.

## 1. General

- Money: JSON numbers in BDT. Book prices are whole taka; totals may have no decimals. Days `YYYY-MM-DD` (Dhaka); instants ISO UTC.
- Ids: UUID strings. Orders also have `orderNo`, for example `"BK-000123"` (prefix from settings, 6 digits from `shop_order_no_seq`).
- Pages: `page` is 0-based. Public book lists: 24 a page. Staff lists: 50 a page. A page answer is `{ items, total, page, hasMore }`
  unless stated.
- **The switch:** `app.shop.enabled` (env `SHOP_ENABLED`, default false). When off, every route below answers 404
  `RESOURCE_NOT_FOUND` (`ShopSwitchFilter`, prefixes in section 3). The web flag is `NEXT_PUBLIC_SHOP=1` (`shopEnabled` in
  `web/src/lib/config.ts`). When it is off, no link, menu item or cart button shows, and the `/books` pages show the not-found state.
- Signed-in student routes (`/api/v1/shop/**`) need role STUDENT; a staff token gets 403. Staff routes (`/api/v1/staff/shop/**`)
  check the permissions in section 5.
- Public routes read the caller when a token is sent (student price, `mine`, wishlist marks), as the blog likes do.

## 2. Errors

| Case | Status | Body |
|---|---|---|
| A bookstore rule refuses | 409 | `code: "SHOP_REFUSED"`, `message: "shopErrors.<key>"` |
| Bad request | 400 | `VALIDATION_FAILED` with field errors, as today |
| No permission | 403 | `ACCESS_DENIED` |
| Not signed in | 401 | as today |
| Missing, deleted, draft (for the public), or switch off | 404 | `RESOURCE_NOT_FOUND` |
| Upload too large | 413 | `FILE_TOO_LARGE` |

`ShopErrors.refuse("<key>")` throws the 409. The web shows `t(message)` when the message starts with `shopErrors.`. Every key is
in `web/src/i18n/messages/{en,bn}/shopErrors.ts` (phase 0). **Keys:**

`notPublished, outOfStock, notEnoughStock, tooManyOfOne, emptyCart, codDisabled, codBlocked, codTooManyOpen, pickupDisabled,
deliveryArea, alreadyPaid, paymentPending, cannotCancel, statusStep, courierRequired, refundTooHigh, publishNeedsCategory,
publishNeedsPrice, salePriceTooHigh, saleDates, discountDates, discountValue, categoryInUse, tagInUse, writerInUse, courierInUse,
setTooFew, setBookUnavailable, notCounted, stockBelowZero, importExpired, importHasErrors, reviewsOff, reviewNotBuyer,
reviewTextOff, sectionNeedsBooks, sectionNeedsTarget, priceChanged`

A new key needs the orchestrator (it edits `shopErrors.ts`). An agent that needs one lists it under "Needs orchestrator" in its report
and uses the closest existing key meanwhile.

## 3. Routes

Switch prefixes (`ShopSwitchFilter`): `/api/v1/public/shop`, `/api/v1/shop`, `/api/v1/staff/shop`.
Security (phase 0, `SecurityConfig`): `GET /api/v1/public/**` is already open. Phase 0 adds `POST /api/v1/public/shop/quote`, and
`GET`/`POST` `/api/v1/shop/orders/*/return` and `POST /api/v1/shop/orders/*/ipn` (SSLCommerz).

### 3.1 Public (agent B unless marked)

| Method and path | Answer |
|---|---|
| `GET /api/v1/public/shop/home` | `ShopHome` (visible sections and banners at the current time) |
| `GET /api/v1/public/shop/books?q&category&tag&writer&publisher&lang&min&max&inStock&sale&own&sort&page` | `BookPage` (`sort`: `RELEVANCE` default when `q`, else `NEWEST`; `BEST`, `PRICE_ASC`, `PRICE_DESC`, `DISCOUNT`) |
| `GET /api/v1/public/shop/suggest?q` | `Suggestions` (at most 6 books, 3 writers, 3 categories; `q` at least 2 characters, else empty) |
| `GET /api/v1/public/shop/books/{id}` | `BookDetail` |
| `GET /api/v1/public/shop/books/{id}/related` | `Related` |
| `GET /api/v1/public/shop/books/{id}/cover` · `/images/{imageId}` · `/sample` | image / image / PDF inline (the view copy when there is one); `Cache-Control: public, max-age=3600` |
| `GET /api/v1/public/shop/writers/{id}` | `WriterPage` |
| `GET /api/v1/public/shop/sets/{id}` | `SetDetail` |
| `GET /api/v1/public/shop/banners/{id}/image` | image |
| `GET /api/v1/public/shop/categories` | `CategoryCount[]` (published books only; empty categories left out) |
| `GET /api/v1/public/shop/tags` | `TagCount[]` |
| `GET /api/v1/public/shop/info` | `DeliveryInfo` plus `{ reviewsEnabled, reviewsOnCards }` as `ShopInfo` |
| **C:** `POST /api/v1/public/shop/quote` body `QuoteRequest` | `Quote` |
| **D:** `GET /api/v1/public/shop/books/{id}/reviews?page` | `ReviewPage` (10 a page) |

### 3.2 Signed-in student

| Method and path | Owner | Answer |
|---|---|---|
| `POST /api/v1/shop/orders` body `CheckoutRequest` | C | `OrderStarted` |
| `GET /api/v1/shop/orders` | C | `MyOrderRow[]` (newest first) |
| `GET /api/v1/shop/orders/{id}` | C | `MyOrder` (only the buyer's own; else 404) |
| `POST /api/v1/shop/orders/{id}/pay` | C | `OrderStarted` (only `AWAITING_PAYMENT`) |
| `POST /api/v1/shop/orders/{id}/cancel` | C | `MyOrder` (only `AWAITING_PAYMENT` or `PLACED`) |
| `GET /api/v1/shop/orders/{id}/receipt.pdf` | C | PDF (only when something was paid) |
| `GET /api/v1/shop/last-address` | C | `Address` or 204 |
| `GET`/`POST /api/v1/shop/orders/{id}/return`, `POST …/ipn` | C | SSLCommerz callbacks; the return redirects to `{webBase}/books/orders/{id}?payment=ok|failed|cancelled` |
| `GET /api/v1/shop/wishlist` | D | `BookCard[]` |
| `GET /api/v1/shop/wishlist/ids` | D | `string[]` |
| `PUT`/`DELETE /api/v1/shop/wishlist/{bookId}` | D | 204 |
| `GET /api/v1/shop/stock-alerts/ids` | D | `string[]` |
| `PUT`/`DELETE /api/v1/shop/stock-alerts/{bookId}` | D | 204 |
| `PUT /api/v1/shop/books/{id}/review` body `{ rating, body }` | D | `Review` (creates or replaces the caller's own) |
| `DELETE /api/v1/shop/books/{id}/review` | D | 204 |

### 3.3 Staff: catalogue, stock and discounts (agent A)

| Method and path | Permission | Answer |
|---|---|---|
| `GET /api/v1/staff/shop/categories` · `POST` · `PUT /{id}` · `DELETE /{id}` · `POST /order` `{ ids }` | view / EDIT / EDIT / PUBLISH / EDIT | `StaffCategory[]` / `StaffCategory` |
| `GET /api/v1/staff/shop/tags` · same verbs | same | `StaffTag` |
| `GET /api/v1/staff/shop/writers?q` · `POST` · `PUT /{id}` · `DELETE /{id}` | view / EDIT / EDIT / PUBLISH | `StaffWriter` |
| `GET /api/v1/staff/shop/publishers?q` | view | `string[]` (names in use, for suggestions) |
| `GET /api/v1/staff/shop/books?q&category&status&stock&sale&page` (`stock`: `LOW`, `OUT`, `COUNTED`, `MANUAL`) | view | page of `StaffBookRow` |
| `GET /api/v1/staff/shop/books/{id}` | view | `StaffBook` |
| `POST /api/v1/staff/shop/books` body `BookInput` | EDIT | `StaffBook` (status DRAFT) |
| `PUT /api/v1/staff/shop/books/{id}` body `BookInput` | EDIT (PUBLISH when published) | `StaffBook` |
| `POST /api/v1/staff/shop/books/{id}/publish` · `/hide` | PUBLISH | `StaffBook` |
| `DELETE /api/v1/staff/shop/books/{id}` | PUBLISH | 204 (soft delete) |
| `POST /api/v1/staff/shop/books/{id}/duplicate` | EDIT | `StaffBook` (a draft copy, title + " (copy)", no stock) |
| `PUT`/`DELETE /api/v1/staff/shop/books/{id}/cover` (multipart `file`) | EDIT | `StaffBook` |
| `POST /api/v1/staff/shop/books/{id}/images` (multipart) · `DELETE /images/{imageId}` · `POST /images/order` `{ ids }` | EDIT | `StaffBook` |
| `PUT`/`DELETE /api/v1/staff/shop/books/{id}/sample` (multipart PDF, at most 30 MB) | EDIT | `StaffBook` |
| `GET /api/v1/staff/shop/books/{id}/cover` · `/images/{imageId}` · `/sample` | view | file (drafts too) |
| `POST /api/v1/staff/shop/books/bulk` body `BulkInput` | per action (below) | `{ changed: number }` |
| `GET /api/v1/staff/shop/books.csv` | view | CSV (UTF-8 with BOM; columns of section 6) |
| `POST /api/v1/staff/shop/books/import/preview` (multipart CSV) | EDIT | `ImportPreview` |
| `POST /api/v1/staff/shop/books/import/{token}/commit` | EDIT | `{ created, updated }` (token lives 30 minutes; any error row refuses with `importHasErrors`) |
| `GET /api/v1/staff/shop/sets` · `GET /{id}` · `POST` · `PUT /{id}` · `POST /{id}/publish` · `/hide` · `DELETE /{id}` | view / view / EDIT / EDIT / PUBLISH / PUBLISH / PUBLISH | `StaffSet` |
| `GET /api/v1/staff/shop/stock/moves?bookId&page` | view | page of `StockMove` |
| `POST /api/v1/staff/shop/stock/adjust` body `{ bookId, delta, reason, note }` (`reason`: RECEIVED, DAMAGED, CORRECTION) | ORDERS | `StaffBookRow` |
| `PUT /api/v1/staff/shop/stock/{bookId}/manual` body `{ inStock: boolean }` | ORDERS | `StaffBookRow` (only books without a count) |
| `GET /api/v1/staff/shop/stock/low` | view | `StaffBookRow[]` (LOW and OUT, published) |
| `GET /api/v1/staff/shop/stock/alerts` | view | `AlertWaiting[]` (books with people waiting) |
| `GET /api/v1/staff/shop/discounts` · `POST` · `PUT /{id}` · `DELETE /{id}` | view / MONEY / MONEY / MONEY | `Discount` |

Bulk actions: `PUBLISH`, `HIDE` (PUBLISH); `CATEGORY` with `categoryId` (EDIT); `SALE_PERCENT` with `percent` 1–90 and optional `startsAt`/`endsAt`, and `CLEAR_SALE` (MONEY).

Stock rule: a book with a count adds a `shop_stock_moves` row for every change; the count never goes below 0 (`stockBelowZero`).
When a book goes from not buyable to buyable (count from 0 to more than 0, or manual Out to In, or published while in stock), call
`ShopRestock.bookAvailable(bookId)` (phase 0 interface; agent D implements it).

### 3.4 Staff: storefront and search (agent B)

| Method and path | Permission | Answer |
|---|---|---|
| `GET /api/v1/staff/shop/sections` · `POST` · `PUT /{id}` · `DELETE /{id}` · `POST /order` `{ ids }` | view / EDIT / EDIT / PUBLISH / EDIT | `StaffSection` |
| `GET /api/v1/staff/shop/banners` · `POST` (multipart: `image` + JSON part `data`) · `PUT /{id}` (same) · `DELETE /{id}` · `POST /order` | view / EDIT / EDIT / PUBLISH / EDIT | `StaffBanner` |
| `GET /api/v1/staff/shop/banners/{id}/image` | view | image |
| `GET /api/v1/staff/shop/storefront/preview?at=YYYY-MM-DD` | view | `ShopHome` as it would show on that day, including sections still hidden by EDIT-only users |
| `GET /api/v1/staff/shop/search-misses` · `DELETE /{query}` | view / EDIT | `SearchMiss[]` (top 50 by count) |

Showing a section or banner to the public (`visible: true`) needs PUBLISH; an EDIT-only user saves with `visible: false`, and the
server keeps it false.

### 3.5 Staff: orders, customers, money and overview (agent C)

| Method and path | Permission | Answer |
|---|---|---|
| `GET /api/v1/staff/shop/orders?status&payment&delivery&courier&from&to&q&page` (`status` may be `NEEDS_ACTION`) | ORDERS | page of `StaffOrderRow`, plus `counts: Record<OrderStatus | "NEEDS_ACTION", number>` |
| `GET /api/v1/staff/shop/orders/{id}` | ORDERS | `StaffOrder` |
| `POST /api/v1/staff/shop/orders/{id}/action` body `OrderAction` | ORDERS (MONEY for `CANCEL`, `REFUND`, `CASH_RECEIVED`) | `StaffOrder` |
| `POST /api/v1/staff/shop/orders/bulk` body `{ ids, action: "PACK" or "SHIP", courierId? }` (SHIP needs every tracking code typed later; bulk SHIP only sets the courier and status) | ORDERS | `{ changed, refused: { id, key }[] }` |
| `GET /api/v1/staff/shop/orders/{id}/invoice.pdf` · `/slip.pdf` | ORDERS | PDF |
| `GET /api/v1/staff/shop/orders/print.pdf?ids=a,b&kind=INVOICE|SLIP` | ORDERS | PDF (one page each) |
| `GET /api/v1/staff/shop/orders.csv?from&to&status` | ORDERS | CSV |
| `GET /api/v1/staff/shop/couriers` · `POST` · `PUT /{id}` · `DELETE /{id}` | view / MONEY | `Courier` |
| `GET /api/v1/staff/shop/customers?q&page` · `GET /{userId}` | ORDERS | page of `CustomerRow` / `CustomerDetail` |
| `GET /api/v1/staff/shop/cod-blocks` · `POST` `{ userId?, phone?, reason }` · `DELETE /{id}` | ORDERS / MONEY / MONEY | `CodBlock` |
| `GET /api/v1/staff/shop/overview` | view | `Overview` |

Book sales appear in Finance as source `BOOK_SALES` (income: online payments by `paid_at`, and COD and pickup cash by
`cash_received_at`; refunds as `BOOK_REFUNDS` expense), and in Payment records as kind `BOOK`, read-only, visible to the Master Admin.

### 3.6 Staff: reviews (agent D)

| Method and path | Permission | Answer |
|---|---|---|
| `GET /api/v1/staff/shop/reviews?status&bookId&page` | view | page of `StaffReview` |
| `POST /api/v1/staff/shop/reviews/{id}/approve` · `/hide` · `/feature` `{ featured }` | EDIT | `StaffReview` |
| `DELETE /api/v1/staff/shop/reviews/{id}` | PUBLISH | 204 |

### 3.7 Settings (phase 0, orchestrator)

`GET /api/v1/staff/shop/settings` (view) → `ShopSettings`; `PUT` (MONEY) body `ShopSettings` → `ShopSettings`. Stored in `site_settings`
under keys `shop.<field>`.

## 4. Shapes

```ts
type Lang = "BN" | "EN" | "BOTH";
type BookStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";
type Availability = "IN_STOCK" | "LOW" | "OUT_OF_STOCK";
type Badge = "NEW" | "BEST" | "SALE" | "OWN" | "LOW";
type PriceSource = "LIST" | "SALE" | "CAMPAIGN" | "STUDENT";
type Price = { price: number; listPrice: number; discountPercent: number; source: PriceSource; endsAt: string | null };
type WriterRef = { id: string; nameEn: string; nameBn: string };
type Rating = { average: number; count: number };           // average to 1 decimal

type BookCard = {
  id: string; title: string; subtitle: string | null; language: Lang; writers: WriterRef[];
  publisher: string | null; coverUrl: string | null; price: Price; availability: Availability;
  stockLeft: number | null;            // only when LOW
  badges: Badge[]; rating: Rating | null; // null when reviews are off, not on cards, or no reviews
  own: boolean; categoryId: string | null;
};
type NamedRef = { id: string; titleEn: string; titleBn: string };
type SetCard = { id: string; titleEn: string; titleBn: string; price: number; listTotal: number; save: number;
  books: { id: string; title: string; coverUrl: string | null }[]; available: boolean };
type DeliveryInfo = { insideFee: number; outsideFee: number; freeFrom: number | null; insideDaysEn: string; insideDaysBn: string;
  outsideDaysEn: string; outsideDaysBn: string; codEnabled: boolean; codAdvance: boolean; pickupEnabled: boolean;
  pickupAddressEn: string; pickupAddressBn: string; pickupHoursEn: string; pickupHoursBn: string };
type ShopInfo = DeliveryInfo & { reviewsEnabled: boolean; reviewsOnCards: boolean };
type BookDetail = BookCard & {
  category: NamedRef | null; tags: NamedRef[]; edition: string | null; publishedYear: number | null;
  updatedUpto: string | null; pages: number | null; isbn: string | null; description: string | null; // sanitized HTML
  contents: string | null;               // plain text, one line per entry
  images: { id: string; url: string }[]; sampleUrl: string | null; sets: SetCard[]; delivery: DeliveryInfo;
  reviewsEnabled: boolean;
};
type BookPage = { items: BookCard[]; total: number; page: number; hasMore: boolean; facets: Facets; didYouMean: string | null };
type Facets = {
  categories: (NamedRef & { count: number })[]; tags: (NamedRef & { count: number })[];
  writers: (WriterRef & { count: number })[];      // top 50 by count
  publishers: { name: string; count: number }[];  // top 50 by count
  languages: { value: Lang; count: number }[]; priceMin: number; priceMax: number;
  inStock: number; onSale: number; own: number;
};
type Suggestions = { books: { id: string; title: string; writers: string; coverUrl: string | null }[];
  writers: WriterRef[]; categories: NamedRef[] };
type Related = { boughtTogether: BookCard[]; byWriter: BookCard[]; inCategory: BookCard[] }; // up to 8 each, this book left out
type WriterPage = { writer: WriterRef & { aboutEn: string | null; aboutBn: string | null }; books: BookCard[] };
type SetDetail = SetCard & { descriptionEn: string | null; descriptionBn: string | null; booksFull: BookCard[] };
type CategoryCount = NamedRef & { count: number };
type TagCount = NamedRef & { count: number };
type SectionKind = "MANUAL" | "NEW" | "BEST" | "SALE" | "OWN" | "CATEGORY" | "TAG" | "SETS";
type SectionView = { id: string; kind: SectionKind; titleEn: string; titleBn: string;
  books: BookCard[] | null; sets: SetCard[] | null; seeAll: string | null };  // seeAll: a browse query string, e.g. "sort=NEWEST"
type BannerView = { id: string; titleEn: string; titleBn: string; subtitleEn: string | null; subtitleBn: string | null;
  imageUrl: string; linkUrl: string | null };
type ShopHome = { banners: BannerView[]; sections: SectionView[]; categories: CategoryCount[]; tags: TagCount[]; info: ShopInfo };

type CartItem = { bookId?: string; setId?: string; qty: number };   // exactly one of bookId, setId; qty 1–20
type DeliveryKind = "INSIDE" | "OUTSIDE" | "PICKUP";
type PaymentKind = "ONLINE" | "COD" | "PICKUP";
type QuoteRequest = { items: CartItem[]; deliveryKind: DeliveryKind | null };
type QuoteLine = { bookId: string | null; setId: string | null; title: string; coverUrl: string | null; unitPrice: number;
  listPrice: number; qty: number; lineTotal: number;
  problem: null | "GONE" | "OUT_OF_STOCK" | "NOT_ENOUGH_STOCK"; maxQty: number | null };
type Quote = { lines: QuoteLine[]; subtotal: number; listTotal: number; deliveryFee: number | null; freeFrom: number | null;
  total: number; codAllowed: boolean; pickupAllowed: boolean; codBlockedReason: null | "BLOCKED" | "TOO_MANY_OPEN" };
type Address = { recipientName: string; phone: string; district: string; area: string; addressLine: string };
type CheckoutRequest = Address & { items: CartItem[]; deliveryKind: DeliveryKind; paymentKind: PaymentKind; note: string | null;
  expectedTotal: number };            // refused with priceChanged when the server total differs
type OrderStarted = { orderId: string; orderNo: string; redirectUrl: string | null };

type OrderStatus = "AWAITING_PAYMENT" | "PLACED" | "CONFIRMED" | "PACKED" | "SHIPPED" | "DELIVERED" | "READY_FOR_PICKUP"
  | "COLLECTED" | "CANCELLED" | "RETURNED" | "EXPIRED";
type OrderLine = { bookId: string | null; setId: string | null; title: string; coverUrl: string | null; unitPrice: number;
  listPrice: number; qty: number; lineTotal: number };
type TimelineStep = { status: OrderStatus; at: string };
type CourierInfo = { name: string; trackingCode: string | null; trackingUrl: string | null };
type MyOrderRow = { id: string; orderNo: string; createdAt: string; status: OrderStatus; total: number; due: number;
  itemCount: number; coverUrl: string | null };
type MyOrder = MyOrderRow & { lines: OrderLine[]; address: Address | null; deliveryKind: DeliveryKind; paymentKind: PaymentKind;
  subtotal: number; listTotal: number; deliveryFee: number; paid: number; note: string | null; courier: CourierInfo | null;
  timeline: TimelineStep[]; canPay: boolean; canCancel: boolean; hasReceipt: boolean; cancelReason: string | null };
type OrderActionKind = "CONFIRM" | "PHONE_CONFIRMED" | "PACK" | "SHIP" | "DELIVER" | "READY_FOR_PICKUP" | "COLLECT"
  | "CASH_RECEIVED" | "CANCEL" | "REFUND" | "RETURN" | "NOTE" | "ADDRESS";
type OrderAction = { kind: OrderActionKind; courierId?: string; trackingCode?: string; reason?: string; amount?: number;
  note?: string; address?: Address; phoneConfirmed?: boolean };
type StaffOrderRow = { id: string; orderNo: string; createdAt: string; status: OrderStatus; buyerName: string; phone: string;
  district: string | null; deliveryKind: DeliveryKind; paymentKind: PaymentKind; total: number; due: number; itemCount: number;
  phoneConfirmed: boolean; risky: boolean };   // risky: the buyer has a returned order, or a COD block hit
type OrderEvent = { kind: string; status: OrderStatus | null; note: string | null; byName: string | null; at: string };
type StaffOrder = StaffOrderRow & { lines: OrderLine[]; address: Address | null; note: string | null; subtotal: number;
  listTotal: number; deliveryFee: number; paid: number; courier: CourierInfo | null; events: OrderEvent[];
  nextActions: OrderActionKind[];                 // allowed now for this caller
  cashReceivedAt: string | null; refundAmount: number | null; refundNote: string | null; cancelReason: string | null;
  buyer: { userId: string; name: string; orders: number; delivered: number; returned: number; cancelled: number; codBlocked: boolean } };
type Courier = { id: string; name: string; trackingUrl: string | null; active: boolean; position: number }; // trackingUrl may hold {code}
type CustomerRow = { userId: string; name: string; phone: string | null; orders: number; spent: number; delivered: number;
  returned: number; lastOrderAt: string | null; codBlocked: boolean };
type CustomerDetail = CustomerRow & { email: string | null; recent: StaffOrderRow[] };
type CodBlock = { id: string; userId: string | null; userName: string | null; phone: string | null; reason: string; at: string; byName: string };
type Overview = {
  sales: { today: { amount: number; orders: number }; days7: { amount: number; orders: number }; days30: { amount: number; orders: number } };
  needAction: { placed: number; toConfirmByPhone: number; toPack: number; toShip: number; readyForPickup: number };
  codDue: number; lowStock: StaffBookRow[]; outOfStock: number; topSellers: { book: StaffBookRow; units: number }[];
  searchMisses: SearchMiss[]; waiting: AlertWaiting[] };

type Review = { id: string; rating: number; body: string | null; authorName: string; createdAt: string; mine: boolean;
  featured: boolean; status: "PENDING" | "APPROVED" | "HIDDEN" };   // the public list carries APPROVED, plus the caller's own
type ReviewPage = { summary: { average: number; count: number; histogram: [number, number, number, number, number] };  // 1★..5★
  items: Review[]; hasMore: boolean;
  can: "YES" | "SIGN_IN" | "NOT_BUYER" | "OFF"; textAllowed: boolean };
type StaffReview = Review & { bookId: string; bookTitle: string; userId: string };

type StaffCategory = NamedRef & { position: number; books: number };
type StaffTag = NamedRef & { position: number; books: number };
type StaffWriter = WriterRef & { aboutEn: string | null; aboutBn: string | null; books: number };
type StaffBookRow = { id: string; title: string; writers: string; categoryId: string | null; status: BookStatus; coverUrl: string | null;
  listPrice: number; price: Price; stockQty: number | null; manualInStock: boolean; availability: Availability; lowStockLevel: number | null;
  sold30: number; updatedAt: string };
type StaffBook = StaffBookRow & {
  subtitle: string | null; language: Lang; writerIds: string[]; tagIds: string[]; publisher: string | null; edition: string | null;
  publishedYear: number | null; updatedUpto: string | null; pages: number | null; isbn: string | null; description: string | null;
  contents: string | null; aliases: string | null; salePrice: number | null; saleStartsAt: string | null; saleEndsAt: string | null;
  studentPrice: number | null; weightGrams: number | null; own: boolean; images: { id: string; url: string }[];
  sampleUrl: string | null; sampleName: string | null; publishedAt: string | null; createdAt: string };
type BookInput = { title: string; subtitle: string | null; language: Lang; categoryId: string | null; writerIds: string[];
  tagIds: string[]; publisher: string | null; edition: string | null; publishedYear: number | null; updatedUpto: string | null;
  pages: number | null; isbn: string | null; description: string | null; contents: string | null; aliases: string | null;
  listPrice: number; salePrice: number | null; saleStartsAt: string | null; saleEndsAt: string | null; studentPrice: number | null;
  weightGrams: number | null; own: boolean; stockCounted: boolean; stockQty: number | null; manualInStock: boolean;
  lowStockLevel: number | null };   // stockQty is used only when a count starts (a RECEIVED move); later changes go through /stock/adjust
type BulkInput = { ids: string[]; action: "PUBLISH" | "HIDE" | "CATEGORY" | "SALE_PERCENT" | "CLEAR_SALE";
  categoryId?: string; percent?: number; startsAt?: string | null; endsAt?: string | null };
type ImportPreview = { token: string; rows: { line: number; action: "CREATE" | "UPDATE"; title: string; errors: string[] }[];
  creates: number; updates: number; errors: number };
type StaffSet = SetCard & { descriptionEn: string | null; descriptionBn: string | null; status: BookStatus; bookIds: string[]; position: number };
type StockMove = { id: string; bookId: string; bookTitle: string; delta: number; after: number;
  reason: "RECEIVED" | "DAMAGED" | "CORRECTION" | "ORDER" | "CANCEL" | "RETURN" | "START"; orderNo: string | null; note: string | null;
  byName: string | null; at: string };
type AlertWaiting = { bookId: string; title: string; waiting: number; availability: Availability };
type DiscountScope = "ALL" | "CATEGORY" | "TAG" | "WRITER" | "BOOKS";
type Discount = { id: string; title: string; kind: "PERCENT" | "FIXED"; value: number; scope: DiscountScope; targetId: string | null;
  bookIds: string[]; startsAt: string | null; endsAt: string | null; active: boolean; books: number /* covered now */ };
type StaffSection = { id: string; kind: SectionKind; titleEn: string; titleBn: string; targetId: string | null; bookIds: string[];
  maxItems: number; visible: boolean; startsAt: string | null; endsAt: string | null; position: number };
type StaffBanner = { id: string; titleEn: string; titleBn: string; subtitleEn: string | null; subtitleBn: string | null;
  imageUrl: string; linkUrl: string | null; visible: boolean; startsAt: string | null; endsAt: string | null; position: number };
type SearchMiss = { query: string; count: number; lastAt: string };
type ShopSettings = {
  insideFee: number; outsideFee: number; freeFrom: number | null; insideDaysEn: string; insideDaysBn: string;
  outsideDaysEn: string; outsideDaysBn: string; codEnabled: boolean; codAdvance: boolean; codMaxOpen: number;
  codBlockAfterReturns: number | null; pickupEnabled: boolean; pickupAddressEn: string; pickupAddressBn: string;
  pickupHoursEn: string; pickupHoursBn: string; orderPrefix: string; invoiceFooterEn: string; invoiceFooterBn: string;
  lowStockDefault: number; newDays: number; bestCount: number; studentPriceEnabled: boolean;
  reviewsEnabled: boolean; reviewsWho: "BUYERS" | "SIGNED_IN"; reviewsModeration: "APPROVE_FIRST" | "PUBLISH_AT_ONCE";
  reviewsText: boolean; reviewsOnCards: boolean; homepageRow: boolean; homepageSectionId: string | null };
```

**Settings defaults** (when a key is missing): insideFee 60, outsideFee 120, freeFrom null, insideDays "1–2 days" / "১–২ দিন",
outsideDays "2–4 days" / "২–৪ দিন", codEnabled true, codAdvance true, codMaxOpen 2, codBlockAfterReturns 2, pickupEnabled true,
pickupAddress from `common.ts` location ("Binodpur Bazar, Motihar, Rajshahi" / "বিনোদপুর বাজার, মতিহার, রাজশাহী"), pickupHours
"10 AM – 6 PM" / "সকাল ১০টা – সন্ধ্যা ৬টা", orderPrefix "BK", invoiceFooter "", lowStockDefault 3, newDays 30, bestCount 10,
studentPriceEnabled false, reviewsEnabled true, reviewsWho BUYERS, reviewsModeration APPROVE_FIRST, reviewsText true,
reviewsOnCards true, homepageRow false, homepageSectionId null.

## 5. Permissions (phase 0, `ShopPermissionContributor`)

| Permission | Master Admin | System Admin |
|---|---|---|
| `SHOP_VIEW` (every staff GET) | ✓ | ✓ |
| `SHOP_EDIT` (drafts, catalogue edits, hidden storefront items, review approve and hide) | ✓ | ✓ |
| `SHOP_ORDERS` (order steps except money, stock adjust, customers, COD block list) | ✓ | ✓ |
| `SHOP_PUBLISH` (publish, hide, delete, make storefront items visible, delete reviews) | ✓ | – |
| `SHOP_MONEY` (prices of published books, discounts, cancel, refund, cash received, couriers, COD blocks, settings) | ✓ | – |

`ShopAccess.require(String permission)` (phase 0) throws `ACCESS_DENIED`. Every staff write records
`audit.record("SHOP_<THING>_<VERB>", "<ENTITY>", id)`; the action names are listed in each agent brief.

## 6. Rules every agent relies on (phase 0 services)

- **`ShopPricing.price(BookPriceRow row, PriceContext ctx)` → `Price`**, as PLAN.md section 5:
  - `PriceContext` carries "now" and whether the caller gets the student price.
  - `ShopPricing.context(UUID userIdOrNull)` builds it. Eligibility means the student price setting is on, and the user has an `lms_enrolments` row in an active state or an `offline_admissions` row that is active; phase 0 checks the exact column names.
  - Campaigns are read once per request (`ShopPricing.campaigns()`).
- **`ShopStock.availability(Integer stockQty, boolean manualInStock, Integer lowLevel, int defaultLow)`:**
  - null count → manual flag;
  - count 0 → `OUT_OF_STOCK`;
  - count ≤ low level → `LOW`;
  - otherwise `IN_STOCK`.
- **`ShopStock.move(bookId, delta, reason, orderId, note, actorId)`** takes a `FOR UPDATE` lock on the book and refuses below zero. It is used by A (adjust) and C (orders), and calls `ShopRestock.bookAvailable` when the book becomes buyable.
- **`ShopSettings.get()` / `put()`** read and write the typed settings.
- **`ShopNotices`** writes student notices. Kinds: `BOOK_ORDER_CONFIRMED`, `BOOK_ORDER_SHIPPED`, `BOOK_ORDER_READY`, `BOOK_ORDER_DELIVERED`, `BOOK_ORDER_CANCELLED`, `BOOK_BACK_IN_STOCK`. It writes `shop_order_id` or `shop_book_id` and `message_key` (unique per kind).
- **Staff notification kinds:** `BOOK_ORDER_NEW` (a new order needs action), `BOOK_STOCK_LOW`.
- **`ShopRestock`** is an interface with a no-op default bean; agent D adds the real one (`@Primary`), which notifies everyone waiting and marks them notified.
- **The search text:** `shop_books.search_text` holds the lower-cased title, subtitle, writers' names (both languages), publisher, ISBN and the other names. `ShopSearchText.refresh(bookId)` (phase 0) rebuilds it; A calls it after every save and every writer rename.
  - Search (B) uses `search_text ILIKE '%q%'` first, then pg_trgm `word_similarity(q, search_text) > 0.3` for typos, ranked by similarity.
  - "Did you mean" comes from the best title with similarity above 0.3 when the first query finds nothing.
- **CSV columns** (A, import and export): `id` (blank to create), `title`, `subtitle`, `writers` (names separated by `;`, created when unknown), `category` (English title, created when unknown), `tags` (`;`), `publisher`, `language` (BN, EN or BOTH), `edition`, `year`, `pages`, `isbn`, `updated_upto`, `list_price`, `sale_price`, `student_price`, `stock` (blank = not counted), `own` (yes/no), `aliases`, `description` (plain text).
  - An import never publishes; new books are drafts.
  - Rows match an existing book by `id`, else by ISBN.

## 7. Data (V118, phase 0)

`CREATE EXTENSION IF NOT EXISTS pg_trgm;` then:

- `shop_categories (id, title_en, title_bn, position, created_at, updated_at, deleted_at)`
- `shop_tags` (same columns)
- `shop_writers (id, name_en, name_bn, about_en, about_bn, created_at, updated_at, deleted_at)`
- `shop_books`
  - **identity and text:** id, title, subtitle, language, category_id FK, publisher, edition, published_year, updated_upto, pages, isbn, description, contents, aliases;
  - **prices:** list_price NUMERIC(12,2), sale_price, sale_starts_at, sale_ends_at, student_price;
  - **files:** cover_stored_name, cover_content_type, cover_byte_size; sample_stored_name, sample_original_name, sample_byte_size;
  - **stock and flags:** weight_grams, own BOOLEAN, stock_qty INT NULL, manual_in_stock BOOLEAN, low_stock_level INT NULL;
  - **status and audit:** status, published_at, search_text TEXT, created_by, updated_by, created_at, updated_at, deleted_at;
  - **checks:** status in (DRAFT, PUBLISHED, HIDDEN); language in (BN, EN, BOTH); prices ≥ 0; stock_qty ≥ 0;
  - **indexes:** GIN trigram on `search_text`; (status, published_at).
- `shop_book_writers (book_id, writer_id, position)`; `shop_book_tags (book_id, tag_id)`; `shop_book_images (id, book_id, stored_name, content_type, byte_size, position, created_at)`
- `shop_sets (id, title_en, title_bn, description_en, description_bn, price, status, position, created_by, created_at, updated_at, deleted_at)`; `shop_set_books (set_id, book_id, position)`
- `shop_discounts (id, title, kind, value, scope, target_id, starts_at, ends_at, active, created_by, created_at, updated_at, deleted_at)`; `shop_discount_books (discount_id, book_id)`
- `shop_stock_moves (id, book_id, delta, after_qty, reason, order_id NULL, note, created_by, created_at)`
- `shop_sections (id, kind, title_en, title_bn, target_id, max_items, visible, starts_at, ends_at, position, created_at, updated_at, deleted_at)`; `shop_section_books (section_id, book_id, position)`
- `shop_banners (id, title_en, title_bn, subtitle_en, subtitle_bn, image_stored_name, image_content_type, image_byte_size, link_url, visible, starts_at, ends_at, position, created_at, updated_at, deleted_at)`
- `shop_couriers (id, name, tracking_url, active, position, created_at, deleted_at)`
- `shop_orders`
  - **identity:** id, order_no BIGINT (sequence `shop_order_no_seq`), order_code VARCHAR(16) unique, user_id, status;
  - **delivery and payment:** delivery_kind, payment_kind, recipient_name, phone, district, area, address_line, note;
  - **money:** subtotal, list_total, delivery_fee, total, paid, due;
  - **staff fields:** courier_id, tracking_code, phone_confirmed, cash_received_at, cash_received_by, cancel_reason, refund_amount, refund_note, stock_taken BOOLEAN;
  - **times:** expires_at, created_at, updated_at.
- `shop_order_items (id, order_id, book_id NULL, set_id NULL, title, unit_price, list_price, qty, line_total)` (a set line takes stock from each of its books)
- `shop_order_events (id, order_id, kind, status, note, created_by NULL, created_at)`
- `shop_payments (id, order_id, tran_id unique, purpose 'FULL'|'DELIVERY_FEE', amount, status 'PENDING'|'PAID'|'FAILED'|'CANCELLED', val_id, method, raw_json, paid_at, created_at, updated_at)`
- `shop_reviews (id, book_id, user_id, rating 1–5, body, status, featured, created_at, updated_at, unique (book_id, user_id))`
- `shop_wishlist (user_id, book_id, created_at, pk (user_id, book_id))`; `shop_stock_alerts (user_id, book_id, created_at, notified_at, pk)`
- `shop_search_misses (query PK, count, last_at)`; `shop_cod_blocks (id, user_id NULL, phone NULL, reason, created_by, created_at, deleted_at)`
- `student_notices` gets `shop_order_id UUID NULL REFERENCES shop_orders`, `shop_book_id UUID NULL REFERENCES shop_books`, and the six kinds added to `student_notices_kind_check` (copied from its last definition).

Agents never add a migration. A schema need goes to the orchestrator (it owns V119+).

## As built (gate 1, 13 December 2026): read this before the web work

Where this differs from the sections above, this wins. `web/src/lib/api/shop/types.ts` is checked against real responses, and
`samples/*.json` beside this file holds one real response of every GET route (invented sample data).

- **Null fields are left out of responses.** Every nullable field is optional in the types: test with `== null` or `?? `, never `=== null`.
- **Dates.** Section and banner `startsAt`/`endsAt` are `YYYY-MM-DD` both ways, inclusive (Dhaka days). Sale and campaign dates are
  sent as `YYYY-MM-DD` (or an ISO instant) and returned as ISO instants.
- **Visibility.** When a user without PUBLISH saves a section or banner, the stored `visible` value is kept (a new one is hidden).
- **Banners** are `multipart/form-data` with a JSON part `data` (content type `application/json`) and a file part `image` (needed
  on create). Book cover, gallery, sample PDF and CSV import uploads use the part `file`.
- **Staff covers and images** have `/api/v1/staff/...` addresses that need the sign-in token; a plain `<img src>` will not load them.
  See how `lib/api/shop/client.ts` and other staff pages show protected pictures.
- **Payment kind** of a pickup order is `PICKUP`.
- **Checkout** with cash on delivery needs an online payment of the delivery charge first when `codAdvance` is on (the default): the
  answer then has a `redirectUrl`. If the gateway cannot be reached the call answers 503 and the order waits as `AWAITING_PAYMENT`
  (the buyer can pay from "My book orders").
- **`didYouMean`** is present only when a search found nothing and a close title exists.
- **Overview** book rows are `OverviewBook` (not `StaffBookRow`).
- **Bulk SHIP** needs a courier; tracking codes are optional. `SHIP` on an already shipped order updates the courier or tracking.
- **Refunds** can be recorded on cancelled, returned and expired orders, and when more was paid than the total.
- **Sets:** a new set needs `{ titleEn, titleBn, descriptionEn, descriptionBn, price, bookIds }`.
- **Import CSV** headers are the export's (`list_price`, `sale_price`, ...); a new book with no language is taken as Bangla.
