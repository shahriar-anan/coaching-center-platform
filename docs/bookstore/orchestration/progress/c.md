# Agent C progress: cart, checkout, orders and money (API)

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. Brief: [../c-orders.md](../c-orders.md).

## Steps

| Step | State | Commit | Notes |
|---|---|---|---|
| 1 Quote | done, test-compile OK | 8d8d5c86 | `shop/orders/ShopQuoteService`, `ShopQuoteController`; no tests run |
| 2 Checkout and payment | done, test-compile OK | (see git log) | `ShopCheckoutService`, `ShopOrderTx`, `ShopCheckoutController`, `ShopOrderRecheck`, `ShopOrderExpiry`, `ShopOrderViews`; no tests run |

## What changed

- Step 1: new package `api/.../shop/orders/`: `ShopOrderKinds` (constants), `ShopCartItem`, `ShopQuoteRequest`, `ShopQuote` (with `Line`), `ShopQuoteService` (merge, delivery fee, COD rules, line problems), `ShopQuoteController` (`POST /api/v1/public/shop/quote`).

## Not done yet

- Steps 2 to 7 (checkout and payment, buyer views, staff orders, customers and overview, finance and payment records, tests).

## Needs orchestrator

- (none yet)

## Step 2 notes (checkout and payment)

- Routes: `POST /api/v1/shop/orders` (201, `ShopOrderStarted`), `POST /api/v1/shop/orders/{id}/pay`, `POST /api/v1/shop/orders/{id}/cancel` (returns `ShopMyOrder`), `GET|POST /api/v1/shop/orders/{tranId}/return` (302 to `{origin}/books/orders/{orderId}?payment=ok|failed|cancelled`), `POST /api/v1/shop/orders/{tranId}/ipn`. The `{tranId}` in the callback is the payment's tran id, as the gateway appends it.
- Money: `shop_payments` holds one row per SSLCommerz try (FULL or DELIVERY_FEE). The paid step locks the order, then the payment. Stock is taken at CONFIRMED only, with the books locked in id order. A short book keeps the money and the order is PLACED with a `STOCK_SHORT` event.
- Scheduled: `ShopOrderRecheck` every 10 minutes (as `LmsOrderRecheck`); `ShopOrderExpiry` daily at 00:05 Dhaka (as the brief says).
