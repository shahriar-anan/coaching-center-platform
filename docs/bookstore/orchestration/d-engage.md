# Agent D: reviews, wishlist and back-in-stock API

Worktree `F:\cc-wt\shop-d`, branch `shop/d-engage`. API only. Read README.md, contracts.md (mainly 3.1 reviews, 3.2, 3.6, 4) first.

## Files you own
- `api/src/main/java/com/coachingcenter/api/shop/engage/**` (new)
- `api/src/test/java/com/coachingcenter/api/shop/engage/**` (new ITs; written, not run)
- `AuditLogIT.java`: your `// SHOP-D` block only
- `docs/bookstore/orchestration/progress/d.md`

## Use, do not change
`shop/*` foundation (`ShopAccess`, `ShopErrors`, `ShopSettings`, `ShopNotices`, `ShopRestock` interface, `ShopTestData`). Patterns:
`site/content/BlogCommentService` (public list + signed-in write + staff moderation), `lms/community` reviews (approval), and
`exams/FavouriteService` (wishlist). For `BookCard` answers in the wishlist, **call** agent B's card builder? No: B is built in
parallel. Instead build a minimal card yourself in `engage/WishlistCards.java` with the same rules as contracts section 4 (price from
`ShopPricing`, availability from `ShopStock`, badges `SALE`, `OWN` and `LOW` only, rating null). The orchestrator may switch it to B's builder after the merge.

## Steps (commit after each)

1. **Reviews (public and student).**
   - `GET /books/{id}/reviews`: summary over APPROVED; items APPROVED newest first, featured first, plus the caller's own in any status (`mine`).
   - `can`:
     - OFF when `reviewsEnabled` is false;
     - SIGN_IN for a visitor;
     - NOT_BUYER when `reviewsWho` is BUYERS and the caller has no DELIVERED or COLLECTED order containing the book (directly or in a set);
     - else YES.
   - `PUT` own review:
     - rating 1–5; body at most 2000 characters;
     - with `reviewsText` false a body refuses `reviewTextOff`; OFF refuses `reviewsOff`; NOT_BUYER refuses `reviewNotBuyer`;
     - status PENDING with APPROVE_FIRST, APPROVED with PUBLISH_AT_ONCE;
     - replacing a review sets it back to that status.
   - `DELETE` own.
   - Author name from the student profile (as `BlogCommentService.AUTHOR_NAME`).
   - Commit: "Bookstore API: reviews and ratings".
2. **Staff moderation.**
   - List by status and book.
   - Approve, hide, feature (EDIT); delete (PUBLISH).
   - Audit `SHOP_REVIEW_APPROVED|HIDDEN|FEATURED|DELETED`.
   - Commit: "Bookstore API: review moderation".
3. **Wishlist and back-in-stock.**
   - Wishlist list, ids, add, remove (published books only; unknown → 404).
   - Alerts: add only for books that aren't buyable (else 204 with nothing stored); remove; ids.
   - **`ShopRestockService implements ShopRestock` (`@Primary`):** `bookAvailable(bookId)` writes `ShopNotices.backInStock(userId, bookId)` for each waiting user (notified_at null) and sets `notified_at`, after commit (`TransactionSynchronization`, as `BlogStaffService` registers file clean-up).
   - Commit: "Bookstore API: wishlist and back-in-stock alerts".
4. **Tests** (written, compiled, not run):
   - `ShopReviewIT`: every `can` state, moderation modes, text off, NOT_BUYER, staff actions and permissions.
   - `ShopWishlistIT`.
   - `ShopRestockIT`: two waiting users get one notice each, and a second call sends nothing.
   - Add your routes to `AuditLogIT` (`// SHOP-D`).
   - Commit: "Bookstore API: review and wishlist tests".

Compile after every step: `shop-mvn.ps1 -Agent D -Goal test-compile`.
