# Agent F report: library activity page and book facts (M6)

Branch `feat/sl-f`, worktree `F:\cc-wt\sl-f`. No tests, servers or migrations were run. Nothing pushed.

## Files

API (`api/src/main/java/com/coachingcenter/api/shop/activity/`, all new):
- `ShopActivities.java`: the JSON records `ActivityRow`, `ActivityPage`, `BookFacts`, `StaffName` as nested records (same style as `offline/OfflineSales.java`).
- `ShopActivityService.java`: `list` (filters built as `left(a.action, :lenN) = :pN` pairs, no LIKE), `staff`, `bookFacts` (last change, sold online and offline with the set lines).
- `ShopActivityController.java`: `GET /api/v1/staff/shop/activity`, `.../activity/staff`, `GET /api/v1/staff/shop/books/{id}/facts`.

Web:
- `web/src/lib/api/shop/admin-activity.ts` (new): types, `ACTIVITY_TYPES`, `useShopActivity`, `useActivityStaff`, `useBookFacts`.
- `web/src/components/shop/admin/activity/activity-text.ts` (new): `splitAction`, `prettify`, `activityHref`, and `KNOWN_CHANGES` (the 35 change keys, including CATEGORY).
- `web/src/components/shop/admin/activity/activity-page.tsx` (new): `ShopActivityPage`, filters, table, pagination.
- `web/src/components/shop/admin/activity/book-facts.tsx` (new): `BookFacts`, one quiet line.
- `web/src/app/(staff)/staff/bookstore/activity/page.tsx` (new): `RequireStaff roles={["MASTER_ADMIN"]}`.
- `web/src/components/shop/admin/catalog/book-editor.tsx`: one import and `{book ? <BookFacts bookId={book.id} /> : null}` under the `PageHeader`. Nothing else.
- `web/src/i18n/messages/en/shopActivity.ts` and `bn/shopActivity.ts`: the Part 6 keys (including `change.CATEGORY`), `title` kept. The two files have the same shape, checked.

## Places I left the brief
- `ShopActivityService` does not inject `Clock`: nothing in the brief uses it, so an unused field was left out.
- The records are in one file, `ShopActivities.java`, not one file each.
- `ShopActivityService.bookFacts` uses a private `LastChange` record for the last-change query, because the brief's `BookFacts` has the wrong shape for that step.
- A blank `type` (the web sends `""` for "All types") is treated as no filter. A blank `staff` is never sent (the web's query helper drops empty values).
- The `SOLD` list is copied from `ShopOverviews`, as the brief asks, with a comment that says where it comes from.

## Table and column check (V118, V123)
Every name in the brief's SQL matches the real schema, so none needed changing:
`shop_books.title`, `shop_sets.title_en`, `shop_orders.order_code`, `shop_offline_sales.sale_code`, `shop_discounts.title`, `shop_writers.name_en`, `shop_categories.title_en`, `shop_tags.title_en`, `shop_banners.title_en`, `shop_sections.title_en`, `shop_couriers.name`, `shop_reviews.book_id`, `shop_set_books(set_id, book_id)`, `shop_order_items(order_id, book_id, set_id, qty)`, `shop_offline_sale_items(sale_id, book_id, set_id, qty)`, `shop_offline_sales.voided_at`, `admin_profiles.full_name`, `users.role/status/deleted_at`.
Entity types written by the services match the `case` in the label query (`SHOP_BOOK`, `SHOP_SET`, `SHOP_ORDER`, `SHOP_OFFLINE_SALE`, `SHOP_DISCOUNT`, `SHOP_WRITER`, `SHOP_CATEGORY`, `SHOP_TAG`, `SHOP_BANNER`, `SHOP_SECTION`, `SHOP_COURIER`, `SHOP_REVIEW`).
No existing controller maps `/api/v1/staff/shop/books/{id}/facts`.

## Checks
- `cd api && ./mvnw -q -o compile`: no output, exit 0.
- `grep -rn " like " api/.../shop/activity`: no matches (grep exit 1).
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: 11 errors, all in `web/tests/**` (`homepage-video-settings.test.tsx`, `mcq-paper/paper-layer.test.tsx`, `reviews/review-places.test.tsx`, `s1-b/mcq.test.tsx`, `shop-w1/address.test.ts`, `stu-lms/notice-kind-rows.test.tsx`, `ws4/selection.test.ts`). The grep in the brief does not filter these because the paths are `.test.tsx` under `tests/`. None of them is in a file I touched, and none is caused by my change. No errors in my files.
- `npx eslint` on the 8 changed web files (admin-activity.ts, activity-text.ts, activity-page.tsx, book-facts.tsx, the route page.tsx, book-editor.tsx, both shopActivity.ts): exit 0, no output.
- Key check: the 35 keys of `KNOWN_CHANGES` equal the keys of `change` in both `en` and `bn`.

## Open questions
1. **Type overlap.** `SHOP_BOOK_` also matches `SHOP_BOOK_BULK_*`, so the BOOKS filter shows bulk price changes as well as PRICES does. This follows the brief's table exactly. Say if the BOOKS prefix should exclude bulk.
2. **Offline sale links.** `/staff/bookstore/offline-sales/{id}` and the list route do not exist on this branch yet (agent D builds them). Until D is merged, those links lead to a 404.
3. **Links to deleted items.** The label query does not filter deleted rows, so a `…_DELETED` row for a book, set, writer and so on still shows its title and links to a page that may now 404. The brief says to link whenever `activityHref` gives a path, so I did that. Say if deleted changes should show the label without a link.
4. A stray scratch file (`C:\Users\HP\x`) was created by a bad shell redirect during checks. It was removed. It was outside the worktree and not committed.
