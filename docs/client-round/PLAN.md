# Client round, 22 Dec 2026: what is built

Written 22 Dec 2026 from Shahriar's conversation with Claude (the client's change list and every answer that followed).
How it is built: [README.md](README.md). Exact data, routes and words: [CONTRACTS.md](CONTRACTS.md). Status: [ORCHESTRATOR-STATUS.md](ORCHESTRATOR-STATUS.md).

**Nothing in this folder is a go.** Building starts only when Shahriar says "start" (or similar) after reading it.

## 0. Ground rules

- **Base:** live code `45df9430` (`demo/client-review`, Flyway 123). Integration branch **`feat/client-round`**, worktree `F:\cc-wt\cr-main`.
  `feat/student-app` and the `app/*` worktrees are never touched.
- **One migration: `V124__client_round.sql`.** The student app's `V124__app_orders.sql` (branch `feat/student-app`, not live) must be renumbered
  to V125 or later before that app ships. This is written down in ORCHESTRATOR-STATUS.md and in memory.
- **Bookstore switch:** everything new in the bookstore sits behind the existing `SHOP_ENABLED` / `SHOP` switch. Courses behind `COURSES`.
- **Deferred, not in this round:** (D1) boxed or animated designs for the top-bar links ("we shall get it later"); (D2) "order marker and exam
  marker" (the client will explain).

## 1. Decisions (Shahriar, 22 Dec)

| # | Decision |
|---|---|
| 1 | The separate **Materials** page comes back. Staff fill it under Staff → Materials (exists). It shows in the visitor bar, the signed-in student's top bar and the student side menu. |
| 2 | In the bookstore, the "Free Books" filter stays but is **called "Materials"** and shows the same materials list. |
| 3 | **Stock:** changes for damaged, lost, a miscount, or receiving copies. "Creating" = a new book or a new batch of copies. Uncounted books stay. |
| 4 | **Delete** of offline sales **and** online orders (paid or not): **Master Admin only**. Claude designs it. The dialog asks whether to put the copies back in stock; the tick **starts on**. |
| 5 | **Void is renamed "Cancel sale"** (Claude's recommendation; the client did not understand "void"). Bangla already says "বিক্রি বাতিল". |
| 6 | **Return / Refund** is a **new operation**, separate from cancel and delete, for offline sales and online orders. It covers anything that "did not go through". Claude designs it. |
| 7 | The refund **policy text and rules come from the client**. Refunds stay **manual** (cash, or by hand on the SSLCommerz panel). |
| 8 | **Offline sale discount** on the whole sale: a percent, a taka amount, or a typed new total; the discount is the difference. Per-book prices stay. The receipt shows one discount line. |
| 9 | **Courier slip**: the client wants to print a slip for an **offline sale** and stick it on the courier box, with **both addresses**. Online orders get the **same new slip**. **One slip per A4 page.** Claude designs it. The slip is offered only when the sale has "Send by courier" on. |
| 10 | **MCQ explanation**: redesign only, no pictures. |
| 11 | **Writers:** one name is enough (English or Bangla). |
| 12 | **Book form:** the side preview panel goes; its buttons move to a bar **above the form**; a Preview button opens the full student book page in a popup. |
| 13 | **Wording:** "Library" becomes **Bookstore** everywhere; Bangla **বুকস্টোর**; the Activity page is **Bookstore Activity** / **বুকস্টোরের কার্যক্রম**. |
| 14 | **Footer (light mode):** a different band of navy. |
| 15 | **Course discount applies to full payment only.** Instalments keep their own typed totals. The page shows "regular price" and "if paid in full". |
| 16 | **Planned counts** (classes, exams) on the course: **required**, shown exactly as typed (no "+"), on the card and the course page. |
| 17 | **Sidebar numbers** for the bookstore, with an **explanation** of each number. Claude's recommendations accepted: shipped-unpaid orders are not counted; the "Needs your attention" strip goes on every numbered page. |
| 18 | All work on a **new branch**; then browser check → full test suites → release. Agents: **Haiku 5.5, high effort.** |

## 2. Features

Each feature lists what the user sees and the **acceptance checks** used in the browser check ([BROWSER-CHECK.md](BROWSER-CHECK.md)).
Owners are the agents in README section 4 (A = API, W = web, O = orchestrator).

### F1. Course: Publish shows right after saving (W1)

**Cause (found 22 Dec):** after Save, the course editor keeps the admin's typed copy. The server returns the saved course in a slightly
different shape (empty strings, number formats), so `dirty` stays true and Publish stays hidden until a refresh remounts the editor.

**Fix:** when the save succeeds, put the server's answer into the query cache and reset the editor's draft to `answer.staged ?? answer.live`.

- [ ] New course → fill the details → Save → **Publish appears at once** (no refresh), for the Master Admin.
- [ ] Published course → change the title → Save → "Changes waiting" and Publish appear at once.
- [ ] Typing again after Save hides Publish until the next Save (as now).

### F2. Course: planned number of classes and exams (A4, W1)

- Details tab: two **required** number fields, "Number of classes" and "Number of exams" (0–999).
- The card and the course page show exactly the typed numbers ("15 classes", "5 exams"; exams hidden when 0).
  A course saved before this release, with no planned numbers, keeps showing the uploaded counts until someone saves it.
- Save and Publish refuse a draft without them (`plannedRequired`).

- [ ] Saving without the numbers shows the field errors; with them, saves.
- [ ] Card and course page show 15 and 5 although only 2 classes are uploaded.
- [ ] An old course (no numbers) still shows its uploaded counts.

### F3. Course: instalments that match what the admin typed (A4, W1)

**What happens today (found 22 Dec):**
1. Every new instalment defaults to "30 days after enrolment", counted from the **enrolment day**, not from the previous instalment. Three
   instalments of 4,000 left at the defaults give "4,000 today + 4,000 on day 30 + 4,000 on day 30": two on the same date.
2. An instalment with a **fixed date that has passed** is added onto the first payment ("8,000 today + 4,000"), so the student sees fewer instalments.
3. The course **discount %** is also taken off every instalment (4,000 becomes 3,600).

**Fix:**
- Instalment *n* defaults to **30 × (n − 1) days** after enrolment (2nd = 30, 3rd = 60, 4th = 90). The "days" box says "days after enrolment".
- **Dates must go up:** from the 2nd instalment on, each must fall later than the one before (days counted from today, fixed dates as
  written). Save refuses `partOrder`; the tab shows it on the row. The 1st instalment (today) is not compared, so an old course whose fixed
  dates have passed can still be saved and only shows the warning below.
- A fixed date already passed shows a red line on the row: "This date has passed. Its amount will be added to the first payment."
- Under each option: "Instalments total ৳X · Full price ৳Y" (and "৳Z more than paying in full" when X > Y).
- **The discount is for full payment only.** Instalment options are never discounted (server and web). The discount can be a **percent or a
  taka amount** (so "12,000 regular, 10,000 if paid in full" is exact). It keeps its optional end date.
- The course page and checkout say "**if paid in full**" beside the discounted price when the course has instalment options.

- [ ] Course 12,000, discount ৳2,000, option 3 × 4,000 at the defaults: the student sees "৳10,000 if paid in full" and
      "4,000 today + 4,000 on <+30 days> + 4,000 on <+60 days>"; checkout charges 10,000 for full and 4,000 for the first instalment.
- [ ] Setting the 3rd instalment earlier than the 2nd refuses the save with the row message.
- [ ] A course with a percent discount still works; the card shows the struck-out price.

### F4. Materials page and menu (W5)

- `/materials` shows the Materials page again (no redirect to the bookstore).
- "Materials" sits in the visitor top bar (after Bookstore) and the phone drawer, the signed-in student's top bar (after Routine) and the
  student side menu (exists).
- In the bookstore browse page, the "Free Books" choice is renamed **Materials** (same list, same address `/books/browse?type=free`).

- [ ] Visitor, student and phone menus show Materials; it opens `/materials` with the free PDFs.
- [ ] Bookstore browse: the choice reads "Materials" and shows the same list.

### F5. "Library" becomes "Bookstore" (O, last step before the browser check)

Every user-facing "Library" / "লাইব্রেরি" / "বইঘর" / "বুকস্টোর"-variant in `web/src/i18n/messages/{en,bn}/**` (not `legacy.ts`) becomes
**Bookstore** / **বুকস্টোর**. Page titles and the staff Activity page included ("Bookstore Activity" / "বুকস্টোরের কার্যক্রম").
Code names, routes (`/books`) and keys (`navLibrary`) stay.

- [ ] `grep -ri "library" web/src/i18n/messages/en --exclude=legacy.ts` and the Bangla words in `bn` return nothing user-facing.

### F6. Footer colour in light mode (W5)

New theme tokens `--footer` and `--on-footer`. Light mode: **`#163a63`** (a brighter navy than the hero band `#0e2746`, so the two never
merge) with `--on-footer: #eef3fa`; dark mode keeps today's band (`var(--band)` / `var(--on-band)`). The footer always uses the light
logo variant meant for dark backgrounds, and every text and icon colour inside it reads on navy (contrast at least 4.5:1).

- [ ] Light mode footer is navy and readable; dark mode unchanged; phone width fine.

### F7. Stock page (A3, W2)

The page becomes a working stock screen:
1. **All books with their stock** (the staff books list API with its filters `stock = "" | LOW | OUT | COUNTED | MANUAL` and search), 50 a
   page. Columns: book, stock now (count, or "in stock / out of stock by hand"), low-stock level, actions.
   Filter chips: All, Low, Out, Counted, Not counted. A "**New book**" button (to `/staff/bookstore/books/new`).
2. Row actions: **− and +** buttons that open the stock dialog with the change already set to −1 / +1, and "**Change stock**".
   Uncounted books get "Mark in stock / out of stock" as now.
3. The **stock dialog** (counted books) has two modes:
   - **Add or remove copies:** a number with − / + steppers, and a reason: *New copies arrived*, *Damaged*, *Lost*, *Counting mistake*
     (the sign follows the reason: arrived and mistake-plus are positive, damaged and lost negative; a counting mistake may be either).
   - **Set the exact count** (after a stock take): type the real number; the dialog shows "was 12, now 9 (−3)" and saves it as a *Counting
     mistake* change.
   A note is optional. "After this change: N copies" is shown live. The count can never go below 0.
4. **History** stays (filter by book), with the new reasons and links to sales and orders.
5. Low stock and waiting lists stay, below.

New move reason **`LOST`** (negative only), shown as "Lost" / "হারিয়ে গেছে". The old reason text "নষ্ট বা হারিয়েছে" for DAMAGED becomes "নষ্ট হয়েছে".

- [ ] Every book is listed with its stock; filters work; −/+ and Set count change the number and add a history line.
- [ ] Lost refuses a positive number; going below 0 refuses.

### F8. Offline sale: whole-sale discount and editable total (A1, W2)

- Under the lines: **Subtotal** (sum of line totals, after any per-book price changes), then **Discount on the whole sale** with a
  choice of *%*, *Taka* or *New total*, then **Total to collect**.
  - *%*: 0.01–100 → discount = round(subtotal × % / 100, 2).
  - *Taka*: 0–subtotal.
  - *New total*: 0–subtotal → discount = subtotal − new total.
- The sale stores `subtotal`, `sale_discount` (taka) and, for *%*, `sale_discount_percent`; `total = subtotal − sale_discount`.
- The receipt PDF, the detail page and the CSV show: list total (when different), per-book discount (as today), **discount on the whole sale
  ("10%" or the amount)**, total.

- [ ] 3 books (300 + 250 + 200 = 750), 10% → total 675; New total 700 → discount 50; the receipt shows the discount line.

### F9. Cancel and Delete (A1, A2, W2, W3)

**Offline sales**
- "Void" becomes **Cancel sale** (any staff with bookstore order rights, as today): copies back to stock, the sale stays marked "Cancelled",
  out of income. The confirm text says exactly that.
- New **Delete sale** (Master Admin only, permission `SHOP_DELETE`), also on a cancelled sale:
  - Dialog: what will be removed (the sales list, CSV, cash summary, accounting, Activity line stays), and a tick
    **"Put the N copies back in stock"**, listing the books and how many (only the copies still out: not cancelled, not already returned,
    and only books still in the catalogue). **The tick starts on.** No tick when nothing is out.
  - Ticked: one stock move per book `+qty`, reason `SALE_DELETED`, note "<code> deleted". Not ticked: one move per counted book with
    delta 0, reason `SALE_DELETED`, note "<code> deleted, copies not returned".
  - The sale, its lines and its returns are removed. Stock history keeps its lines (the link to the sale becomes empty; the note keeps the code).
  - A snapshot of the sale (JSON) goes to `shop_deleted_records`, with who, when, and whether stock was returned. An audit line
    `SHOP_OFFLINE_SALE_DELETED` is written; the Activity page shows it with the code from the snapshot.

**Online orders** (Master Admin only)
- **Delete order** on the order page, in any status. The same dialog and tick (moves reason `ORDER_DELETED`).
- When money was paid online and no refund is recorded, the dialog shows a warning: "৳X was paid online and has not been refunded. The
  payment stays on SSLCommerz."
- The order, its lines, events and payments are removed; student notices about it lose their link (they are kept). Snapshot and audit
  `SHOP_ORDER_DELETED` as above.
- If SSLCommerz later calls back for a deleted order's transaction, the callback finds no order and answers as it does for an unknown
  transaction (logged, nothing created). A2 checks this path.

- [ ] Delete with the tick: stock goes up, history line, sale gone from list/CSV/cash summary/Finance; snapshot row exists.
- [ ] Delete without the tick: stock unchanged, zero line in history.
- [ ] System Admin sees no Delete button and gets 403 from the API.

### F10. Return / Refund (A1, A2, W2, W3)

One dialog, the same for offline sales and online orders:
1. **What came back:** each line with "sold N, returned M", a quantity box (0 to N − M). Sets count as their books.
2. **Each line: back on the shelf** (tick, on by default) or written off (unticked: history shows the copies coming back and then
   leaving as damaged, so the count does not change and a later cancel or delete never puts them back).
   Online orders take copies back only when **shipped or delivered**; in any other status only a refund can be recorded.
3. **Why:** *Customer returned it*, *Courier could not deliver*, *Payment did not go through*, *Damaged in transit*, *Other*. A note
   (required for *Other*).
4. **Refund:** amount (pre-filled with what was paid for the returned copies, after their share of the whole-sale discount; editable; 0
   allowed), method (*Cash, bKash, Nagad, Card, Bank, SSLCommerz panel, Other*), date (today by default).
5. Rules: at least one copy or a refund above 0. Refund ≤ what was paid (online: including cash received) − refunds already recorded.
   Not on a cancelled offline sale.
6. **Results:**
   - Offline sale: "Partly returned" / "Returned" pill; detail page lists each return; receipt reprint lists returns.
   - Online order: when every copy has come back and the order was SHIPPED or DELIVERED, status becomes **RETURNED**. The
     cash-on-delivery block counts it **unless** the reason is *Courier could not deliver*. A refund adds to the order's refunded amount
     and writes a `REFUND` event, so Finance's book refunds keep working.
   - Accounting: offline refunds appear as a new expense source **Offline book refunds** on the refund date; online refunds as today.
7. **Online only: "Payment did not go through" after it was marked paid.** On an order with a paid online payment, the Master Admin can
   **Mark payment as reversed** (note required): the payment becomes `REVERSED`, leaves income, and the order's paid/due change. An event
   `PAYMENT_REVERSED` is written.
8. The old order buttons **Return** and **Refund** are replaced in the UI by **Return / Refund**. The old API actions stay for compatibility.
9. A short **refund policy** text can be typed in Bookstore settings (English and Bangla); when present it shows on the student's order page
   under the order. The client writes it.

- [ ] Offline: return 1 of 3 copies back to shelf with ৳250 cash refund → stock +1, pill "Partly returned", Finance shows ৳250 expense.
- [ ] Online delivered order: return all with reason "Courier could not deliver" → RETURNED, no COD block counted.
- [ ] Mark payment reversed → Finance book sales drop by that amount.

### F11. Courier slip (A1, A3, W2, W3)

- **Offline sale form:** a "**Send by courier**" switch. On: recipient name, phone, district (the 64-district list from checkout), area,
  address line, courier (active couriers), amount to collect on delivery (0 = paid). Weight is worked out from the books' weights.
- **Bookstore settings → Slip sender:** shop name, phone, address (one text each; defaults "SYMAM LAW Bookstore", empty, the pickup address).
- **The slip is a browser print page**, not a PDF (the PDF tool cannot join Bangla letters, and courier addresses are often Bangla):
  `/staff/bookstore/print/slips?sale=<id>` and `?orders=<id>,<id>`. **One slip per A4 page**; many orders print as many pages.
- Layout (top to bottom): brand line and logo; **sale/order code** large, with a **Code 128 barcode** drawn as SVG, and the date;
  **FROM** box (sender); **TO** box (largest text on the page: name, phone, address, area, district); **COLLECT ON DELIVERY ৳X** in a heavy
  box, or "PAID — nothing to collect"; courier, weight, copies; contents table (title × qty, at most 12 rows then "+N more");
  footer "Handle with care: books". Black on white, no colour needed.
- Buttons: offline sale detail **Print courier slip** (only when "Send by courier" is on); online order detail **Courier slip** and the
  orders list **Print slips** open the new page. The old PDF routes stay but nothing links to them.

- [ ] Offline sale with courier on → slip shows both addresses in Bangla correctly; prints one A4 page.
- [ ] Three ticked online orders → three pages.

### F12. MCQ explanation design (W4)

In `mcq-question.tsx` (used by the exam review and the result page), the explanation becomes its own panel under the options:
- A header row: a lightbulb icon, "Explanation" / "ব্যাখ্যা", and a small pill for the student's outcome: *Correct* (green), *Wrong*
  (red) or *Not answered* (grey).
- A line "**Correct answer:** B. <option text>" (all correct letters for multi-answer questions).
- The explanation text in the paper's font and size (`--paper-font`), `whitespace-pre-line` so line breaks show, `leading-relaxed`.
- Panel: `bg-bg`, a 4 px start border in the accent colour, `rounded-card`, padding 16 px; works in dark mode and at 390 px.

- [ ] Review of a finished exam: each explained question shows the panel; line breaks kept; text size control changes it.

### F13. Book form (A3, W4)

1. **Writers:**
   - The search list shows **only after typing** (or after "Show all writers"), at most 8 matches, with "Show more"; a collapse button hides it.
   - The "New writer" box is **no longer a form inside the book form** (that is why its Save submitted the book). It becomes a
     `<div>` whose Save button is `type="button"` and calls the create function; Enter in its fields does the same, without submitting the book.
   - **One name is enough:** the box has one "Writer's name" field plus an optional "Name in the other language". The API takes either
     name; when one is empty it stores the other in both columns. The Writers page follows the same rule.
2. **Action bar above the form** (sticky under the page header): status pill, Save, Preview, Publish/Hide, Duplicate, Delete (same rules
   as the old side panel). The side panel is removed; the form takes the full width.
3. **Preview** opens a large dialog with the real student book page built from the form (gallery, info, buy card shown but not clickable,
   tabs with description and details; no reviews, no shelves). It uses the saved cover and pictures, and says "Save to see a new cover".
4. **Bangla digits:** every `NumberInput` in the site accepts ০–৯ and turns them into 0–9 as they are typed (it becomes a text box with
   `inputMode="decimal"`, keeping only digits, one dot and a leading minus).

- [ ] Typing a writer filters a short list; Save on a new writer adds it to the book without saving the book.
- [ ] A writer with only a Bangla name saves.
- [ ] Preview shows the book like the student page; Save/Publish work from the top bar.
- [ ] Year "২০২৪" becomes 2024; price "১৫০" becomes 150.

### F14. Sidebar numbers with explanations (A3, W5)

- API `GET /api/v1/staff/shop/attention` (CONTRACTS 3.9) returns the counts.
- Sidebar numbers: **Orders** = new to confirm + to pack + to ship + refunds to record; **Stock** = out of stock + running low;
  **Reviews** (bookstore) = reviews waiting for approval. Shipped and ready-for-pickup orders are not counted.
- **Hovering or focusing a number** opens a small popover with its explanation, one line per part ("2 new orders to confirm",
  "1 to pack", "1 refund to record"). The existing numbers (Exams, Submissions, Results, Retake requests, Payments, Admissions, Fee approvals)
  get the same popover with their existing sentence.
- **"Needs your attention" strip** at the top of every numbered page: the same parts as links (Orders: each part opens the orders list
  filtered to that step; Stock: Low / Out filters; others: the page itself, so the strip just explains). Hidden when the count is 0.
- Refreshes every 30 s, like the other counts. Only Master Admin and System Admin, only while the bookstore is on.

- [ ] Place an order as a student → within 30 s Orders shows 1; hover explains; strip on the Orders page links to the filtered list.

## 3. Out of scope / not changed

- Online payments still refund by hand on SSLCommerz; no gateway refund API.
- No new notification kinds (Activity shows deletes and returns through the audit prefixes).
- Exam and package prices and discounts are unchanged (only courses change in F3).
- The old courier slip PDF and invoice PDF stay as they are (invoice unchanged).

## 4. Risks and how the plan handles them

| Risk | Handling |
|---|---|
| Delete removes rows other tables point at | V124 re-creates those foreign keys with `ON DELETE CASCADE` (lines, events, payments, returns) or `SET NULL` (stock moves, notices); the snapshot table keeps the record. |
| Returning stock for a book deleted from the catalogue throws | Every "copies still out" query joins `shop_books ... deleted_at is null` (as the void already does). |
| Course draft record gains fields; 13 API test files construct it | A4 updates them in the same step; compile gate catches any miss. |
| `NumberInput` change affects 22 screens | One component; W4 writes tests; the browser check visits the course pricing, offline sale, book form and accounting forms. |
| Flyway clash with the student app's V124 | This round takes V124; student app renumbers before its release (status file + memory). The QA database is a copy of the sample DB with the app migration removed. |
| Existing courses with a discount and instalments: instalment students pay the undiscounted amounts after release | Release step lists those courses (read-only query) for Shahriar before the switch; existing enrolments keep their stored parts. |
