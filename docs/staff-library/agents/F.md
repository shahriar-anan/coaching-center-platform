# Agent F: library activity page and book facts (stage M6)

**Worktree:** `F:\cc-wt\sl-f` · **Branch:** `feat/sl-f` · **Wave:** W2 (in parallel with C, D, E; they never touch your files).
Your branch starts after agents A and B were merged (so `shop_offline_sales` exists, see
`api/src/main/resources/db/migration/V123__shop_offline_sales.sql`).

## Goal
1. **Library activity page** (`/staff/bookstore/activity`), Master Admin only. It lists every bookstore change from the audit log:
   when, who, what kind of item, what changed, and which item (with a link). It has filters for date range, staff member and item type.
2. **Book facts** in the book editor, for both admins:
   - "Last changed by {name} on {date}";
   - "Sold: {online} online, {offline} offline" (all time).

The nav entry ("Library Activity") and the translation namespace `shopActivity` (with only `title`) already exist.

## Rules (from PLAN.md section 6; read it too)
- Create or edit **only** these files:
  - new files under `api/src/main/java/com/coachingcenter/api/shop/activity/`;
  - new `web/src/lib/api/shop/admin-activity.ts`;
  - new files under `web/src/components/shop/admin/activity/`;
  - new `web/src/app/(staff)/staff/bookstore/activity/page.tsx`;
  - `web/src/components/shop/admin/catalog/book-editor.tsx` (add one component under the page header, nothing else);
  - `web/src/i18n/messages/en/shopActivity.ts` and `bn/shopActivity.ts`.
- Do **not** edit `types.ts`, `keys.ts`, `admin-catalog.ts`, `staff-nav.ts`, `common.ts`, `index.ts`, `book-editor-parts.tsx`.
- No tests, no servers, no database. Never read or print `api/.env`.
- Checks: `cd api && ./mvnw -q -o compile`; `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`; `npx eslint <files>`.
- Commit on `feat/sl-f` only, ending with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.
- **SQL trap:** in `LIKE`, `_` matches any character, so `like 'SHOP_SET_%'` also matches `SHOP_SETTINGS_CHANGED`. **Never use LIKE for
  action prefixes.** Use `left(a.action, :len) = :prefix` style comparisons, built in Java, as shown below.

## Read first
- `api/.../common/audit/AuditLog.java`, `AuditRecorder.java`: the `audit_log` columns are `id, actor_user_id, action, entity_type,
  entity_id, metadata, ip, created_at`.
- `api/.../shop/catalog/ShopStockService.java` around line 96: staff names from `admin_profiles.full_name`.
- `api/.../shop/ShopAccess.java`: `access.require(Permissions.AUDIT_READ)` and `access.require(Permissions.SHOP_VIEW)`.
- `api/.../shop/orders/ShopOverviews.java`: the `SOLD` status list (line ~33). Copy that list into your service as a constant with a
  comment saying where it comes from.
- Web: `web/src/components/shop/admin/catalog/discounts-page.tsx` (page pattern), `web/src/lib/api/shop/admin-catalog.ts` (`apiRequest`,
  the `query` helper, `shopKeys.staffList`), `web/src/components/ui/pagination.tsx`, `web/src/app/(staff)/staff/bookstore/stock/page.tsx`
  (route file).

(`api/...` = `api/src/main/java/com/coachingcenter/api`.)

## Part 1: API (package `com.coachingcenter.api.shop.activity`)

### 1.1 Records
```java
public record ActivityRow(UUID id, Instant at, UUID actorId, String actorName, String action, String entityType, UUID entityId, String entityLabel) {}
public record ActivityPage(List<ActivityRow> items, int page, int size, long total) {}
public record BookFacts(Instant lastChangedAt, String lastChangedByName, long soldOnline, long soldOffline) {}
public record StaffName(UUID id, String name) {}
```

### 1.2 `ShopActivityService` (`@Service`)
Inject `JdbcTemplate` (wrap it in a `NamedParameterJdbcTemplate`), `ShopAccess` and `Clock`.

**Types → action prefixes** (a `Map<String, List<String>>`, `LinkedHashMap`, in this order):

| Type | Prefixes |
|---|---|
| `BOOKS` | `SHOP_BOOK_` |
| `STOCK` | `SHOP_STOCK_` |
| `SETS` | `SHOP_SET_` |
| `ORDERS` | `SHOP_ORDER_` |
| `OFFLINE` | `SHOP_OFFLINE_SALE_` |
| `PRICES` | `SHOP_DISCOUNT_`, `SHOP_BOOK_BULK_` |
| `CATALOG` | `SHOP_CATEGORY_`, `SHOP_TAG_`, `SHOP_WRITER_` |
| `STOREFRONT` | `SHOP_BANNER_`, `SHOP_SECTION_` |
| `REVIEWS` | `SHOP_REVIEW_` |
| `SETTINGS` | `SHOP_SETTINGS_`, `SHOP_COURIER_`, `SHOP_COD_BLOCK_` |

**`@Transactional(readOnly = true) public ActivityPage list(LocalDate from, LocalDate to, UUID staff, String type, int page, int size)`**
1. `access.require(Permissions.AUDIT_READ);`
2. Base condition: `left(a.action, 5) = 'SHOP_'`.
3. Optional conditions:
   - `a.created_at >= :fromTs` (the Dhaka start of `from`);
   - `a.created_at < :toTs` (the Dhaka start of `to + 1 day`);
   - `a.actor_user_id = :staff`.
4. **`type`:** if set, it must be a key of the map, else `ShopSupport.validation("type", "Choose a known type.")`. Build
   `(left(a.action, :len0) = :p0 or left(a.action, :len1) = :p1 …)` with one numbered parameter pair per prefix (`len` =
   `prefix.length()`).
5. **Page:** `page < 0` → 0; `size` default 50, at most 100.
6. **`total`** = `count(*)` with the same conditions.
7. **Rows:**
   ```sql
   select a.id, a.created_at, a.actor_user_id, a.action, a.entity_type, a.entity_id,
     (select ap.full_name from admin_profiles ap where ap.user_id = a.actor_user_id) as actor_name,
     case a.entity_type
       when 'SHOP_BOOK' then (select b.title from shop_books b where b.id = a.entity_id)
       when 'SHOP_SET' then (select s.title_en from shop_sets s where s.id = a.entity_id)
       when 'SHOP_ORDER' then (select o.order_code from shop_orders o where o.id = a.entity_id)
       when 'SHOP_OFFLINE_SALE' then (select s.sale_code from shop_offline_sales s where s.id = a.entity_id)
       when 'SHOP_DISCOUNT' then (select d.title from shop_discounts d where d.id = a.entity_id)
       when 'SHOP_WRITER' then (select w.name_en from shop_writers w where w.id = a.entity_id)
       when 'SHOP_CATEGORY' then (select c.title_en from shop_categories c where c.id = a.entity_id)
       when 'SHOP_TAG' then (select t.title_en from shop_tags t where t.id = a.entity_id)
       when 'SHOP_BANNER' then (select bn.title_en from shop_banners bn where bn.id = a.entity_id)
       when 'SHOP_SECTION' then (select sc.title_en from shop_sections sc where sc.id = a.entity_id)
       when 'SHOP_COURIER' then (select cr.name from shop_couriers cr where cr.id = a.entity_id)
       when 'SHOP_REVIEW' then (select b.title from shop_reviews r join shop_books b on b.id = r.book_id where r.id = a.entity_id)
       else null end as entity_label
   from audit_log a
   where <conditions>
   order by a.created_at desc, a.id desc
   limit :size offset :offset
   ```
   Before you write this, check each table and column name in `V118__shop.sql`. If one differs, use the real one and say so in your
   report.

**`@Transactional(readOnly = true) public List<StaffName> staff()`**
- `access.require(Permissions.AUDIT_READ)`;
- active Master and System Admins:
  ```sql
  select u.id, coalesce(ap.full_name, u.email) as name from users u left join admin_profiles ap on ap.user_id = u.id
  where u.role in ('MASTER_ADMIN','SYSTEM_ADMIN') and u.status = 'ACTIVE' and u.deleted_at is null order by name
  ```

**`@Transactional(readOnly = true) public BookFacts bookFacts(UUID bookId)`**
1. `access.require(Permissions.SHOP_VIEW);`
2. The book must exist (`select count(*) from shop_books where id = ? and deleted_at is null`), else `ShopSupport.notFound()`.
3. **Last change:**
   ```sql
   select a.created_at, (select ap.full_name from admin_profiles ap where ap.user_id = a.actor_user_id) as name
   from audit_log a where a.entity_id = ? and left(a.action, 5) = 'SHOP_'
   order by a.created_at desc limit 1
   ```
   No row → both null.
4. **Sold online:** `select coalesce(sum(i.qty), 0) from shop_order_items i join shop_orders o on o.id = i.order_id where i.book_id = :book and o.status in (:sold)`,
   plus the set lines:
   `select coalesce(sum(i.qty), 0) from shop_order_items i join shop_orders o on o.id = i.order_id join shop_set_books sb on sb.set_id = i.set_id where sb.book_id = :book and i.set_id is not null and o.status in (:sold)`.
5. **Sold offline:**
   `select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id where i.book_id = :book and s.voided_at is null`,
   plus the set lines:
   `select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id join shop_set_books sb on sb.set_id = i.set_id where sb.book_id = :book and i.set_id is not null and s.voided_at is null`.

### 1.3 `ShopActivityController` (`@RestController`)
| Mapping | Calls |
|---|---|
| `@GetMapping("/api/v1/staff/shop/activity")` with `from`, `to` (`@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate`, optional), `staff` (UUID, optional), `type` (optional), `page` (default 0), `size` (default 50) | `list` |
| `@GetMapping("/api/v1/staff/shop/activity/staff")` | `staff` |
| `@GetMapping("/api/v1/staff/shop/books/{id}/facts")` | `bookFacts` |

First check that no existing controller already maps `/api/v1/staff/shop/books/{id}/facts`
(`grep -rn "books/{id}" api/src/main/java/com/coachingcenter/api/shop`).

Run `cd api && ./mvnw -q -o compile`.

## Part 2: web data (`web/src/lib/api/shop/admin-activity.ts`)
`"use client"`, a JSDoc line "Library activity and book facts (docs/staff-library/PLAN.md 4.4)."

```ts
export type ActivityType = "BOOKS" | "STOCK" | "SETS" | "ORDERS" | "OFFLINE" | "PRICES" | "CATALOG" | "STOREFRONT" | "REVIEWS" | "SETTINGS";
export const ACTIVITY_TYPES: readonly ActivityType[] = ["BOOKS", "STOCK", "SETS", "ORDERS", "OFFLINE", "PRICES", "CATALOG", "STOREFRONT", "REVIEWS", "SETTINGS"];
export type ActivityRow = { id: string; at: string; actorId: string | null; actorName: string | null; action: string; entityType: string; entityId: string | null; entityLabel: string | null };
export type ActivityPage = { items: ActivityRow[]; page: number; size: number; total: number };
export type BookFacts = { lastChangedAt: string | null; lastChangedByName: string | null; soldOnline: number; soldOffline: number };
export type ActivityFilter = { from?: string; to?: string; staff?: string; type?: ActivityType | "" };
```

| Hook | Does |
|---|---|
| `useShopActivity(filter, page)` | GET `/api/v1/staff/shop/activity?…&page&size=50`, key `shopKeys.staffList("activity", qs)` |
| `useActivityStaff()` | GET `/api/v1/staff/shop/activity/staff`, key `shopKeys.staffList("activity-staff")` |
| `useBookFacts(bookId: string \| undefined)` | GET `/api/v1/staff/shop/books/${bookId}/facts`, key `shopKeys.staffList("book-facts", bookId ?? "")`, `enabled: Boolean(bookId) && bookId !== "new"` |

## Part 3: action names (`web/src/components/shop/admin/activity/activity-text.ts`)
An audit action looks like `SHOP_<THING>_<CHANGE>`. Split it with this function, exactly:

```ts
/** Longest first, so OFFLINE_SALE wins over a shorter match. */
const THINGS = ["OFFLINE_SALE", "BOOK_BULK", "COD_BLOCK", "SEARCH_MISS", "SETTINGS", "DISCOUNT", "CATEGORY", "COURIER", "SECTION", "BANNER", "WRITER", "REVIEW", "ORDER", "STOCK", "BOOK", "SET", "TAG"] as const;

export type ActionParts = { thing: string | null; change: string };

/** "SHOP_BOOK_PUBLISHED" → { thing: "BOOK", change: "PUBLISHED" }; "SHOP_SETTINGS_CHANGED" → { thing: "SETTINGS", change: "CHANGED" }. */
export function splitAction(action: string): ActionParts {
  const rest = action.startsWith("SHOP_") ? action.slice(5) : action;
  for (const thing of THINGS) {
    if (rest === thing) return { thing, change: "" };
    if (rest.startsWith(thing + "_")) return { thing, change: rest.slice(thing.length + 1) };
  }
  return { thing: null, change: rest };
}

/** "CASH_RECEIVED" → "Cash received", for a change with no translation. */
export function prettify(code: string): string {
  const words = code.toLowerCase().split("_").filter(Boolean).join(" ");
  return words ? words[0].toUpperCase() + words.slice(1) : "";
}

/** The staff page an activity row points to, or null. */
export function activityHref(entityType: string, entityId: string | null): string | null {
  switch (entityType) {
    case "SHOP_BOOK": return entityId ? `/staff/bookstore/books/${entityId}` : "/staff/bookstore/books";
    case "SHOP_SET": return entityId ? `/staff/bookstore/sets/${entityId}` : "/staff/bookstore/sets";
    case "SHOP_ORDER": return entityId ? `/staff/bookstore/orders/${entityId}` : "/staff/bookstore/orders";
    case "SHOP_OFFLINE_SALE": return entityId ? `/staff/bookstore/offline-sales/${entityId}` : "/staff/bookstore/offline-sales";
    case "SHOP_DISCOUNT": return "/staff/bookstore/discounts";
    case "SHOP_WRITER": return "/staff/bookstore/writers";
    case "SHOP_CATEGORY": return "/staff/bookstore/categories";
    case "SHOP_TAG": return "/staff/bookstore/tags";
    case "SHOP_BANNER":
    case "SHOP_SECTION": return "/staff/bookstore/storefront";
    case "SHOP_REVIEW": return "/staff/bookstore/reviews";
    case "SHOP_COURIER": return "/staff/bookstore/settings";
    default: return null;
  }
}
```
**Displaying:**
- Thing: `t("shopActivity.thing." + thing)` when `thing` is not null, else "—".
- Change: if the key `shopActivity.change.<CHANGE>` exists, use it, else `prettify(change)`.

Check how this codebase tests whether a translation key exists (search `has(` or `exists` in `web/src/i18n`). If there is no helper,
keep a `const KNOWN_CHANGES = new Set([...])` holding exactly the change keys from the table in Part 6, and use `prettify` for
anything outside it.

## Part 4: the activity page

**Route:** `web/src/app/(staff)/staff/bookstore/activity/page.tsx`: `"use client"`, `RequireStaff roles={["MASTER_ADMIN"]}`, renders
`<ShopActivityPage />` from `web/src/components/shop/admin/activity/activity-page.tsx`.

**`ShopActivityPage`:**
- **`PageHeader`:** title `shopActivity.title`, breadcrumbs Bookstore (`common.staffNavGroup.bookstore`, `/staff/bookstore`) › Library
  Activity. Lead `shopActivity.lead`.
- **Filters:** From and To (`type="date"`), Staff `Select` (All + `useActivityStaff()`), Type `Select` (All + `ACTIVITY_TYPES`, labels
  `shopActivity.type.<TYPE>`). A change sets the page to 0.
- **`Table` columns:**
  - When (`formatDateTime(at)`);
  - Staff (`actorName` or `shopActivity.unknownStaff`);
  - Item Type (thing);
  - Change;
  - Item (`entityLabel` or "—", as a `Link` when `activityHref` gives a path).
- `EmptyState` `shopActivity.empty`; `ErrorState` on error; `Pagination` when there is more than one page.
- Works at 375 px wide: the table scrolls inside its own box if needed (check `components/ui/table.tsx`).

## Part 5: book facts in the editor
1. Create `web/src/components/shop/admin/activity/book-facts.tsx`: `export function BookFacts({ bookId }: { bookId: string })`.
   - It uses `useBookFacts(bookId)` and renders one quiet line (`text-meta text-muted`, `flex flex-wrap gap-x-4 gap-y-1`) with:
     - `shopActivity.lastChanged` (`{name}`, `{date}` with `formatDateTime`) when `lastChangedAt` is set (name falls back to
       `shopActivity.unknownStaff`);
     - `shopActivity.sold` (`{online}`, `{offline}` with `formatNumber`).
   - While loading or on error, it renders nothing.
2. In `web/src/components/shop/admin/catalog/book-editor.tsx`:
   - find the `<PageHeader` (~line 156) and, right after its closing tag, add `{book ? <BookFacts bookId={book.id} /> : null}`;
   - use whatever variable holds the loaded book in that component (read the file to find it);
   - add the import. Change nothing else in the file.

## Part 6: i18n (`shopActivity.ts`, both languages, keep `title`)

| Key | en | bn |
|---|---|---|
| `lead` | Every change staff made in the bookstore, newest first. | বুকস্টোরে স্টাফদের করা প্রতিটি পরিবর্তন, নতুনগুলো আগে। |
| `from` | From | শুরু |
| `to` | To | শেষ |
| `staff` | Staff | স্টাফ |
| `allStaff` | All staff | সব স্টাফ |
| `typeLabel` | Item Type | ধরন |
| `allTypes` | All types | সব ধরন |
| `col.when` | When | সময় |
| `col.staff` | Staff | স্টাফ |
| `col.thing` | Item Type | ধরন |
| `col.change` | Change | পরিবর্তন |
| `col.item` | Item | আইটেম |
| `empty` | No changes in these dates. | এই তারিখগুলোতে কোনো পরিবর্তন নেই। |
| `unknownStaff` | Unknown staff | অজানা স্টাফ |
| `lastChanged` | Last changed by {name} on {date} | সর্বশেষ বদলেছেন {name}, {date} |
| `sold` | Sold: {online} online, {offline} offline | বিক্রি: অনলাইনে {online}টি, অফলাইনে {offline}টি |
| `type.BOOKS` | Books | বই |
| `type.STOCK` | Stock | স্টক |
| `type.SETS` | Sets | সেট |
| `type.ORDERS` | Orders | অর্ডার |
| `type.OFFLINE` | Offline sales | অফলাইন বিক্রি |
| `type.PRICES` | Prices and discounts | দাম ও ছাড় |
| `type.CATALOG` | Categories, tags, writers | ক্যাটাগরি, ট্যাগ, লেখক |
| `type.STOREFRONT` | Storefront | স্টোরফ্রন্ট |
| `type.REVIEWS` | Reviews | রিভিউ |
| `type.SETTINGS` | Settings | সেটিংস |
| `thing.OFFLINE_SALE` | Offline sale | অফলাইন বিক্রি |
| `thing.BOOK_BULK` | Books (bulk) | বই (একসাথে) |
| `thing.COD_BLOCK` | COD block | ক্যাশ অন ডেলিভারি বন্ধ |
| `thing.SEARCH_MISS` | Search miss | না-পাওয়া খোঁজ |
| `thing.SETTINGS` | Store settings | স্টোর সেটিংস |
| `thing.DISCOUNT` | Discount | ছাড় |
| `thing.CATEGORY` | Category | ক্যাটাগরি |
| `thing.COURIER` | Courier | কুরিয়ার |
| `thing.SECTION` | Section | সেকশন |
| `thing.BANNER` | Banner | ব্যানার |
| `thing.WRITER` | Writer | লেখক |
| `thing.REVIEW` | Review | রিভিউ |
| `thing.ORDER` | Order | অর্ডার |
| `thing.STOCK` | Stock | স্টক |
| `thing.BOOK` | Book | বই |
| `thing.SET` | Set | সেট |
| `thing.TAG` | Tag | ট্যাগ |
| `change.CREATED` | Created | তৈরি |
| `change.UPDATED` | Edited | সম্পাদনা |
| `change.DELETED` | Deleted | মুছে ফেলা |
| `change.PUBLISHED` | Published | প্রকাশ |
| `change.HIDDEN` | Hidden | লুকানো |
| `change.DUPLICATED` | Copied | কপি |
| `change.IMPORTED` | Imported | ইমপোর্ট |
| `change.ORDERED` | Reordered | ক্রম বদল |
| `change.FEATURED` | Feature changed | ফিচার বদল |
| `change.CHANGED` | Changed | বদল |
| `change.ADJUSTED` | Stock adjusted | স্টক সমন্বয় |
| `change.MANUAL_CHANGED` | In/out of stock changed | স্টকে আছে/নেই বদল |
| `change.COVER_CHANGED` | Cover changed | প্রচ্ছদ বদল |
| `change.IMAGES_CHANGED` | Pictures changed | ছবি বদল |
| `change.SAMPLE_CHANGED` | Sample changed | নমুনা বদল |
| `change.VOIDED` | Voided | বাতিল |
| `change.DISMISSED` | Dismissed | সরানো |
| `change.CONFIRM` | Confirmed | নিশ্চিত |
| `change.PHONE_CONFIRMED` | Phone confirmed | ফোনে নিশ্চিত |
| `change.PACK` | Packed | প্যাক |
| `change.SHIP` | Shipped | পাঠানো |
| `change.DELIVER` | Delivered | পৌঁছানো |
| `change.READY_FOR_PICKUP` | Ready for pickup | পিকআপের জন্য প্রস্তুত |
| `change.COLLECT` | Collected | সংগ্রহ |
| `change.CASH_RECEIVED` | Cash received | ক্যাশ গ্রহণ |
| `change.CANCEL` | Cancelled | বাতিল |
| `change.REFUND` | Refund recorded | টাকা ফেরতের রেকর্ড |
| `change.RETURN` | Returned | ফেরত |
| `change.NOTE` | Note added | নোট |
| `change.ADDRESS` | Address changed | ঠিকানা বদল |
| `change.PUBLISH` | Published | প্রকাশ |
| `change.HIDE` | Hidden | লুকানো |
| `change.SALE_PERCENT` | Sale set | ছাড় দেওয়া |
| `change.CLEAR_SALE` | Sale ended | ছাড় তুলে নেওয়া |

`change.CATEGORY` (bulk category move) is shown by `prettify` unless you add `change.CATEGORY`: en "Category changed", bn "ক্যাটাগরি বদল".
Add it.

## Part 7: checks and finish
1. `cd api && ./mvnw -q -o compile`: no output.
2. `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors. `npx eslint` on your web files.
3. `grep -rn " like " api/src/main/java/com/coachingcenter/api/shop/activity`: nothing.
4. Commit: `Bookstore: library activity page and book facts (last change, sold online and offline)` with the trailer line.
5. Write `docs/staff-library/reports/F.md`: files, any table or column that differed, check output, open questions. Commit it.
6. Final message: commit hashes and files.
