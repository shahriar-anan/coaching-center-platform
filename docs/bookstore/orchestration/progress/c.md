# Agent C progress: cart, checkout, orders and money (API)

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. Brief: [../c-orders.md](../c-orders.md).

## Steps

| Step | State | Commit | Notes |
|---|---|---|---|
| 1 Quote | done, test-compile OK | 8d8d5c86 | `ShopQuoteService`, `ShopQuoteController`; no tests run |
| 2 Checkout and payment | done, test-compile OK | d49ad6e1 | `ShopCheckoutService`, `ShopOrderTx`, `ShopCheckoutController`, `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews`; no tests run |
| 3 Buyer views | done, test-compile OK | (see git log) | `ShopMyOrdersController`, `ShopMyOrderList`, `ShopReceiptPdf`; no tests run |
| 4 Staff orders | not started | | |
| 5 Customers, COD blocks, overview | not started | | |
| 6 Finance and payment records | not started | | |
| 7 Tests | not started | | |

## What changed

- Step 1: package `api/.../shop/orders/`: `ShopOrderKinds` (constants), `ShopCartItem`, `ShopQuoteRequest`, `ShopQuote` (with `Line`), `ShopQuoteService` (merge, delivery fee, COD rules, line problems), `ShopQuoteController` (`POST /api/v1/public/shop/quote`).
- Step 2: `ShopAddress`, `ShopCheckoutRequest`, `ShopOrderStarted`, `ShopStudent` (student-only check), `ShopOrderTx` (the writes, each in its own transaction), `ShopCheckoutService` (rules, payments, return and IPN), `ShopCheckoutController` (`POST /api/v1/shop/orders`, `.../{id}/pay`, `.../{id}/cancel`, `GET|POST .../{tranId}/return`, `POST .../{tranId}/ipn`), `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews` (the buyer's order in full), and the order line, timeline, courier and `ShopMyOrder` records.
- Step 3: `ShopMyOrderRow`, `ShopPaidPayment`, `ShopMyOrderList` (list, last address, paid payments), `ShopReceiptPdf` (Noto Bangla font, course logo), `ShopMyOrdersController` (`GET /api/v1/shop/orders`, `GET .../{id}`, `GET .../{id}/receipt.pdf`, `GET /api/v1/shop/last-address`).

## Money rules as built

- `shop_payments` has one row per SSLCommerz try (purpose FULL or DELIVERY_FEE). A new try cancels the earlier pending ones (as course orders do).
- The paid step locks the order row, then the payment row. A paid payment is left alone. An unreachable gateway writes nothing. A bad verdict marks the payment FAILED and leaves the order.
- A valid payment adds to `paid` and takes from `due`. A FULL payment on an AWAITING order takes stock (books locked in id order) and confirms it; a short book keeps the money and places the order with a `STOCK_SHORT` event. A DELIVERY_FEE payment places the order.
- A payment that arrives after the order was cancelled or expired keeps the money and adds a `REFUND_DUE` event for staff.
- The buyer's cancel is allowed only while AWAITING_PAYMENT or PLACED (`cannotCancel` otherwise); paid money adds a `REFUND_DUE` event.
- Return redirect outcome: a PAID payment gives `ok`; CANCELLED gives `cancelled`; anything else (FAILED or still PENDING) gives `failed`.

## Not done yet

- Step 4 onwards (staff orders, customers and COD blocks, overview, finance and payment records, tests).

## Needs orchestrator

- Shop routes in the order's `{id}` vs `{tranId}`: the callback path uses the payment's tran id, which the gateway appends. This matches the course callbacks and the security rules already in place.
- No new error key was needed in steps 1 to 3 (`priceChanged`, `statusStep`, `cannotCancel`, `pickupDisabled`, `deliveryArea`, `codDisabled`, `codBlocked`, `codTooManyOpen`, `notPublished`, `outOfStock`, `notEnoughStock`, `emptyCart`, `tooManyOfOne`, `stockBelowZero` all exist in the contract).
