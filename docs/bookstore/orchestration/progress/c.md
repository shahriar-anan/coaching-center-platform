# Agent C progress: cart, checkout, orders and money (API)

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. Brief: [../c-orders.md](../c-orders.md).

## Steps

| Step | State | Commit | Notes |
|---|---|---|---|
| 1 Quote | done, test-compile OK | 8d8d5c86 | `ShopQuoteService`, `ShopQuoteController`; no tests run |
| 2 Checkout and payment | done, test-compile OK | d49ad6e1 | `ShopCheckoutService`, `ShopOrderTx`, `ShopCheckoutController`, `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews`; no tests run |
| 3 Buyer views | done, test-compile OK | f4b6cbd8 | `ShopMyOrdersController`, `ShopMyOrderList`, `ShopReceiptPdf`; no tests run |
| 4 Staff orders, printing, couriers | done, test-compile OK | 9f3a96d7 | `ShopStaffOrders`, `ShopStaffOrdersController`, `ShopStaffOrderTx`, `ShopOrderRules`, `ShopOrderPdfs`, `ShopPdfPen`, `ShopCouriers`, `ShopCourierController`; no tests run |
| 5 Customers, COD blocks, overview | done, test-compile OK | a3d09b88 | `ShopCustomers`, `ShopCustomerController`, `ShopCodBlocks`, `ShopOverviews`, `ShopOverviewController`; no tests run |
| 6 Finance and payment records | done, test-compile OK | 26ce2aed | `FinanceService` (BOOK_SALES, BOOK_REFUNDS), `PaymentRecordService` and `PaymentRecordController` (BOOK kind, read-only, SHOP_MONEY only); no tests run |
| 7 Tests | written, test-compile OK, NOT RUN | b8e9ad39 | six test files in `api/src/test/.../shop/orders` and the `// SHOP-C` block in `AuditLogIT`; nothing run |

## What changed

- Step 1: package `api/.../shop/orders/`: `ShopOrderKinds` (constants), `ShopCartItem`, `ShopQuoteRequest`, `ShopQuote` (with `Line`), `ShopQuoteService` (merge, delivery fee, COD rules, line problems), `ShopQuoteController` (`POST /api/v1/public/shop/quote`).
- Step 2: `ShopAddress`, `ShopCheckoutRequest`, `ShopOrderStarted`, `ShopStudent` (student-only check), `ShopOrderTx` (the writes, each in its own transaction), `ShopCheckoutService` (rules, payments, return and IPN), `ShopCheckoutController` (`POST /api/v1/shop/orders`, `.../{id}/pay`, `.../{id}/cancel`, `GET|POST .../{tranId}/return`, `POST .../{tranId}/ipn`), `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews` (the buyer's order in full), and the order line, timeline, courier and `ShopMyOrder` records.
- Step 3: `ShopMyOrderRow`, `ShopPaidPayment`, `ShopMyOrderList` (list, last address, paid payments), `ShopReceiptPdf` (Noto Bangla font, course logo), `ShopMyOrdersController` (`GET /api/v1/shop/orders`, `GET .../{id}`, `GET .../{id}/receipt.pdf`, `GET /api/v1/shop/last-address`).
- Step 4: `ShopStaffOrderTx` (one staff step per transaction, with its own checks, event, notice and audit `SHOP_ORDER_<KIND>`), `ShopOrderRules` (the allowed steps by status, delivery and payment), `ShopStaffOrders` (list with filters and counts, detail, action, bulk, PDFs, CSV), `ShopStaffOrdersController` (`GET /api/v1/staff/shop/orders`, `GET .../{id}`, `POST .../{id}/action`, `POST .../bulk`, `GET .../{id}/invoice.pdf`, `GET .../{id}/slip.pdf`, `GET .../print.pdf`, `GET /api/v1/staff/shop/orders.csv`), `ShopOrderPdfs` (invoice one page each; courier slip four to an A4 page), `ShopPdfPen` (shared PDF drawing), `ShopCouriers` and `ShopCourierController` (`GET|POST /api/v1/staff/shop/couriers`, `PUT|DELETE .../{id}`; delete refuses `courierInUse` when an order uses the courier, otherwise soft-deletes). Writes to couriers need SHOP_MONEY; the list needs SHOP_VIEW.
- Step 5: `ShopCustomers` (`GET /api/v1/staff/shop/customers?q&page`, `GET .../{userId}`), `ShopCodBlocks` and `ShopCustomerController` (`GET|POST /api/v1/staff/shop/cod-blocks`, `DELETE .../{id}`), `ShopOverviews` and `ShopOverviewController` (`GET /api/v1/staff/shop/overview`). RETURN adds one COD block on the account when the buyer reaches `codBlockAfterReturns` returned orders (reason "returned orders", audit `SHOP_COD_BLOCK_CREATED`).
- Step 6: `FinanceService` gets `BOOK_SALES` (income) and `BOOK_REFUNDS` (expense). `PaymentRecordService` lists a read-only `BOOK` kind; `PaymentRecordController` adds it for SHOP_MONEY holders only.
- Step 7: tests, see below.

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

## Tests (written, compiled, not run)

- `ShopQuoteIT`: the lines are summed and the inside fee added; a sold-out book is listed with `OUT_OF_STOCK` and left out of the subtotal; a draft book is `GONE`; a quantity above stock is `NOT_ENOUGH_STOCK`.
- `ShopCheckoutIT`: an online checkout starts an `AWAITING_PAYMENT` order with a pending FULL payment and no stock taken; an empty cart is refused (`emptyCart`); a sold-out book (`outOfStock`); a changed total (`priceChanged`); a blocked buyer cannot pay on delivery (`codBlocked`).
- `ShopOrderCallbackIT` (fake gateway only): IPN then return confirms the order, takes stock and pays the total; a repeated IPN does not pay twice; an invalid verdict leaves the order awaiting payment; an unreachable gateway writes nothing; a payment after cancel records `REFUND_DUE`.
- `ShopStaffOrderIT` (HTTP): CONFIRM takes stock and writes one event; a wrong step is 409; a System Admin cannot CANCEL (403); the Master Admin's cancel restores the stock; a courier in use cannot be deleted (409); the order list returns the NEEDS_ACTION count.
- `ShopOverviewIT` (HTTP): the `placed` count rises by one; the COD due rises by a delivered COD order's total; a book at its low level is listed.
- `ShopOrderTestLogin` (helper): a staff account with a known password, logged in for a bearer token.
- `AuditLogIT`: the `// SHOP-C` block lists every new route (the test compares the set with the OpenAPI document).

## Not done yet

- Nothing has been run: no API test, no dev server, no database. Every test class is compile-checked only.
- Tests not written: the buyer's checkout and pay over HTTP (the callback tests call the service); a COD order over HTTP; bulk PACK and SHIP; PDF and CSV content; the finance BOOK_SALES figures; the payment-records BOOK rows.
- The staff PDFs and CSV are compiled but not checked against a real document.

## Needs orchestrator

- Shop routes in the order's `{id}` vs `{tranId}`: the callback path uses the payment's tran id, which the gateway appends. This matches the course callbacks and the security rules already in place.
- Contract line 145 says bulk SHIP "only sets the courier and status". I read this as: a packed delivery needs a courier (from the step or already set), and the tracking code is optional and can be typed later. A SHIP on an already SHIPPED order updates the courier or tracking code (event TRACKING), because no other route sets them.
- Overview rows: the contract type `StaffBookRow` belongs to the books agent and is not on this branch, so the overview returns its own `ShopOverview.Book` with the fields it shows (id, title, status, coverUrl, stockQty, manualInStock, availability, sold30). It has no writers, price or category. Swap to `StaffBookRow` when the books record is merged.
- `CustomerRow.spent` is paid money less refund amounts (the contract does not define it). Customers are the users with at least one order.
- Overview sales count COD and pickup cash as the order total less its PAID payments on the day it was received (the cash amount itself is not stored). Refunds are not taken off the sales figures.
- Overview `needAction.toConfirmByPhone` counts COD orders in PLACED without the phone confirmation (the contract does not define it).
- Finance: `BOOK_SALES` and `BOOK_REFUNDS` are read from `FinanceService.BOOK_PARTS`, a second map, because `PARTS` already holds the ten entries `Map.of` allows. Refunds are dated by the last REFUND event on the order.
- Payment records: the `BOOK` rows use item_type `BOOK`, which the web page does not know yet. Not in `KINDS`, so no correction is offered.
- `LmsFinanceIT` reads the finance sources; the two new sources only appear when a book row exists. It was not run.
- The automatic COD block after returns blocks by account only (not by phone), with reason "returned orders".
- No new error key was needed in steps 1 to 4 (`priceChanged`, `statusStep`, `cannotCancel`, `pickupDisabled`, `deliveryArea`, `codDisabled`, `codBlocked`, `codTooManyOpen`, `notPublished`, `outOfStock`, `notEnoughStock`, `emptyCart`, `tooManyOfOne`, `stockBelowZero`, `courierInUse`, `courierRequired`, `refundTooHigh` all exist in the contract).
