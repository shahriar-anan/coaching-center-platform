# Agent E: offline sales in the overview, stock history and Finance (stage M4)

**Worktree:** `F:\cc-wt\sl-e` · **Branch:** `feat/sl-e` · **Wave:** W2 (in parallel with C, D, F; they never touch your files).
Your branch starts after agents A and B were merged. The tables `shop_offline_sales` and `shop_offline_sale_items`, and the
`shop_stock_moves.offline_sale_id` column, exist (`api/src/main/resources/db/migration/V123__shop_offline_sales.sql`). Read it first.

## Goal
1. **Bookstore overview:** next to online sales, show offline sales for today, 7 days and 30 days. Top sellers and "sold in 30 days"
   count offline copies too.
2. **Stock history:** show the new reasons "Offline sale" and "Offline sale void", with the sale code.
3. **Finance:** a new income source `OFFLINE_BOOK_SALES` ("Offline book sales"), listed with the book sources.

## Rules (from PLAN.md section 6; read it too)
- Edit **only** these files:
  - API:
    - `api/.../shop/orders/ShopOverview.java`, `ShopOverviews.java`;
    - `api/.../shop/catalog/ShopStockService.java`;
    - `api/.../finance/FinanceService.java`.
  - Web:
    - `web/src/components/shop/admin/orders/overview-page.tsx`;
    - `web/src/components/shop/admin/catalog/stock-page.tsx`;
    - `web/src/lib/api/shop/types.ts` (only the `Overview` and `StockMove` types);
    - `web/src/lib/api/exam/finance.ts`;
    - `web/src/components/staff/finance/finance-theme.tsx`, `finance-entries-page.tsx`;
    - any other web file where `tsc` says a `Record<FinanceSource, …>` misses the new key (list each in your report).
  - i18n:
    - `web/src/i18n/messages/{en,bn}/finance.ts`;
    - `{en,bn}/shopAdmin.ts` (overview keys only);
    - `{en,bn}/shopCatalogAdmin.ts` (stock reason keys only).

  (`api/...` = `api/src/main/java/com/coachingcenter/api`.)
- No tests, no servers, no database. Never read or print `api/.env`.
- Checks: `cd api && ./mvnw -q -o compile`; `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`; `npx eslint <files>`.
- Commit on `feat/sl-e` only, ending with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.

**"Offline copies of a book"** means, everywhere below, the copies from **non-void** offline sales:
- a book line counts its `qty` for that book;
- a set line counts its `qty` for **each** book of the set (`shop_set_books`).

As SQL, for a given `:since` date (a Dhaka `LocalDate`):
```sql
select x.book_id, sum(x.qty) as qty from (
    select i.book_id, i.qty from shop_offline_sale_items i
    join shop_offline_sales s on s.id = i.sale_id
    where i.book_id is not null and s.voided_at is null and s.sold_on >= :since
    union all
    select sb.book_id, i.qty from shop_offline_sale_items i
    join shop_offline_sales s on s.id = i.sale_id
    join shop_set_books sb on sb.set_id = i.set_id
    where i.set_id is not null and s.voided_at is null and s.sold_on >= :since
) x group by x.book_id
```

## Part 1: overview API

### 1.1 `ShopOverview.java`
Add a field `Sales offlineSales` **right after** `Sales sales`:
```java
public record ShopOverview(Sales sales, Sales offlineSales, NeedAction needAction, BigDecimal codDue, List<Book> lowStock, long outOfStock,
		List<TopSeller> topSellers, List<SearchMiss> searchMisses, List<Waiting> waiting) {
```
Update the `Sales` JavaDoc: "Paid money in the last 1, 7 and 30 Dhaka days (today counts as the first day). For offline sales, `orders` is the number of sales."

### 1.2 `ShopOverviews.java`
1. Add a method:
   ```java
   	/** Offline sales that are not void, sold on or after the day: their total and how many there were. */
   	private ShopOverview.Period offlinePeriod(LocalDate from) {
   		return jdbc.queryForObject("""
   				select coalesce(sum(total), 0) as amount, count(*) as orders
   				from shop_offline_sales where voided_at is null and sold_on >= :from
   				""", new MapSqlParameterSource("from", java.sql.Date.valueOf(from)),
   				(rs, i) -> new ShopOverview.Period(rs.getBigDecimal("amount"), rs.getLong("orders")));
   	}
   ```
2. In `overview()`, build
   `ShopOverview.Sales offline = new ShopOverview.Sales(offlinePeriod(today), offlinePeriod(today.minusDays(6)), offlinePeriod(today.minusDays(29)));`
   and pass it as the second argument of `new ShopOverview(...)`.
3. **Sold in 30 days:** in `books(Instant since)`, the `sold30` column must add the offline copies.
   - Change the method to `books(Instant since, LocalDate sinceDay)` and pass `today.minusDays(29)` from `overview()`.
   - Add the offline count to the select:
     ```sql
     (select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
         where i.book_id = b.id and s.voided_at is null and s.sold_on >= :sinceDay)
     + (select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
         join shop_set_books sb on sb.set_id = i.set_id
         where sb.book_id = b.id and i.set_id is not null and s.voided_at is null and s.sold_on >= :sinceDay)
     ```
     Add it to the existing online `sold30` sub-select inside the same expression (`(online) + (offline books) + (offline sets) as sold30`).
   - Add `.addValue("sinceDay", java.sql.Date.valueOf(sinceDay))` to the parameters.
   - Top sellers already use `sold30`, so they include offline copies with no other change.
4. Update the class JavaDoc / method JavaDoc lines that describe the numbers.

## Part 2: stock history API (`ShopStockService.java`)
1. `StockMove` gets a new field `offlineSaleId` (UUID) and `offlineSaleCode` (String) **after** `orderNo`:
   `public record StockMove(UUID id, UUID bookId, String bookTitle, int delta, int after, String reason, String orderNo, UUID offlineSaleId, String offlineSaleCode, String note, String byName, Instant at)`
2. In the moves query, add `m.offline_sale_id, os.sale_code` to the select and
   `left join shop_offline_sales os on os.id = m.offline_sale_id` after the orders join.
3. Update the `move(rs)` mapper to read them (`rs.getObject("offline_sale_id", UUID.class)`, `rs.getString("sale_code")`).
4. Search the file and the `shop` package for other `new StockMove(` calls (`grep -rn "new StockMove(" api/src/main/java`) and add
   the two new arguments there too (`null, null` when unknown).

## Part 3: Finance API (`FinanceService.java`)
1. Add the constant after `BOOK_REFUNDS`:
   ```java
   	/** Offline book sales recorded by staff, counted as income on the sale date; void sales are left out. */
   	public static final String OFFLINE_BOOK_SALES = "OFFLINE_BOOK_SALES";
   ```
2. Add `OFFLINE_BOOK_SALES` to `ALL`, right after `BOOK_SALES`.
3. Add an entry to `BOOK_PARTS`. `Map.of` takes up to 10 pairs, so a third pair is fine:
   ```java
   OFFLINE_BOOK_SALES, """
   		select 'OFFLINE_BOOK_SALES' as source, s.sold_on as paid_on, 'Offline book sale ' || s.sale_code as description,
   		  s.total as amount, 'INCOME' as direction, s.sale_code as reference, s.id as id, cast(null as uuid) as batch_id
   		from shop_offline_sales s
   		where s.voided_at is null and s.sold_on between ? and ? and s.total > 0
   		"""
   ```
   Each select there must have **exactly one** date predicate with two `?` placeholders. This one does.
4. `direction(...)` returns INCOME for anything not listed as an expense, so no change there. Read the whole file for any other
   switch, list or map of sources (search `BOOK_SALES` in it) and add `OFFLINE_BOOK_SALES` next to `BOOK_SALES` in each one. Write
   them in your report.
5. Search the rest of the API (`grep -rn "BOOK_SALES" api/src/main/java`). If another class lists the sources (for example the
   accounting module or a controller), add the new one there **only if** that file is a list of finance sources, and name it in your
   report.

## Part 4: web

### 4.1 `web/src/lib/api/shop/types.ts`
- `Overview` gets `offlineSales` with the same shape as `sales`, right after `sales`.
- `StockMove`:
  - `reason` adds `"OFFLINE_SALE" | "OFFLINE_VOID"`;
  - add `offlineSaleId?: string | null;` and `offlineSaleCode?: string | null;` after `orderNo`.

### 4.2 `web/src/components/shop/admin/orders/overview-page.tsx`
**`SalesCards`.** Each period cell shows:
- the **total** (online + offline) as the big number: `Number(online.amount) + Number(offline.amount)`;
- under it, one meta line `t("shopAdmin.overview.sales.split", { online: formatMoney(online.amount), offline: formatMoney(offline.amount) })`;
- the existing orders line, now `t("shopAdmin.overview.sales.counts", { orders: online.orders, sales: offline.orders })`.

**The chart panel** (the second component, ~line 47) uses the same total per period.

Build the periods array with both values, for example
`{ key: "today", label, online: overview.sales.today, offline: overview.offlineSales.today }`.

Add, under the sales cards, a small `Link` "Offline Sales" to `/staff/bookstore/offline-sales` (`t("shopAdmin.overview.offlineLink")`).

### 4.3 `web/src/components/shop/admin/catalog/stock-page.tsx`
- `REASON_KEY` gets `OFFLINE_SALE: "reasonOfflineSale"` and `OFFLINE_VOID: "reasonOfflineVoid"`.
- Where a move shows its order number (find `orderNo` in the file), also show the sale code when `offlineSaleCode` is set, as a
  `Link` to `/staff/bookstore/offline-sales/${offlineSaleId}`. Copy how the order number is shown.

### 4.4 Finance web
- `web/src/lib/api/exam/finance.ts`:
  - `FINANCE_SOURCES`: add `"OFFLINE_BOOK_SALES"` right after `"BOOK_SALES"`;
  - `INCOME_SOURCES`: add it after `"BOOK_SALES"`;
  - `BOOK_SOURCES`: add it (so it hides when the shop is off).
- `web/src/components/staff/finance/finance-theme.tsx`:
  - add a new colour variable `--fin-src-13` in **each** of the three blocks where `--fin-src-12` is defined (~lines 20, 35, 50). Use
    `#7a5c99` in the light block and `#b59ad6` in both dark blocks;
  - add `OFFLINE_BOOK_SALES: "var(--fin-src-13)"` to `SOURCE_COLOR`.
- `web/src/components/staff/finance/finance-entries-page.tsx`: the `books` group becomes
  `["BOOK_SALES", "OFFLINE_BOOK_SALES", "BOOK_REFUNDS"]`.
- Run `tsc`. Every error like "Property 'OFFLINE_BOOK_SALES' is missing in type Record<FinanceSource…>" points to a file that needs
  the key. Add it there, copying the `BOOK_SALES` entry's style. List each file in your report.

### 4.5 i18n (exact texts; add to both languages)

| File | Key path | en | bn |
|---|---|---|---|
| `finance.ts` | next to `BOOK_SALES` in the same object | `OFFLINE_BOOK_SALES: "Offline book sales"` | `OFFLINE_BOOK_SALES: "অফলাইনে বই বিক্রি"` |
| `shopAdmin.ts` | `overview.sales.split` | `Online {online}, offline {offline}` | `অনলাইনে {online}, অফলাইনে {offline}` |
| `shopAdmin.ts` | `overview.sales.counts` | `{orders} orders, {sales} offline sales` | `{orders}টি অর্ডার, {sales}টি অফলাইন বিক্রি` |
| `shopAdmin.ts` | `overview.offlineLink` | `Offline Sales` | `অফলাইন বিক্রি` |
| `shopCatalogAdmin.ts` | next to `reasonReturn` (same object) | `reasonOfflineSale: "Offline sale"`, `reasonOfflineVoid: "Offline sale void"` | `reasonOfflineSale: "অফলাইন বিক্রি"`, `reasonOfflineVoid: "অফলাইন বিক্রি বাতিল"` |

If `finance.ts` has the source names in more than one object (for example a short and a long label), add the key to each and say so in
your report. Leave the old `overview.sales.orders` key in place (another screen may use it).

## Part 5: checks and finish
1. `cd api && ./mvnw -q -o compile`: no output.
2. `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors. `npx eslint` on your changed web files.
3. Commit: `Bookstore: offline sales in the overview, stock history and Finance` with the trailer line.
4. Write `docs/staff-library/reports/E.md`:
   - every file;
   - every extra place you added `OFFLINE_BOOK_SALES`;
   - test files that construct `ShopOverview` or `StockMove` or list finance sources (search `api/src/test` and `web/src/**/__tests__`;
     list them, do not edit them);
   - open questions.
   Commit it.
5. Final message: commit hashes and files.
