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

## Not done yet

- Step 5 onwards (customers and COD blocks, overview, finance and payment records, tests).

## Needs orchestrator

- Shop routes in the order's `{id}` vs `{tranId}`: the callback path uses the payment's tran id, which the gateway appends. This matches the course callbacks and the security rules already in place.
- Contract line 145 says bulk SHIP "only sets the courier and status". I read this as: a packed delivery needs a courier (from the step or already set), and the tracking code is optional and can be typed later. A SHIP on an already SHIPPED order updates the courier or tracking code (event TRACKING), because no other route sets them.
- No new error key was needed in steps 1 to 4 (`priceChanged`, `statusStep`, `cannotCancel`, `pickupDisabled`, `deliveryArea`, `codDisabled`, `codBlocked`, `codTooManyOpen`, `notPublished`, `outOfStock`, `notEnoughStock`, `emptyCart`, `tooManyOfOne`, `stockBelowZero`, `courierInUse`, `courierRequired`, `refundTooHigh` all exist in the contract).
