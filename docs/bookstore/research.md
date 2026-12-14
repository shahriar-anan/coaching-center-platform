# Bookstore: research findings and recommendations

13 Dec 2026. Companion to `library-bookstore-plan.md`. **Findings and recommendations only: the plan is updated after Shahriar
picks from section 5.**

New rules from Shahriar (13 Dec):
- **One category per book, no tree.**
- **Filters:** name, writer, price, availability and more.
- **A modern design in the current theme**, with featured sections (popular, new and so on) managed by the admin.
- **A full admin section.**

## 1. What the research says

### 1.1 Search and filters
- **Filtering is where most stores fall short.** Baymard's 2025 benchmark rates the product list and filtering of 58% of desktop sites and 78% of mobile sites "mediocre or worse".
  - The common faults: no summary of the filters in use (28% of sites), filters lost while browsing (20%), unclear filter names (40% on mobile), and only one choice allowed per filter (about 14%).
  - The fix is a visible row of the filters in use, each removable, plus "Clear all". Use a label as well as a number ("3 filters"), not just "Filter (3)".
- **Rokomari's filters**, the local standard: category, author, publisher, price (slider), discount (slider), language and rating, plus sort.
- **Search must survive typos and other names.**
  - Baymard found that on 69% of sites shoppers are misled because autocomplete breaks on misspellings. Its fix is mapping misspellings and synonyms to the right names.
  - Phonetic misspellings are common when someone has only heard a name. That is exactly the case for law books, where shoppers search by abbreviation ("CPC", "CrPC"), by Bangla name ("দেওয়ানি কার্যবিধি") or by an English spelling of the Bangla ("dewani").
- **Searches that find nothing** should be logged and reviewed. Recurring ones become synonyms or a shelf.

### 1.2 What buyers expect besides search
- **Wishlist, "notify me when it is back in stock" and pre-orders** are standard. Back-in-stock alerts bring buyers back. Pre-order is the usual answer for a new edition that isn't printed yet.
- **Recently viewed** books, on the account page or under a book.
- **Book sets** ("complete set"), as coaching-run stores do.
- **The product page:** the book should be understood on the first screen, and trust details (policy, delivery, payment) should sit next to the buy button, not below it.
- **Reviews** near the top of the details.
- **Bookstore pages** should make best sellers, new arrivals, authors, deals and reviews easy to reach, without clutter.

### 1.3 Featured sections managed by the admin
- Stores mix two kinds of shelf:
  - **Automatic** ones by rule (new arrivals, best sellers, a category), which stay current with no work;
  - **Hand-picked** ones (staff picks, a campaign or exam-season list).
- Homepage sections such as "Trending now" or "Staff picks" are built from these.
- **Avoid too many shelves for too few books:** 30 products across 25 collections is a warning sign, and any book should be 3–4 clicks from the shop's home.

### 1.4 Admin sections in other stores
- **Stock:**
  - a low-stock alert per book (not one global number);
  - a stock dashboard (low, out, lost sales);
  - a full history of stock changes;
  - a CSV export.
- **Bulk CSV import** for prices and stock, safest with a preview (before → after) before anything is saved.
- **Dashboard:** orders, revenue, low-stock books, recent orders and top sellers.

### 1.5 Cash on delivery in Bangladesh
- Fake or refused COD orders are the main cost.
- **Courier "fraud checkers"** look up a phone number's past delivered and returned parcels across Steadfast, Pathao, RedX, Paperfly and Carrybee.
- **Guidance:**
  - confirm every COD order by call or SMS;
  - ask for the delivery charge in advance from risky buyers;
  - don't treat a new number as suspicious.
- The thresholds quoted (80% safe, below 45–50% risky) come from vendors and are not proven.
- **Courier APIs:** Pathao has a merchant API (create parcels, read status, webhooks with a signature). I could not confirm Steadfast's API from the search.

## 2. Ideas that fit SYMAM LAW in particular (my own)

- **"Updated up to"**: law books go out of date when an act changes. A line such as "Updated to the 2025 amendment" next to the edition is the trust signal law buyers care about most.
- **Other names for search:** each book gets a short list of names people search by (CPC; Code of Civil Procedure; দেওয়ানি কার্যবিধি; dewani). The search also forgives typos. This is the single biggest search win for law books.
- **"Useful for" exam tags**, optional, kept separate from the single category: BJS Preliminary, BJS Written, Bar Council MCQ, Bar Council Written, Viva. A candidate can filter "books for Bar Council Written" in one tap.
- **Books for a course or exam package:** shown on course pages, and offered at checkout of a course ("Add the printed book for ৳X").
- **Student price**, optional: students with an active course or offline batch see a lower price.

## 3. Recommended shopper features

### 3.1 Search, filters and sort (`/books`)
- **Search box:** title, writer, publisher and other names, with typo tolerance and suggestions as you type (covers and titles).
- **Filters:**
  - Category (one level);
  - Writer and Publisher (each a searchable list with counts);
  - Price (a range with min / max boxes; a slider is hard to use on phones);
  - Availability (In stock, Pre-order, include out of stock);
  - On sale;
  - Language (Bangla, English);
  - Useful for (exam tags, if 2.3 is accepted);
  - SYMAM LAW publications.
- **Sort:** Relevance, Newest, Best selling, Price low → high, Price high → low, Biggest discount.
- **Layout:**
  - On desktop, filters sit in a left column, and a row of the filters in use (each with ×) plus "Clear all" sits above the results.
  - On phones, a "Filters" button opens a sheet with a "Show 24 books" button.
  - Everything is kept in the page address, so a filtered list can be shared or bookmarked.
- **No results:** "Did you mean…", the nearest category, and popular books. The search is logged for the admin.

### 3.2 Discovery
- **Shop home made of admin sections** (section 4.2). The default set:
  1. Hero banner (1–3 slides);
  2. Our publications;
  3. New arrivals;
  4. Best sellers;
  5. Book sets;
  6. On sale;
  7. Browse by category (tiles).
- **Badges on covers:** New (automatic for 30 days), Best seller (automatic, top sellers), % off, Pre-order, Only N left, SYMAM LAW.
- **On the book page:**
  - "Often bought together" (from real orders, or from sets until there are enough orders);
  - "More by this writer";
  - "More in this category";
  - "Recently viewed".
- **Writer pages:** all books by a writer (a link from the writer's name).
- **On the main homepage:** an optional "From our bookstore" row, switched on by the admin.

### 3.3 Buying and after
- Cart, checkout, cash on delivery or online, pickup, order timeline and receipts (as in the plan).
- **Wishlist:** the student area's existing "Wish List" also holds books.
- **Notify me when back in stock:** an in-app notification, and an email once mail works.
- **Pre-order** with the expected date; paid or COD as usual. The order waits in "Pre-order" until stock arrives.
- **Reviews and ratings** from buyers whose order was delivered. They wait for approval, like course reviews.
- "Buy again" on past orders.
- **A delivery time line** set by the admin ("Rajshahi 1–2 days, elsewhere 2–4 days"), next to the buy button.

## 4. Recommended admin section: "Bookstore" in the staff sidebar

| Page | What it does |
|---|---|
| **Overview** | Sales today / 7 days / 30 days; orders needing action (new, to confirm by call, to pack, to ship); COD cash still due from couriers; low-stock and out-of-stock books; top sellers; searches that found nothing; back-in-stock requests. |
| **Orders** | Status tabs with counts; filters (status, payment, delivery area, date, courier); search by number, name or phone. **Bulk:** mark packed, mark shipped, print invoices or courier labels. An **order page** with timeline, internal notes, "Confirmed by phone", edit address before shipping, courier and tracking, cancel or refund record, and the buyer's history (orders delivered and returned). CSV export. |
| **Books** | A list with search and filters (category, status, stock, sale); stock and price edited in the row; **bulk** publish / hide / change category / set sale %; duplicate a book; **CSV import with a preview** (adds many books at once, useful since the client starts with nothing) and CSV export. The editor shows a live card preview. |
| **Categories** | One level, bilingual, ordered; a category with books can't be deleted. |
| **Book sets** | As course packages. |
| **Storefront** | The shop home's **sections**: add, order by drag, show / hide, and dates for each. Each is either **hand-picked** (choose books) or **automatic** (New, Best selling over 30/90 days, On sale, a category, Our publications, Pre-orders), with a maximum count. **Banners**: image, title, link and dates. A preview of the shop home before saving. |
| **Stock** | Stock changes with a reason (received, damaged, correction, return) and who made them; a low-stock level per book (default from Settings); the waiting list of back-in-stock requests per book. |
| **Promotions** | A sale price with start and end dates (per book or in bulk). **Coupons:** code, % or fixed, minimum order, usage limit, expiry, and one use per account. |
| **Customers** | Buyers with order count, money spent, and delivered / returned counts. **Block COD** for an account or phone number. |
| **Reviews** | Approve, hide or feature (if reviews are accepted). |
| **Reports** | Sales by day, book, category and writer; payment split (online, COD, pickup); returns; COD outstanding. CSV export. |
| **Settings** | Delivery fees (inside / outside Rajshahi), free-delivery amount, delivery time text; **COD rules** (on / off, advance delivery fee, most open COD orders, block after N returns); pickup address and hours; couriers and tracking links; order number prefix; invoice footer; low-stock default; turn the main homepage row on or off. |

Permissions stay as in the plan: System Admins work drafts and orders; the Master Admin publishes, prices, runs promotions,
cancels and refunds, marks cash received and changes settings. Every staff action is audited.

## 5. What I recommend for the first release, and what can wait

| Feature | First release | Later |
|---|---|---|
| Single category, search with other names and typo tolerance, the filters and sort in 3.1 | ✓ | |
| Admin-managed shop home (sections and banners), badges, writer pages | ✓ | |
| Book page with "Updated up to", Look inside, contents, related shelves, recently viewed | ✓ | |
| Cart, checkout (online / COD / pickup), orders, receipts | ✓ | |
| Wishlist for books, notify when back in stock | ✓ | |
| Admin: Overview, Orders (with bulk and print), Books (with CSV import), Categories, Sets, Storefront, Stock, Settings | ✓ | |
| Customers page with COD block, own return history on orders | ✓ | |
| Sale prices with dates | ✓ | |
| Coupons | | ✓ (or first release if the client runs campaigns) |
| Reviews and ratings | | ✓ |
| Pre-orders | | ✓ |
| "Useful for" exam tags | ask | |
| Student price | ask | |
| Book offered at course checkout | | ✓ |
| Reports page (beyond the Overview figures) | | ✓ |
| Courier API (Pathao first), outside fraud checker | | ✓ |

## Sources

- [Baymard: product list and filtering 2025](https://baymard.com/blog/current-state-product-list-and-filtering)
- [Baymard: autocomplete and misspellings](https://baymard.com/blog/offer-autocomplete-suggestions-for-misspellings)
- [Shopify: no results pages](https://www.shopify.com/au/blog/no-results-found)
- [Fernando UX: showing applied filters](https://www.fernandoux.com/en/wiki/techniques/filters-and-faceted-search/)
- [Rokomari author page filters](https://www.rokomari.com/author/120777)
- [Rokomari publisher page filters](https://www.rokomari.com/book/publisher/588)
- [CirclePOS: bookstore wish lists and restock alerts](https://circlepos.com/a-website-designed-specially-for-local-bookstores/)
- [Shopify: back in stock, pre-order and wishlist app](https://apps.shopify.com/preorder-back-in-stock)
- [Shopaccino: online bookstore guide](https://www.shopaccino.com/blog/want-to-start-an-online-book-store-a-simple-guide-to-launch-your-book-business)
- [Shopify: automated collections](https://help.shopify.com/manual/products/collections/automated-collections)
- [Shopify collections strategy (DEV)](https://dev.to/raxxostudios/shopify-collections-strategy-smart-vs-manual-3o6j)
- [Seahawk: book website design](https://seahawkmedia.com/design/book-website-design/)
- [WooCommerce low-stock alerts](https://ecosire.com/apps/woocommerce/woo-low-stock-inventory-alerts)
- [WooCommerce Stock Manager](https://woocommerce.com/products/product-stock-manager/)
- [StockFlow admin demo](https://github.com/Afsana-Jannat/stockflow)
- [Courier success rate for COD sellers (DEV)](https://dev.to/muhibbullah_ansary_2fc1d9/what-a-courier-success-rate-actually-tells-a-cash-on-delivery-seller-l2l)
- [Courier fraud checker 5-step flow](https://cashflowinventory.com/blog/courier-fraud-checker-bangladesh/)
- [SmartPOS BD fraud checker](https://smartposbd.com/en/fraud-checker)
- [Pathao Laravel package (merchant API)](https://packagist.org/packages/devrkb21/pathao-laravel)
- [Clutch: product page trust signals](https://clutch.co/resources/10-ways-to-improve-your-product-page-and-drive-purchases)
- [Makecommerce: product page 2026](https://makecommerce.net/product-landing-page-best-practices-2026-what-to-choose-for-higher-conversions/)
