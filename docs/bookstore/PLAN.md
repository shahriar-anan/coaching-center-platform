# Bookstore: plan

13 Dec 2026. Branch `feat/ui-overhaul`. The research behind it is in [research.md](research.md). How it is built by several agents is in
[orchestration/README.md](orchestration/README.md), and the exact routes, data and types are in
[orchestration/contracts.md](orchestration/contracts.md).

Go given by Shahriar on 13 Dec ("after you finished with plan start the execution").

## 1. Decisions (Shahriar, 13 Dec)

| # | Decision |
|---|---|
| D1 | Printed books only. E-books later. |
| D2 | **One category per book**, no tree. Plus optional **"Useful for" exam tags** (BJS Preliminary, BJS Written, Bar Council MCQ, Bar Council Written, Viva…), managed by the admin. |
| D3 | **Search and filters:** name, writer, publisher, price range, availability, on sale, language, category, useful-for tag, SYMAM LAW publications. Sort by relevance, newest, best selling, price, discount. Search also matches other names (CPC, দেওয়ানি কার্যবিধি, dewani) and forgives typos. |
| D4 | **A modern design in the current theme**, with **featured sections** (new, best selling, our publications, on sale, sets, hand-picked) and **banners**, all managed by the admin. |
| D5 | **A full admin section, "Bookstore"**, in the staff sidebar (section 6). |
| D6 | **Delivery:** Inside Rajshahi city / Outside Rajshahi city, two flat fees set by the admin, an optional free-delivery amount, or **pickup** at the centre (Binodpur Bazar, Motihar). |
| D7 | **Payment:** online in full (SSLCommerz), or cash on delivery with the delivery charge paid online first (switchable), or pay at pickup. |
| D8 | **Stock:** an optional count per book. Without a count, staff set In stock / Out of stock by hand. |
| D9 | **Discounts section** (no coupons): a sale price per book with dates, and discount campaigns (% or fixed) on all books, a category, a writer, a tag or chosen books, with dates. Optional **student price** for enrolled students. |
| D10 | **Reviews and ratings** in the first release, **configured by the admin**: on or off, who may review (buyers only or any signed-in user), approval first or publish at once, text allowed or stars only, stars on cards or not. |
| D11 | **Roles:** both admins work drafts, stock, orders and reviews; only the Master Admin publishes, sets prices and discounts, cancels and refunds, marks cash received, and changes settings. |
| D12 | **No content from the client yet.** Books without a picture get a generated cover. The store stays switched off until staff add books. |
| D13 | **Later, not in this build:** e-books, coupons, pre-orders, a full reports page, the courier API, an outside fraud checker, and offering a book at course checkout. |
| D14 | **Agents:** Haiku 5.5 on high effort. **Tests:** agents write tests; web suites run; **no API test suites** for now (API compile only). |

## 2. The site as it stands (checked 13 Dec)

- **Branch:** `feat/ui-overhaul` at `2db976fc`. It is not pushed, and Production is at Flyway 113. The branch adds V114–V116 (committed) and V117 blog comments (uncommitted until step 0.1).
- **The old Phase 2 book shop** (`library/`, `purchases/`, tables `books`, `book_categories`, `book_orders`, `payments`) has no page.
  - **It cannot be dropped.** The old `payments` table still holds the old exam-module purchases (`ExamModulePurchaseService`) and feeds Finance's "Other online" source.
  - The bookstore therefore **leaves all old code and tables alone**. It uses new tables (`shop_*`), a new Java package (`com.coachingcenter.api.shop`), API paths under `/shop`, and web routes under `/books`.
  - A clean-up of the old code is a separate, later task.
- **Reused as they are:**
  - **Payments:** SSLCommerz through `exams/LiveExamPaymentGateway` (a `Checkout` with its own `callbackPath`), as course orders do (`lms/money`). Receipts use PDFBox, as `LmsReceiptPdf` does.
  - **Settings:** the `site_settings` key–value table (V114, `HomepageVideoService`).
  - **Notifications:** the student notices table (`StudentNoticeWriter`; kinds last listed in V112) and staff notifications (`StaffNotificationWriter`).
  - **Images and PDFs:** `ExamImageStorage` (covers, resized, location data stripped); `PdfUploads` and `PdfViewCopies`.
  - **Rules and money:** the rich-text sanitiser; Finance sources (`FinanceService`); payment records (`offline/PaymentRecord*`); the switch pattern (`LmsSwitch`, `LmsSwitchFilter`, `NEXT_PUBLIC_COURSES`).
  - **Web:** the UI kit in `web/src/components/ui`; the course card price row and buy card; the blog band; the PDF viewer.
- **Header:** the desktop menu shows from 1280 px with six items. The bookstore adds a **"Library" menu** (Bookstore, Free materials) in place of the Materials item, and a cart button that shows only when the cart has something.
- **Student area:** "My orders" is `/my-modules` (exam purchases). Book orders get their own page, `/books/orders`, linked from the student menu.

## 3. What shoppers see

### 3.1 Bookstore home `/books`
1. **A hero banner**: 1–3 admin slides, with manual arrows, a slow automatic advance that stops on hover or focus, and no autoplay for reduced motion. With no banners, the navy band with the headline and the delivery promise shows instead.
2. **A delivery strip:** Rajshahi city fee, outside fee, cash on delivery, pickup.
3. **Category tiles and "Useful for" chips.**
4. **Admin sections, in the admin's order.** The defaults: Our publications, New arrivals, Best sellers, Book sets, On sale.
   - Each section is one row of cards that scrolls sideways on phones, with "See all", which opens the browse page with that filter.
5. A search box in the band with suggestions as you type (covers, writers, categories).

### 3.2 Browse `/books/browse`
- **Desktop:** filters in a left column, with the results grid (4 a row) and a sort menu on the right. Above the grid, a row shows the filters in use, each with ×, plus "Clear all" and the count ("124 books").
- **Phone:** a "Filters" button with a count opens a sheet that ends in "Show 24 books". Sort is a select.
- **Filters:**
  - Category (one level); Useful for; Writer (searchable list with counts); Publisher (searchable list with counts);
  - Price (min and max boxes, plus quick ranges); Availability (In stock only); On sale; Language; SYMAM LAW publications.
- **Everything is kept in the address.** "Load more" adds 24 at a time.
- **No results:** "Did you mean …" when a close name exists, then the categories and best sellers. The search is logged for the admin.

### 3.3 Book page `/books/<id>`
- **Desktop has three columns:**
  - **Left:** the cover gallery, and a "Look inside" button that opens the PDF viewer.
  - **Middle:**
    - badges, the title and subtitle, writers (links to their pages), publisher;
    - edition · year · pages · language;
    - **"Updated up to"** in its own highlighted line, the rating summary, and a short description;
    - "Part of a set" boxes.
  - **Right, a sticky buy card with the gold top edge:**
    - the price, the crossed-out list price, "% off" and "Sale ends 31 Dec";
    - the stock line;
    - delivery fees and days, cash on delivery, pickup;
    - quantity, **Add to cart** and **Buy now**;
    - wishlist (heart) and share.
  - **Out of stock:** "Notify me when it is back" replaces the buttons.
- **Below the columns:** tabs for About, Details (a table), Contents and Reviews, then shelves: Often bought together, More by this writer, More in this category, Recently viewed.
- **Phone:** the cover, title, price and stock, then a **fixed bottom bar** with the price and the two buttons.

### 3.4 Writer page `/books/writers/<id>` and set page `/books/sets/<id>`
- **Writer page:** the name in both languages, an optional short note, and the writer's books as a grid.
- **Set page:** the books in the set (covers fanned in the header), the set price against the sum of single prices ("Save ৳350"), and Add to cart.

### 3.5 Cart, checkout, orders
- **Cart `/books/cart`:**
  - The cart is kept in the browser (local storage) until checkout, and prices are checked by the server.
  - It shows rows with small covers, the quantity and Remove, any problems ("Only 2 left", "No longer sold"), the "Add ৳X more for free delivery" line, and the totals.
- **Checkout `/books/checkout`** (sign-in needed) is one page with three numbered cards:
  1. **Delivery:** Inside Rajshahi city, Outside, or Pickup, as radio cards with fees. Then the name, phone, district (64), area and address; the last address is filled in next time.
  2. **Payment:** Pay online now, or Cash on delivery ("pay ৳60 delivery now, ৳450 on delivery"), with the card and mobile-money logos. Pickup is paid at the centre.
  3. **Review:** the items and totals, and one button ("Pay ৳510", "Pay ৳60 and place order", "Place order").
  - On a phone the total and the button stay fixed at the bottom.
- **Orders `/books/orders`** (list) and `/books/orders/<id>`:
  - the order number and a vertical status timeline;
  - the courier with a "Track parcel" link;
  - items, address and payments;
  - "Pay now" while payment is unfinished, and "Cancel" while it is still Placed;
  - the receipt PDF, and "Buy again".
- **Wishlist `/books/saved`**, and a "Books" tab on the existing Wish List page.
- **Notifications** in the student inbox: confirmed, shipped, ready for pickup, delivered, cancelled, back in stock.

### 3.6 Elsewhere on the site
- **Main homepage:** an optional "From our bookstore" row that the admin switches on and points at one section.
- **The header:**
  - the **Library** menu;
  - the **cart button**;
  - the student menu adds **Book orders** while the switch is on.

## 4. Statuses

`AWAITING_PAYMENT` → (online full) `CONFIRMED` / (COD advance) `PLACED`; `PLACED` → `CONFIRMED` (staff, after a call if needed);
`CONFIRMED` → `PACKED` → `SHIPPED` (courier + tracking) → `DELIVERED`; pickup: `CONFIRMED` → `READY_FOR_PICKUP` → `COLLECTED`.
`CANCELLED` (with reason; paid money refunded by hand on the SSLCommerz panel and recorded), `RETURNED` (stock back), `EXPIRED`
(unpaid for 24 h). Stock is taken at `CONFIRMED`, given back on cancel after confirm and on return.

## 5. Prices

The shown price is the lowest of:
- the list price;
- the book's sale price while its dates hold;
- the best active campaign covering the book (% of list or a fixed amount off), rounded to whole taka;
- the student price, when the setting is on and the buyer has an active course enrolment or offline admission.

Sets have their own fixed price. The card shows the crossed-out list price and the "% off" (rounded down) whenever the price is below the list price.

## 6. The staff "Bookstore" section

| Page | Contents |
|---|---|
| Overview `/staff/bookstore` | Sales today / 7 / 30 days; orders needing action; COD cash due; low and out of stock; top sellers; searches that found nothing; back-in-stock waiting lists. |
| Orders | Status tabs with counts; filters; search; bulk Packed / Shipped / Print. The order page has the timeline, the allowed next steps only, the phone-confirmed flag, notes, address edit before shipping, courier and tracking, cancel or refund, return, cash received, and the buyer's history. Invoice and courier-slip PDFs (one or many). CSV export. |
| Books | List with filters, inline price and stock, bulk actions, duplicate, **CSV import with preview** and CSV export. The editor has a live card preview; cover, gallery, Look-inside PDF, writers, category, tags, other names, "Updated up to" and contents. |
| Categories · Useful-for tags · Writers | Simple bilingual lists with order; anything in use can't be deleted. |
| Sets | As course packages. |
| Storefront | Sections (hand-picked or automatic, with order, dates and show / hide), banners (image, link, dates), and a preview of the home on a chosen date. |
| Discounts | Sale prices per book (with bulk), campaigns, and the student price switch. |
| Stock | Stock changes with a reason, adjustment, low-stock list, back-in-stock waiting lists. |
| Reviews | Waiting / published / hidden; approve, hide, feature, delete. |
| Customers | Buyers with orders, spend, delivered and returned; COD block by account or phone. |
| Settings | Delivery, COD rules, pickup, couriers, order number prefix, invoice footer, badges (new days, best-seller count), reviews, student price, homepage row. |

Every staff action is written to the audit log. Book payments show in Finance and Payment records as "Book sales".

## 7. How it is built (detail in orchestration/README.md)

| Phase | Who | What | Gate |
|---|---|---|---|
| 0 | Orchestrator | Commit the blog comments; integration branch; contracts; **foundation** (V118 schema, `shop` root package: switch, errors, permissions, pricing, stock, settings, notices facade, shared types); web foundation (types, query keys, message files, routes, nav, **design kit**: cover, card, price, badges, stock line) | Gate 0: API compile, web typecheck and lint, the existing web suite, kit screenshots |
| 1 | Agents A, B, C, D (API, parallel) | A catalogue admin, B storefront and public catalogue, C cart, checkout, orders and money, D reviews, wishlist, alerts | Gate 1: merges, API compile, a smoke script against the dev API |
| 2 | Agents W1, W2, W3, W4 (web, parallel) | W1 public store, W2 cart, checkout, orders, wishlist and reviews, W3 staff overview, orders, customers and settings, W4 staff catalogue, storefront, discounts, stock and reviews | Gate 2: merges; full web suite, typecheck, lint and build with release flags; browser screenshots of every page (light, dark, phone, Bangla) |
| 3 | Orchestrator | Fixes, sample books in the sample database, handoff | Shahriar's check |
| Release | Shahriar's go only | V117 and V118 on production (with a check that `pg_trgm` can be created), build with `SHOP=1` | – |

## 8. UI method (summary of the earlier UI plan)

- **Reuse the site's parts:** course card anatomy, the price row, the buy card, the blog band, chips, segmented controls, sheets and dialogs.
- **Change only what a printed book needs:** portrait 2:3 covers, delivery and stock on every page, and the cart.
- **Order content by the buyer's questions.**
- **Phone first; Bangla, English, light and dark.**
- **Generated covers** when there is no picture.
- **Judge by screenshots at each gate.**
