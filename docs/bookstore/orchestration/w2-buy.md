# Agent W2: cart, checkout, orders, wishlist and reviews (web)

Worktree `F:\cc-wt\shop-w2`, branch `shop/w2-buy`. Web only. **Checkout is real-money UI: be exact.** Read README.md, PLAN.md
sections 3.3 (buy card), 3.5, 4 and 5, and contracts.md sections 1–4 first.

## Files you own
- `web/src/components/shop/buy/**` (the stubs are yours: keep their exported names and props)
- `web/src/lib/api/shop/buy.ts` (hooks for the quote, the student routes of contracts 3.2, and reviews 3.1 D)
- `web/src/i18n/messages/{en,bn}/shopBuy.ts`
- The six book kinds in `web/src/i18n/messages/{en,bn}/notices.ts` (`BOOK_ORDER_CONFIRMED`, `BOOK_ORDER_SHIPPED`, `BOOK_ORDER_READY`, `BOOK_ORDER_DELIVERED`, `BOOK_ORDER_CANCELLED`, `BOOK_BACK_IN_STOCK`): follow the shape of the kinds already there
- `web/tests/shop-w2/**`
- `docs/bookstore/orchestration/progress/w2.md`

## Use, do not change
The kit, `lib/api/shop/{types,keys,client}.ts`, `lib/shop/cart.ts` (`useCart`), `useSession`, `safeStudentNext` (sign-in return
path), the existing district list (find it with `grep -rn "Rajshahi" web/src/lib`; if there is none, put the 64 districts in
`components/shop/buy/districts.ts`).

## Stubs you fill
| File | Export | Where |
|---|---|---|
| `cart-button.tsx` | `CartButton` | header (shows only when `count > 0`) |
| `add-to-cart.tsx` | `AddToCart({ item, available, maxQty?, variant })` (`item: { kind: "BOOK" or "SET", id }`; `variant: "card" or "page" or "bar"`) | cards, book page, set page |
| `wishlist-heart.tsx` | `WishlistHeart({ bookId })` | book page, cards |
| `notify-me.tsx` | `NotifyMe({ bookId })` | book page |
| `book-reviews.tsx` | `BookReviews({ bookId })` | book page Reviews tab |
| `cart-page.tsx` | `CartPage` | `/books/cart` |
| `checkout-page.tsx` | `CheckoutPage` | `/books/checkout` |
| `orders-page.tsx` | `MyBookOrders` | `/books/orders` |
| `order-page.tsx` | `MyBookOrder({ id })` | `/books/orders/<id>` |
| `saved-page.tsx` | `SavedBooks` | `/books/saved` and the "Books" tab of `/wishlist` |

## Steps (commit after each)

1. **Hooks and messages.**
   - `buy.ts`: `useQuote(items, delivery)` (POST, keyed by the cart contents); `usePlaceOrder`; `useMyOrders`; `useMyOrder`; `usePayOrder`; `useCancelOrder`; `useLastAddress`; `useWishlistIds`; `useToggleWishlist`; `useWishlist`; `useAlertIds`; `useToggleAlert`; `useReviews(bookId)`; `useSaveReview`; `useDeleteReview`.
   - Wishlist and alert ids load only when signed in. A visitor's heart and Notify me go to sign-in with the return path.
   - Commit.
2. **Small parts:** `CartButton` (count badge, 44 px), `AddToCart` (quantity stepper on `page`; "Added" feedback; "Go to cart"), `WishlistHeart`, `NotifyMe`. Commit.
3. **Cart page** (PLAN 3.5):
   - Rows, quantity, Remove; problems from the quote (GONE, OUT_OF_STOCK, NOT_ENOUGH_STOCK with "set to N"); the free-delivery nudge; totals with a fee estimate ("Inside Rajshahi city: ৳60").
   - "Checkout" goes to sign-in first when signed out.
   - An empty cart uses `ShopEmpty` and links to `/books`.
   - Commit.
4. **Checkout** (PLAN 3.5):
   - Three numbered cards. The form is filled from `useLastAddress`. Phone in the site's usual format (look at the course checkout or the offline form for the rule and message). Inside Rajshahi locks the district to Rajshahi.
   - Payment choice follows the quote (`codAllowed`, pickup).
   - **The button text follows the payment:**
     - "Pay ৳X" for online;
     - "Pay ৳fee and place order" for COD with an advance;
     - "Place order" otherwise.
   - On submit, send `expectedTotal`. On `priceChanged`, refetch the quote and show a notice. Go to `redirectUrl` with `window.location.assign`, or to the order page when there is none.
   - Clear the cart only when the order was created.
   - The phone layout keeps the total and button fixed at the bottom.
   - Commit.
5. **Orders:**
   - The list, then the order page: a vertical timeline, the `?payment=ok|failed|cancelled` banner, the courier link, items, address and payments.
   - "Pay now" (AWAITING_PAYMENT and not expired) and "Cancel" (with a confirm dialog).
   - The receipt link; "Buy again", which adds the items to the cart and goes to the cart.
   - Commit.
6. **Wishlist page and reviews:**
   - `SavedBooks` is a grid of `BookCard`.
   - `BookReviews` has:
     - the summary bar (average, count, a 5→1 breakdown);
     - the list with "Load more";
     - the caller's own review in any status, with a "Waiting for approval" pill;
     - the form by `can` (OFF hides the whole tab content behind a short line; SIGN_IN; NOT_BUYER explains; YES shows a star picker, keyboard-usable radios, and a textarea unless text is off);
     - delete own.
   - Commit.
7. **Tests** (`web/tests/shop-w2/`):
   - the cart store across two tabs (the `storage` event);
   - quote problems shown;
   - the checkout button text for each payment;
   - `priceChanged` refetches;
   - the cart is not cleared on a failed order;
   - the review form for each `can`.
   - Run `npx vitest run tests/shop-w2`, then tsc and eslint. Commit.

The SSLCommerz page is never opened in a test, and no real payment is made.
