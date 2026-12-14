# Agent C: cart, checkout, orders and money API

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. API only. **This is real-money code: mirror the course order code exactly.** Read
README.md, contracts.md (mainly 3.1 quote, 3.2, 3.5, 4, 6) and PLAN.md sections 4 and 5 first.

## Files you own
- `api/src/main/java/com/coachingcenter/api/shop/orders/**` (new)
- `api/src/test/java/com/coachingcenter/api/shop/orders/**` (new ITs; written, not run)
- `api/src/main/java/com/coachingcenter/api/finance/FinanceService.java`: add sources `BOOK_SALES` and `BOOK_REFUNDS` only, the same way `COURSE_PAYMENTS` / `COURSE_REFUNDS` were added (constants, source list, SQL)
- `api/src/main/java/com/coachingcenter/api/offline/PaymentRecord*.java`: a read-only `BOOK` kind, visible to the Master Admin, as course rows are
- `AuditLogIT.java`: your `// SHOP-C` block only
- `docs/bookstore/orchestration/progress/c.md`

## Use, do not change
`shop/*` foundation (`ShopPricing`, `ShopStock.move`, `ShopSettings`, `ShopNotices`, `ShopAccess`, `ShopErrors`); `exams/LiveExamPaymentGateway`
(use the `Checkout` constructor with `callbackPath = "/api/v1/shop/orders"` and `productCategory = "book"`), `auth/StudentPhoneGuard`,
`staffnotifications/StaffNotificationWriter`. **Copy, step by step:** `lms/money/LmsOrderService`, `LmsOrderTx`, `LmsOrderController`
(callbacks, recheck, idempotency, amount check against the stored payment, `tran_id` format), `LmsOrderRecheck`, `LmsDailyJob` (expiry),
`LmsReceiptPdf` (PDF with Bangla font).

## Steps (commit after each)

1. **Quote** (`POST /api/v1/public/shop/quote`, public).
   - Lines for books and sets. A set's availability means all its books are buyable, and its stock is the minimum over its books.
   - **Problems:** GONE (missing or not published), OUT_OF_STOCK, NOT_ENOUGH_STOCK with `maxQty`.
   - **Prices** from `ShopPricing` with the caller's context (the token if sent). `listTotal` is the sum of list price × qty (sets: their `listTotal`).
   - **Delivery fee** by kind from settings: PICKUP 0; free when `freeFrom` is set and `subtotal ≥ freeFrom`.
   - **codAllowed:** settings on, the caller not blocked (by user or by phone of their last address), and fewer open COD orders than `codMaxOpen`. Open means PLACED, CONFIRMED, PACKED or SHIPPED with payment kind COD.
   - Commit: "Bookstore API: cart quote".
2. **Checkout and payment.**
   - `POST /api/v1/shop/orders`. Refuse with the matching key:
     - `emptyCart`; `tooManyOfOne` (qty > 20);
     - `outOfStock` / `notEnoughStock`;
     - `deliveryArea` (INSIDE needs district "Rajshahi"; PICKUP needs payment kind PICKUP and `pickupEnabled`, else `pickupDisabled`);
     - `codDisabled` / `codBlocked` / `codTooManyOpen`;
     - `priceChanged` when `expectedTotal` differs from the server total.
   - Phone through `StudentPhoneGuard` as course orders do. The order and items keep a copy of titles and prices.
   - **ONLINE:** status AWAITING_PAYMENT; a `shop_payments` row purpose FULL for `total`; `redirectUrl` from the gateway; `expires_at` = now + 24 h.
   - **COD with `codAdvance` and a fee > 0:** AWAITING_PAYMENT, payment purpose DELIVERY_FEE for the fee, the rest `due`. COD without an advance or with a zero fee: PLACED at once, `due = total`.
   - **PICKUP:** PLACED, `due = total`.
   - Callbacks `return` / `ipn` exactly as the course order controller does (verify with the gateway, compare amount and currency with the stored payment, idempotent).
     - On success: `paid += amount`, `due -= amount`.
     - Then status CONFIRMED for FULL (take stock now: `ShopStock.move(-qty, "ORDER")` for each book, with sets taking from each book), or PLACED for DELIVERY_FEE.
     - If stock is short at that moment, keep the money, set PLACED, and add an event "stock short at payment" for staff.
   - The return redirects to the web as contracts 3.2.
   - `pay` (retry) for AWAITING_PAYMENT not expired; `cancel` by the buyer for AWAITING_PAYMENT or PLACED (no stock was taken; a paid delivery fee is not refunded automatically: event "refund due" for staff).
   - The daily job marks unpaid orders past `expires_at` EXPIRED.
   - `ShopNotices` on CONFIRMED.
   - Staff notification `BOOK_ORDER_NEW` when an order reaches PLACED or CONFIRMED.
   - Commit: "Bookstore API: checkout and SSLCommerz payment".
3. **Buyer views:** list, detail (timeline from `shop_order_events`), receipt PDF (amounts paid; order code; items), last address (from the newest order). Commit: "Bookstore API: my book orders and receipts".
4. **Staff orders.**
   - List with filters and counts, detail with `nextActions` computed from status, delivery kind and the caller's permissions.
   - **Actions (contracts `OrderAction`):**
     - CONFIRM: PLACED → CONFIRMED, takes stock, refuses `notEnoughStock`;
     - PHONE_CONFIRMED: toggles the flag;
     - PACK: CONFIRMED → PACKED (delivery only);
     - SHIP: PACKED → SHIPPED, needs a courier (`courierRequired`), tracking optional;
     - DELIVER: SHIPPED → DELIVERED;
     - READY_FOR_PICKUP: CONFIRMED → READY_FOR_PICKUP (pickup only);
     - COLLECT: READY_FOR_PICKUP → COLLECTED, and records cash received for the due;
     - CASH_RECEIVED: for DELIVERED COD orders, sets `cash_received_at`, `paid += due`, `due = 0`;
     - CANCEL: from any status before SHIPPED; gives stock back if taken; needs a reason;
     - REFUND: records `refund_amount` ≤ `paid` (`refundTooHigh`) and a note; money is returned by hand on the SSLCommerz panel;
     - RETURN: SHIPPED or DELIVERED → RETURNED; stock back;
     - NOTE: adds an event;
     - ADDRESS: edits the address before SHIPPED.
   - A wrong step refuses `statusStep`. Every action adds an event and an audit row `SHOP_ORDER_<KIND>`.
   - Student notices on SHIPPED, READY_FOR_PICKUP, DELIVERED and CANCELLED.
   - **Bulk** PACK / SHIP. **PDFs:** invoice (A4: centre name and address, order code, buyer, items, totals, paid and due, footer from settings) and slip (A6-sized blocks, four to an A4 page: recipient, phone, address, order code, COD amount to collect, weight); bulk print. **CSV export.**
   - **Couriers** CRUD (in use: refuse `courierInUse` on delete; deactivate instead).
   - `risky` on rows: the buyer has a RETURNED order, or a COD block matches.
   - Commit: "Bookstore API: staff orders, printing and couriers".
5. **Customers and COD blocks; overview.**
   - Customers: people with at least one order. Blocks by account or phone; `codBlockAfterReturns` blocks automatically after that many RETURNED orders (at RETURN time, with reason "returned orders").
   - **Overview** as contracts `Overview`: sales by paid money, Dhaka days; COD due is the sum of `due` on DELIVERED COD orders without cash received; low and out of stock from `shop_books`; top sellers in 30 days; search misses top 5; waiting top 5.
   - Commit: "Bookstore API: customers, COD blocks and overview".
6. **Finance and Payment records.**
   - `BOOK_SALES`: online payments by `paid_at`, and cash by `cash_received_at` (the due collected).
   - `BOOK_REFUNDS` as expense.
   - The Payment records `BOOK` kind, read-only.
   - Commit: "Finance and payment records: book sales".
7. **Tests** (written, compiled, not run):
   - `ShopQuoteIT`: prices, fees, free delivery, COD rules.
   - `ShopCheckoutIT`: each refusal; ONLINE start; COD advance; PICKUP.
   - `ShopOrderCallbackIT`: copy the course callback IT with the fake gateway. Paid → CONFIRMED and stock taken; repeat callback idempotent; wrong amount refused.
   - `ShopStaffOrderIT`: each step and wrong steps; cancel gives stock back; MONEY-only actions 403 for System Admin.
   - `ShopOverviewIT`.
   - Add your routes to `AuditLogIT` (`// SHOP-C`).
   - Commit: "Bookstore API: order tests".

Compile after every step: `shop-mvn.ps1 -Agent C -Goal test-compile`.
