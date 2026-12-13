# Agent C progress: cart, checkout, orders and money (API)

Worktree `F:\cc-wt\shop-c`, branch `shop/c-orders`. Brief: [../c-orders.md](../c-orders.md).

## Steps

| Step | State | Commit | Notes |
|---|---|---|---|
| 1 Quote | done, test-compile OK | (see git log) | `shop/orders/ShopQuoteService`, `ShopQuoteController`; no tests run |

## What changed

- Step 1: new package `api/.../shop/orders/`: `ShopOrderKinds` (constants), `ShopCartItem`, `ShopQuoteRequest`, `ShopQuote` (with `Line`), `ShopQuoteService` (merge, delivery fee, COD rules, line problems), `ShopQuoteController` (`POST /api/v1/public/shop/quote`).

## Not done yet

- Steps 2 to 7 (checkout and payment, buyer views, staff orders, customers and overview, finance and payment records, tests).

## Needs orchestrator

- (none yet)
