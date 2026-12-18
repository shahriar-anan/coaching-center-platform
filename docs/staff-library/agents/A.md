# Agent A: library access for System Admins (stage M1)

**Worktree:** `F:\cc-wt\sl-a` · **Branch:** `feat/sl-a` · **Wave:** W1 (in parallel with agent B, who builds offline sales; you never touch their files).

## Goal
System Admins get every bookstore action **except deletes**. Instructors stay without access. Only the Master Admin may delete.
The server checks each call through permissions; the web only hides buttons.

## Rules (from PLAN.md section 6; read it too)
- Edit **only** the files listed below. No tests, no servers, no database, no migrations. Never read or print `api/.env`.
- Allowed checks: `cd api && ./mvnw -q -o compile` (Git Bash); `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`; `npx eslint <files>`.
- Commit on `feat/sl-a` only, ending the message with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.

## Part 1: API

### 1.1 New permission constant
File `api/src/main/java/com/coachingcenter/api/auth/permission/Permissions.java`. Find `SHOP_MONEY` (around line 211). Directly after
it, add the same style of constant:

```java
	/** Bookstore deletes: books, sets, categories, tags, writers, reviews, banners, sections, discounts, couriers, COD blocks. Master Admin only. */
	public static final String SHOP_DELETE = "SHOP_DELETE";
```
Look at how the lines just above are written (blank lines, JavaDoc) and copy that layout exactly.

In the same file, fix the two JavaDocs above it, which are now wrong:
- `SHOP_PUBLISH`: `/** Bookstore: publish, hide and show on the store. The Master Admin and System Admin. */`
- `SHOP_MONEY`: `/** Bookstore: prices, discounts, cancel and refund, cash received, couriers, COD blocks, settings. The Master Admin and System Admin. */`

### 1.2 Grants
File `api/src/main/java/com/coachingcenter/api/shop/ShopPermissionContributor.java`. Replace the body of `contribute` so it reads:

```java
		for (Role role : new Role[] { Role.MASTER_ADMIN, Role.SYSTEM_ADMIN }) {
			registry.grant(role, Permissions.SHOP_VIEW, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_EDIT, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_ORDERS, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_PUBLISH, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_MONEY, PermissionScope.ANY);
		}
		registry.grant(Role.MASTER_ADMIN, Permissions.SHOP_DELETE, PermissionScope.ANY);
```
Change the class JavaDoc to: "Who may do what in the bookstore. The Master Admin and System Admins do everything (edit, publish,
prices and money, orders); only the Master Admin deletes. Instructors and students get nothing here: a student's own orders are checked
by ownership."

### 1.3 Delete checks: change the permission named in these methods

In each place below, change only the permission constant inside `access.require(...)`. Do not change anything else in the method.
Line numbers are approximate; find the method by name.

| File (under `api/src/main/java/com/coachingcenter/api/shop/`) | Method | From | To |
|---|---|---|---|
| `catalog/ShopBookService.java` | `delete(UUID id)` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `catalog/ShopSetService.java` | `delete(UUID id)` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `catalog/ShopTaxonomyService.java` | `delete(Kind kind, UUID id)` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `catalog/ShopWriterService.java` | `delete(UUID id)` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `engage/ShopReviewModerationService.java` | `delete(UUID reviewId)` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `store/StaffStorefrontController.java` | `deleteSection` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `store/StaffStorefrontController.java` | `deleteBanner` | `SHOP_PUBLISH` | `SHOP_DELETE` |
| `catalog/ShopDiscountService.java` | `delete(UUID id)` | `SHOP_MONEY` | `SHOP_DELETE` |
| `orders/ShopCouriers.java` | `delete(UUID id)` | `SHOP_MONEY` | `SHOP_DELETE` |
| `orders/ShopCodBlocks.java` | `delete(UUID id)` | `SHOP_MONEY` | `SHOP_DELETE` |

**Do not change:**
- publish or hide checks;
- price checks;
- `ShopBookBulkService`;
- `ShopStaffOrders`;
- the book file controller (removing a cover or picture stays `SHOP_EDIT`).

System Admins now hold `SHOP_PUBLISH` and `SHOP_MONEY`, so those checks already let them through.

Verify with: `grep -rn "SHOP_DELETE" api/src/main/java` shows exactly 10 `require` lines plus the constant and the grant.

### 1.4 Comments that are now wrong
Update the wording only (no code) where a comment says only the Master Admin publishes, sets prices or touches money:
- `catalog/ShopBookService.java`, `catalog/ShopSetService.java`: method JavaDocs that say Master Admin for publish or price, if any.
- `engage/ShopReviewModerationService.java` lines ~20-21: say "Both admins approve, hide and feature a review (SHOP_EDIT); only the
  Master Admin deletes one (SHOP_DELETE)."
- `store/StaffStorefrontService.java` line ~38: "public needs SHOP_PUBLISH" stays true; leave the code, only fix wording that names the
  Master Admin.
- `orders/ShopOrderRules.java` line ~36: "The kinds that move money (`SHOP_MONEY`, held by both admins)."
- `ShopSettings.java` line ~21: "Both admins (`SHOP_MONEY`) change them."

Run `grep -rn "Master Admin" api/src/main/java/com/coachingcenter/api/shop` and fix any other comment that is now false. Leave
comments about Finance or deletes alone.

Then run `cd api && ./mvnw -q -o compile`. It must print nothing.

## Part 2: Web

### 2.1 `web/src/components/shop/admin/catalog/shop-can.ts`
Replace the type and function with:

```ts
export type ShopCan = { edit: boolean; orders: boolean; publish: boolean; money: boolean; delete: boolean };

export function shopCanFor(isMasterAdmin: boolean, isSystemAdmin: boolean): ShopCan {
  const admin = isMasterAdmin || isSystemAdmin;
  return { edit: admin, orders: admin, publish: admin, money: admin, delete: isMasterAdmin };
}
```
Update the JSDoc above it to: "Both admins edit, publish, set prices and discounts, handle orders, stock, reviews and settings; only the
Master Admin deletes. The server checks every call: this only decides which controls show."

### 2.2 `web/src/components/shop/admin/orders/shop-caps.ts`
- Add to the `ShopCaps` type, after `money`:
  ```ts
  /** Every delete, and removing a COD block. Master Admin only. */
  delete: boolean;
  ```
- Fix the comments:
  - `publish`: "Publish, hide, make storefront items visible."
  - `money`: "Prices, discounts, cancel, refund, cash received, couriers, adding a COD block, settings."
- Set the constants to:
  ```ts
  const NOTHING: ShopCaps = { view: false, edit: false, orders: false, publish: false, money: false, delete: false };
  const ALL: ShopCaps = { view: true, edit: true, orders: true, publish: true, money: true, delete: true };
  const SYSTEM_ADMIN: ShopCaps = { view: true, edit: true, orders: true, publish: true, money: true, delete: false };
  ```

### 2.3 Delete gates
Make each delete button depend on `delete`. Each row says exactly what to change. Find the code by the text shown; line numbers are
approximate.

| File (`web/src/components/shop/admin/`) | Find | Change |
|---|---|---|
| `catalog/book-editor-parts.tsx` ~417 | `{book && can.publish ? (` followed by the `variant="danger"` Delete button | `can.publish` → `can.delete` in that one condition only (the publish/hide conditions above it stay `can.publish`) |
| `catalog/set-editor.tsx` ~302 | the block `{set && can.publish ? ( <div …>` holding Publish/Hide **and** the Delete button | Move the Delete `<Button variant="danger" …>` out of that block into its own `{set && can.delete ? ( … ) : null}` placed right after the block, inside a `<div className="flex flex-wrap gap-2">`. The Publish/Hide block stays under `can.publish`. |
| `catalog/reviews-page.tsx` ~81 | `if (can.publish) {` that pushes the delete item | `can.publish` → `can.delete` |
| `catalog/storefront-banners.tsx` ~128 | `{can.publish ? (` around the danger Delete button in the row cell | `can.publish` → `can.delete` (only this one; leave lines ~112, 340, 386, 389) |
| `catalog/storefront-sections.tsx` ~130 | `{can.publish ? (` around the danger Delete button | `can.publish` → `can.delete` (only this one; leave ~114, 264, 329, 332) |
| `catalog/taxonomy-page.tsx` ~105 | `{can.publish ? (` around the Delete button | `can.delete` |
| `catalog/taxonomy-page.tsx` ~127 | `{!can.publish ? <p …deleteOnly…` | `!can.delete` |
| `catalog/writers-page.tsx` ~58 | `{can.publish ? (` around the Delete button | `can.delete` |
| `catalog/discounts-page.tsx` ~124 | `can.money ? ( <span …> Edit button, Delete button </span> ) : null` | Keep Edit under `can.money`; wrap the Delete button in `{can.delete ? ( … ) : null}` inside the same span |
| `orders/customer-detail.tsx` ~154 | `{caps.money && block ? (` around the Unblock button | `caps.delete && block` |

The `deleteOnly` hint on `taxonomy-page.tsx` is the only "can't delete" text shown. Leave the other `readOnly` / `waiting` / `moneyNote`
texts in place. They now only show to roles that really can't act (none in practice), and agent E or later work may reuse them.

Then search the folder for any other delete: `grep -rn "variant=\"danger\"" web/src/components/shop/admin`. Every danger button that
deletes must now sit under `can.delete` / `caps.delete`. Danger buttons that cancel an order are **not** deletes; leave them.

### 2.4 Hint texts
In `web/src/i18n/messages/en/shopCatalogAdmin.ts` and `bn/shopCatalogAdmin.ts`, the `deleteOnly` text stays: "Only a Master Admin can
delete." Nothing else to change in i18n.

### 2.5 Checks
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors. If `tsc` says an object literal of `ShopCan` /
  `ShopCaps` misses `delete` somewhere else (for example a test helper under `__tests__`), list it in your report; do not edit test files.
- `npx eslint` on every web file you changed.

## Part 3: Finish
1. Commit: `Bookstore: System Admins get everything but deletes (SHOP_DELETE)` with the trailer line.
2. Write `docs/staff-library/reports/A.md`: files changed, the grep results from 1.3 and 2.3, the check output, and open questions.
   Commit it.
3. Final message: the commit hashes and the list of files.
