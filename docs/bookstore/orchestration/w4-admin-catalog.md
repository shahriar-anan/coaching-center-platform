# Agent W4: staff catalogue, storefront, discounts, stock and reviews (web)

Worktree `F:\cc-wt\shop-w4`, branch `shop/w4-admin-catalog`. Web only. Read README.md, PLAN.md sections 5–6, and contracts.md
sections 3.3, 3.4, 3.6, 4 and 5 first. Copy layouts from the course package and blog staff pages (`components/courses/**/package*`,
`components/content/blog/blog-staff-*.tsx`).

## Files you own
- `web/src/components/shop/admin/catalog/**` (the stubs are yours: keep names and props)
- `web/src/lib/api/shop/admin-catalog.ts` (hooks for contracts 3.3, 3.4, 3.6)
- `web/src/i18n/messages/{en,bn}/shopCatalogAdmin.ts`
- `web/tests/shop-w4/**`
- `docs/bookstore/orchestration/progress/w4.md`

## Use, do not change
The UI kit, the shop kit (the editor's live card preview is the kit `BookCard` fed from the form values), `lib/api/shop/*`
foundation files, the rich text editor used for blog posts (find it in `components/content/blog`), the permission helpers.

## Stubs you fill
| File | Export | Page |
|---|---|---|
| `books-list.tsx` | `StaffBooksList` | `/staff/bookstore/books` |
| `book-editor.tsx` | `BookEditor({ id })` (`id` is `"new"` for a new book) | `/staff/bookstore/books/<id>` |
| `book-import.tsx` | `BookImport` | `/staff/bookstore/books/import` |
| `categories-page.tsx` | `ShopCategoriesPage` | `/staff/bookstore/categories` |
| `tags-page.tsx` | `ShopTagsPage` | `/staff/bookstore/tags` |
| `writers-page.tsx` | `ShopWritersPage` | `/staff/bookstore/writers` |
| `sets-list.tsx` | `StaffSetsList` | `/staff/bookstore/sets` |
| `set-editor.tsx` | `SetEditor({ id })` (`"new"` too) | `/staff/bookstore/sets/<id>` |
| `storefront-page.tsx` | `StorefrontPage` | `/staff/bookstore/storefront` |
| `discounts-page.tsx` | `DiscountsPage` | `/staff/bookstore/discounts` |
| `stock-page.tsx` | `StockPage` | `/staff/bookstore/stock` |
| `reviews-page.tsx` | `StaffReviewsPage` | `/staff/bookstore/reviews` |

## Steps (commit after each)

1. **Hooks and messages.** Commit.
2. **Categories, tags, writers:** bilingual lists with add / edit in a dialog, up and down ordering (buttons, not drag only), and delete (PUBLISH; the refusal text when in use). Writers have search. Commit.
3. **Books list:**
   - Filters (q, category, status, stock, sale) in the address.
   - Rows: cover thumb, title, writers, category, price (with sale), stock (inline adjust opens the stock dialog), status pill, sold in 30 days.
   - Checkboxes and bulk actions by permission; "Duplicate"; CSV export; "Import" link.
   - Commit.
4. **Book editor:**
   - Sections: Basics (title, subtitle, writers as an ordered multi-pick with "add new writer", publisher with suggestions, category, tags, language, edition, year, pages, ISBN, weight, "Updated up to", other names); Description (rich text); Contents (plain text); Prices (list, sale with dates, student price: MONEY only, read-only otherwise); Stock (count on / off, start count, low-at, manual in / out); Files (cover, gallery with order, Look-inside PDF).
   - A sticky side panel with the live card preview and the Publish / Hide / Delete buttons by permission.
   - Unsaved-changes warning on leave.
   - Commit.
5. **Import:** upload, a preview table (new / update / error per row with the messages; writers and categories to be created), then commit. Show `importExpired` and offer to upload again. Commit.
6. **Sets:** list and editor (pick books, order, price against the list total, cover, publish). Commit.
7. **Storefront:**
   - Sections list with order, type, dates and visible; the editor by type (MANUAL picks books; CATEGORY and TAG pick a target; `maxItems`).
   - Banners with image upload, link, dates and order.
   - Preview: a date picker and a scaled read-only render of the home using W1's look? No: W1 is built in parallel. Render the preview with kit parts only (`ShelfRow`, `BookCard`), and the banner images as plain pictures.
   - "Searches with no results" (`id="searches"`) with dismiss.
   - EDIT-only users see "Waiting for a Master Admin to show it" on items saved hidden.
   - Commit.
8. **Discounts and stock:**
   - Discounts: campaigns (CRUD, MONEY), plus bulk sale on picked books (from the books list as well), and the student price switch (links to settings).
   - Stock: moves with filter by book, the adjust dialog (delta, reason, note), the low list, waiting lists.
   - Commit.
9. **Reviews:** tabs Waiting / Published / Hidden, book filter, and approve / hide / feature / delete by permission. Commit.
10. **Tests** (`web/tests/shop-w4/`):
    - the editor's preview follows the form;
    - price fields read-only without MONEY;
    - import preview shows errors and blocks commit;
    - a hidden-saved section shows the waiting note;
    - the adjust dialog sends a negative delta.
    - Run `npx vitest run tests/shop-w4`, then tsc and eslint. Commit.
