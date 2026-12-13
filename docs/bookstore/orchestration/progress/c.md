# Agent C progress: cart, checkout, orders and money (API)

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. Brief: [../c-orders.md](../c-orders.md).

## Steps

| Step | State | Commit | Notes |
|---|---|---|---|
| 1 Quote | done, test-compile OK | 8d8d5c86 | `ShopQuoteService`, `ShopQuoteController`; no tests run |
| 2 Checkout and payment | done, test-compile OK | d49ad6e1 | `ShopCheckoutService`, `ShopOrderTx`, `ShopCheckoutController`, `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews`; no tests run |
| 3 Buyer views | done, test-compile OK | f4b6cbd8 | `ShopMyOrdersController`, `ShopMyOrderList`, `ShopReceiptPdf`; no tests run |
| 4 Staff orders, printing, couriers | done, test-compile OK | (see git log) | `ShopStaffOrders`, `ShopStaffOrdersController`, `ShopStaffOrderTx`, `ShopOrderRules`, `ShopOrderPdfs`, `ShopPdfPen`, `ShopCouriers`, `ShopCourierController`; no tests run |
| 5 Customers, COD blocks, overview | not started | | |
| 6 Finance and payment records | not started | | |
| 7 Tests | not started | | |

## What changed

- Step 1: package `api/.../shop/orders/`: `ShopOrderKinds` (constants), `ShopCartItem`, `ShopQuoteRequest`, `ShopQuote` (with `Line`), `ShopQuoteService` (merge, delivery fee, COD rules, line problems), `ShopQuoteController` (`POST /api/v1/public/shop/quote`).
- Step 2: `ShopAddress`, `ShopCheckoutRequest`, `ShopOrderStarted`, `ShopStudent` (student-only check), `ShopOrderTx` (the writes, each in its own transaction), `ShopCheckoutService` (rules, payments, return and IPN), `ShopCheckoutController` (`POST /api/v1/shop/orders`, `.../{id}/pay`, `.../{id}/cancel`, `GET|POST .../{tranId}/return`, `POST .../{tranId}/ipn`), `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews` (the buyer's order in full), and the order line, timeline, courier and `ShopMyOrder` records.
- Step 3: `ShopMyOrderRow`, `ShopPaidPayment`, `ShopMyOrderList` (list, last address, paid payments), `ShopReceiptPdf` (Noto Bangla font, course logo), `ShopMyOrdersController` (`GET /api/v1/shop/orders`, `GET .../{id}`, `GET .../{id}/receipt.pdf`, `GET /api/v1/shop/last-address`).
- Step 4: `ShopStaffOrderTx` (one staff step per transaction, with its own checks, event, notice and audit `SHOP_ORDER_<KIND>`), `ShopOrderRules` (the allowed steps by status, delivery and payment), `ShopStaffOrders` (list with filters and counts, detail, action, bulk, PDFs, CSV), `ShopStaffOrdersController` (`GET /api/v1/staff/shop/orders`, `GET .../{id}`, `POST .../{id}/action`, `POST .../bulk`, `GET .../{id}/invoice.pdf`, `GET .../{id}/slip.pdf`, `GET .../print.pdf`, `GET /api/v1/staff/shop/orders.csv`), `ShopOrderPdfs` (invoice one page each; courier slip four to an A4 page), `ShopPdfPen` (shared PDF drawing for the receipt and the staff PDFs), `ShopCouriers` and `ShopCourierController` (`GET|POST /api/v1/staff/shop/couriers`, `PUT|DELETE .../{id}`; delete refuses `courierInUse` when an order uses the courier, otherwise soft-deletes). Writes to couriers need SHOP_MONEY; the list needs SHOP_VIEW.

## Money rules as built

- `shop_payments` has one row per SSLCommerz try (purpose FULL or DELIVERY_FEE). A new try cancels the earlier pending ones (as course orders do).
- The paid step locks the order row, then the payment row. A paid payment is left alone. An unreachable gateway writes nothing. A bad verdict marks the payment FAILED and leaves the order.
- A valid payment adds to `paid` and takes from `due`. A FULL payment on an AWAITING order takes stock (books locked in id order) and confirms it; a short book keeps the money and places the order with a `STOCK_SHORT` event. A DELIVERY_FEE payment places the order.
- A payment that arrives after the order was cancelled or expired keeps the money and adds a `REFUND_DUE` event for staff.
- The buyer's cancel is allowed only while AWAITING_PAYMENT or PLACED (`cannotCancel` otherwise); paid money adds a `REFUND_DUE` event.
- Return redirect outcome: a PAID payment gives `ok`; CANCELLED gives `cancelled`; anything else (FAILED or still PENDING) gives `failed`.
- Staff CONFIRM takes stock (refuses `notEnoughStock`). Stock is given back on CANCEL and RETURN only when it was taken. CANCEL needs a reason; REFUND needs an amount of at most the paid total, and only for CANCELLED or RETURNED orders (`refundTooHigh`). CASH_RECEIVED needs a COD order that has a due amount.
- Staff CANCEL, REFUND and CASH_RECEIVED need SHOP_MONEY; the list, detail and other steps need SHOP_ORDERS (checked in `ShopStaffOrders` before the transaction starts).
- Bulk PACK and SHIP run each order in its own transaction; a refused order is listed with its key and the rest still go through.

- Step 5: `ShopCustomers` (`GET /api/v1/staff/shop/customers?q&page`, `GET ./{userId}`), `ShopCodBlocks` and `ShopCustomerController` (`GET|POST /api/v1/staff/shop/cod-blocks`, `DELETE ./{id}`), `ShopOverviews` and `ShopOverviewController` (`GET /api/v1/staff/shop/overview`). RETURN now adds one COD block on the account when the buyer reaches `codBlockAfterReturns` returned orders (reason "returned orders", audit `SHOP_COD_BLOCK_CREATED`).

## Not done yet

- Step 7 (tests, written and compiled, not run).

## Needs orchestrator

- Finance: `BOOK_SALES` and `BOOK_REFUNDS` are read from `FinanceService.BOOK_PARTS`, a second map, because `PARTS` already holds the ten entries `Map.of` allows. Refunds are dated by the last REFUND event on the order (the refund step overwrites the amount, so the latest event matches the latest amount).
- Payment records: the `BOOK` rows use item_type `BOOK`, which the web page does not know yet; the page should show them as read-only book sales. Not in `KINDS`, so no correction is offered (the brief says read-only).
- `LmsFinanceIT` reads the finance sources; the two new sources only appear when a book row exists, but it was not run.

- Overview rows: the contract type `StaffBookRow` belongs to the books agent and is not on this branch, so the overview returns its own `ShopOverview.Book` with the fields it shows (id, title, status, coverUrl, stockQty, manualInStock, availability, sold30). It has no writers, price or category. Swap to `StaffBookRow` when the books record is merged.
- `CustomerRow.spent` is paid money less refund amounts (the contract does not define it). Customers are the users with at least one order.
- Overview sales count COD and pickup cash as the order total less its PAID payments on the day it was received (the cash amount itself is not stored). Refunds are not taken off the sales figures.
- Overview `needAction.toConfirmByPhone` counts COD orders in PLACED without the phone confirmation (the contract does not define it).

- Shop routes in the order's `{id}` vs `{tranId}`: the callback path uses the payment's tran id, which the gateway appends. This matches the course callbacks and the security rules already in place.
- Contract line 145 says bulk SHIP "only sets the courier and status". I read this as: a packed delivery needs a courier (from the step or already set), and the tracking code is optional and can be typed later. A SHIP on an already SHIPPED order updates the courier or tracking code (event TRACKING), because no other route sets them.
- No new error key was needed in steps 1 to 4 (`priceChanged`, `statusStep`, `cannotCancel`, `pickupDisabled`, `deliveryArea`, `codDisabled`, `codBlocked`, `codTooManyOpen`, `notPublished`, `outOfStock`, `notEnoughStock`, `emptyCart`, `tooManyOfOne`, `stockBelowZero`, `courierInUse`, `courierRequired`, `refundTooHigh` all exist in the contract).
