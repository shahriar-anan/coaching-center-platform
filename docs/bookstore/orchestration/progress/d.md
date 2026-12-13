# Agent D progress: reviews, wishlist and back-in-stock API

Worktree `F:\cc-wt\shop-d`, branch `shop/d-engage`.

## Steps
- [x] 1. Reviews (public and student): `ShopReviewService`, `ShopReviewController`. Compiled with the runner (test-compile, exit 0).
- [x] 2. Staff moderation: `ShopReviewModerationService`, `ShopReviewStaffController`. Compiled (exit 0).
- [ ] 3. Wishlist and back-in-stock
- [ ] 4. Tests (written, compiled, not run)

## Needs orchestrator
- Reviews: a replaced review resets `featured` to false (the contract is silent; the text changed, so the feature mark is dropped).
- Reviews: on the first page the caller's own pending or hidden review is added above the approved ones, so that page can hold 11 items.
- `AuditLogIT` `API_OPERATIONS` needs the `// SHOP-D` block (step 4 and in the list of routes).
