# Phase 0: foundation (orchestrator)

Done on `feat/ui-overhaul` in `F:\cc-wt\ui-overhaul`, before any agent starts.

## 0.1 Branch hygiene
1. Commit the blog comments work (V117, `BlogComment*`, web comments) as its own commit.
2. Commit `docs/bookstore/**` (plan, research, contracts, briefs, runner). Remove the superseded `docs/ui-overhaul/library-bookstore-plan.md`.

## 0.2 API foundation (`com.coachingcenter.api.shop`)
- `V118__shop.sql`: everything in contracts section 7, `pg_trgm`, the sequence, the indexes, the student notices columns and kinds.
- `ShopSwitch` (`app.shop.enabled`), `ShopSwitchFilter` (404 on the three prefixes), and the property in `application.properties` (`app.shop.enabled=${SHOP_ENABLED:false}`) and the dev profile (`true`).
- `ShopErrors.refuse(key)` and the new `ErrorCode.SHOP_REFUSED`.
- `ShopAccess` plus `ShopPermissionContributor`, and the five permissions in `Permissions.java`.
- `ShopSettings` (typed, `site_settings` keys `shop.*`, defaults from contracts section 4) and `ShopSettingsController` (GET / PUT).
- `ShopPricing`, `ShopStock`, `ShopSearchText`, `ShopNotices` (student notices and staff notifications), and `ShopRestock` with a no-op bean.
- `ShopFiles`: cover and image store through `ExamImageStorage`; PDF store through `PdfUploads` / `PdfViewCopies`; opening files.
- `SecurityConfig`: the open routes in contracts section 3.
- Student inbox: `StudentInboxService` returns `shopOrderId` / `shopBookId` on a notice.
- Test helper `ShopTestData` (JDBC inserts for categories, writers, books, orders), for every agent's ITs.

## 0.3 Web foundation
- `lib/config.ts`: `shopEnabled`.
- `lib/api/shop/types.ts` (contracts section 4), `keys.ts` (query keys), `client.ts` (`shopRequest`, `useShopErrorText`).
- `lib/shop/cart.ts`: the browser cart (local storage, a `useCart()` hook with `items`, `add`, `setQty`, `remove`, `clear` and `count`), shared between tabs by the `storage` event.
- **Messages:** `shopCommon`, `shopErrors`, and empty `shopStore`, `shopBuy`, `shopAdmin`, `shopCatalogAdmin` in `en` and `bn`, all registered in `messages/index.ts`.
- **The kit** (`components/shop/kit/`):
  - `BookCover` (picture or generated cover, 2:3);
  - `BookCard` (vertical card, and a compact row variant);
  - `PriceTag`, `AvailabilityLine`, `BookBadges`, `RatingStars`, `SetCard`;
  - `ShelfRow` (a title row with "See all" and cards that scroll sideways);
  - `ShopEmpty`.
- **Pages:** every route under `app/(site)/books/**` and `app/(staff)/staff/bookstore/**`, each rendering a stub component in the owning agent's folder, behind `shopEnabled`.
- **Navigation:**
  - the Library menu in `site-menu.tsx` (Bookstore + Free materials) when the switch is on;
  - the cart button slot in `student-shell.tsx` (stub `components/shop/buy/cart-button.tsx`);
  - "Book orders" in the student menu;
  - the staff nav group `bookstore` and its items, with labels in `common.ts`.
- **Homepage row:** the stub `components/shop/store/home-row.tsx`, placed on the landing page behind the switch.
- **Stubs with fixed props in `components/shop/buy/`:** `AddToCart`, `WishlistHeart`, `NotifyMe`, `BookReviews`.

## 0.4 Gate 0
API `test-compile` through the runner; web `tsc`, `eslint` on changed files, the full web suite (baseline); a kit page screenshot set
(light, dark, 390 px, Bangla) checked by the orchestrator.
