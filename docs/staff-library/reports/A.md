# Agent A report: System Admins get every bookstore action except deletes (stage M1)

Branch `feat/sl-a`, worktree `F:\cc-wt\sl-a`. No tests, servers, database or migrations were run.

## Files changed

API (`api/src/main/java/com/coachingcenter/api/`):
- `auth/permission/Permissions.java`: new `SHOP_DELETE` constant after `SHOP_MONEY`; JavaDoc of `SHOP_PUBLISH` and `SHOP_MONEY` corrected to "The Master Admin and System Admin".
- `shop/ShopPermissionContributor.java`: both admins now get `SHOP_PUBLISH` and `SHOP_MONEY`; `SHOP_DELETE` granted to the Master Admin only; class JavaDoc rewritten.
- Ten delete checks, `access.require(...)` only, `SHOP_PUBLISH`/`SHOP_MONEY` to `SHOP_DELETE`:
  - `shop/catalog/ShopBookService.java` (`delete`)
  - `shop/catalog/ShopSetService.java` (`delete`)
  - `shop/catalog/ShopTaxonomyService.java` (`delete`)
  - `shop/catalog/ShopWriterService.java` (`delete`)
  - `shop/engage/ShopReviewModerationService.java` (`delete`)
  - `shop/store/StaffStorefrontController.java` (`deleteSection`, `deleteBanner`)
  - `shop/catalog/ShopDiscountService.java` (`delete`)
  - `shop/orders/ShopCouriers.java` (`delete`)
  - `shop/orders/ShopCodBlocks.java` (`delete`)
- Comment wording only (no code):
  - `shop/ShopSettings.java`: "Both admins (`SHOP_MONEY`) change them." (written as `{@code SHOP_MONEY}`, the file's Javadoc style)
  - `shop/engage/ShopReviewModerationService.java`: class JavaDoc, delete now named `SHOP_DELETE`
  - `shop/orders/ShopCodBlocks.java`: class JavaDoc, "the create (both admins) and the remove (Master Admin only)"
  - `shop/orders/ShopCouriers.java`: class JavaDoc, "both admins change them"
  - `shop/orders/ShopOrderRules.java`: "The kinds that move money (`{@code SHOP_MONEY}`, held by both admins)."
  - `shop/orders/ShopStaffOrders.java`: `act` JavaDoc, money steps need `{@code SHOP_MONEY}`, held by both admins

Web (`web/src/components/shop/admin/`):
- `catalog/shop-can.ts`: `ShopCan` gains `delete`; `shopCanFor` returns `publish`/`money`/`edit`/`orders` = both admins, `delete` = Master Admin; JSDoc updated.
- `orders/shop-caps.ts`: `ShopCaps` gains `delete` (with JSDoc); `publish` and `money` comments fixed; `NOTHING`, `ALL`, `SYSTEM_ADMIN` set as in the brief (System Admin: `publish` and `money` true, `delete` false).
- `catalog/book-editor-parts.tsx`: book Delete button under `can.delete`.
- `catalog/set-editor.tsx`: Delete moved out of the publish block into its own `{set && can.delete ? ( <div className="flex flex-wrap gap-2"> ... ) : null}`; Publish/Hide stays under `can.publish`.
- `catalog/reviews-page.tsx`: delete menu item under `can.delete` (approve, hide and feature stay under `can.edit`).
- `catalog/storefront-banners.tsx`: banner Delete under `can.delete` (other `can.publish` uses left).
- `catalog/storefront-sections.tsx`: section Delete under `can.delete` (other `can.publish` uses left).
- `catalog/taxonomy-page.tsx`: Delete under `can.delete`; `deleteOnly` hint under `!can.delete`.
- `catalog/writers-page.tsx`: Delete under `can.delete`.
- `catalog/discounts-page.tsx`: Edit stays under `can.money`; Delete wrapped in `{can.delete ? ... : null}` in the same span.
- `orders/customer-detail.tsx`: Unblock (COD block removal) under `caps.delete && block`; "Block" stays under `caps.money`.

No i18n files changed. No test files changed.

## Grep results

`grep -rn "SHOP_DELETE" api/src/main/java`: the constant, the grant, the ten `access.require(Permissions.SHOP_DELETE)` lines (ShopBookService 217, ShopDiscountService 102, ShopSetService 150, ShopTaxonomyService 108, ShopWriterService 100, ShopReviewModerationService 112, ShopCodBlocks 84, ShopCouriers 73, StaffStorefrontController 81 and 115), and one JavaDoc mention. `access.require` count = 10.

`grep -rn "variant=\"danger\"" web/src/components/shop/admin`, with the gate above each:
- `catalog/book-editor-parts.tsx:270`: cover-image remove (X button inside the image list). Not a delete; it is an image edit (`SHOP_EDIT`, per the brief's note on the book file controller). Left ungated by delete on purpose.
- `catalog/book-editor-parts.tsx:418`: book Delete, under `can.delete`.
- `catalog/discounts-page.tsx:130`: under `can.delete`.
- `catalog/set-editor.tsx:317`: under `can.delete`.
- `catalog/storefront-banners.tsx:129`: under `can.delete`.
- `catalog/storefront-sections.tsx:131`: under `can.delete`.
- `catalog/taxonomy-page.tsx:106`: under `can.delete`.
- `catalog/writers-page.tsx:59`: under `can.delete`.

Other remove buttons that are not danger buttons, all left under `can.edit`: `book-editor-parts.tsx:100` (writer removed from a book), `set-editor.tsx:244` (book removed from a set), `book-picks.tsx:73` (pick removed from a section or set).

## Check output

- `cd api && ./mvnw -q -o compile`: no output, exit 0.
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: exit 2, but every error is in `tests/` (the filter does not remove continuation lines, so some printed lines have no file name). Full list (`grep "error TS"`): 11 errors, all in `tests/` files: `tests/homepage-video`, `tests/mcq-paper`, `tests/reviews`, `tests/s1-b`, `tests/shop-w1/address.test.ts`, `tests/stu-lms`, `tests/ws4`. None mention `ShopCan`, `ShopCaps`, or any file under `src/components/shop`. No test helper is missing `delete`, so nothing to list for the test files.
- `npx eslint` on the eleven changed web files (shop-can.ts, shop-caps.ts, book-editor-parts.tsx, set-editor.tsx, reviews-page.tsx, storefront-banners.tsx, storefront-sections.tsx, taxonomy-page.tsx, writers-page.tsx, discounts-page.tsx, customer-detail.tsx): exit 0, clean.

## Left as the brief said

Publish and hide checks, price checks, `ShopBookBulkService`, `ShopStaffOrders` (checks), and the book file controller all keep their permission. `StaffStorefrontService` line 38 ("public needs SHOP_PUBLISH") does not name the Master Admin, so its wording is unchanged.

## Open questions

1. `api/src/main/java/com/coachingcenter/api/offline/PaymentRecordController.java` line 108-109 is outside my file list. It checks `SHOP_MONEY` to show bookstore sales in the payment record list (read-only). System Admins now pass that check, so they will see bookstore sales there. The comment "for the Master Admin only (SHOP_MONEY)" is now false. Please decide whether that is intended, and whether the comment should change in a later agent.
2. The brief's Javadoc sentences used backticks; I used `{@code ...}` in the Java comments to match the file style. Say if you want backticks instead.
3. The money steps (cancel, refund, cash received) and the courier and settings edits now reach System Admins too, because `SHOP_MONEY` is granted to both admins. This matches section 2 of the plan, but it is a real change for System Admins and is worth a live check.
4. Not run, per the rules: no test run, no server check, no browser check of the hidden delete buttons.
