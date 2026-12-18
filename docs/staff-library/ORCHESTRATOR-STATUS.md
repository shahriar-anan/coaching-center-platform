# Orchestrator status: staff library plan

Update this file after every step. Newest note at the bottom of each section.

## State
- Branch `feat/client-ui-dec` in `F:\cc-wt\cui-main`, at `4c510de8` when planned (19 Dec 2026). Nothing pushed.
- The plan files in `docs/staff-library/` were written but **not committed**. W0 commits them together with the scaffold, so that every
  agent worktree (made from `feat/client-ui-dec`) contains its brief.
- Shahriar said go for the plan with all the defaults (19 Dec 2026). The build has not started.

## Steps

| Step | What | State | Commit | Notes |
|---|---|---|---|---|
| W0 | scaffold + commit plan docs | done 19 Dec | 66302709 | tsc: only pre-existing errors in `tests/**` (14 lines, all test files); eslint clean on W0 files |
| W1-A | permissions | done, reviewed, merged | agent 0cc90153, merge 1b289294 | Review: grants, 10 SHOP_DELETE checks, web gates OK. Left open: PaymentRecordController comment "Master Admin only" (outside brief, PLAN says leave) |
| W1-B | offline sales API + V123 | done, reviewed, merged | agent e7c9f585, fix 659acce8, merge 94c0f7ec | Review fix: sale total above NUMERIC(12,2) now refused with a validation message (was a 500). Report written by orchestrator (agent could not write .md): reports/B.md |
| W1 merge | A then B; compile, tsc, eslint; restart API so Flyway applies V123 | done | 94c0f7ec | `./mvnw -q -o compile` exit 0; tsc: 0 errors outside tests/ (11 in tests/, pre-existing); eslint clean on A's 11 web files. API restarted: Flyway "now at version v123" on coaching_center_sample. Old tree stopped by pid (24480, 5616, 8588, 14004) |
| W1 cleanup | worktrees sl-a, sl-b and their branches removed | done | | node_modules junctions removed with rmdir (target intact) |
| W2-C | notifications | done, merged (after one fix) | 16734c8e, report 33b338c8, fix 47e4552f, merge 7c3ae3d1 | Fix: the refund-due key carries the time, so a second refund due on one order alerts again. Open: the review-waiting call on a hidden review is redundant (correct, no alert) |
| W2-D | offline sales web | done, merged | 3ace42b7, report e9147fa6, merge 036007fc | Pages: list, new sale, detail (void, receipt), cash summary. No delete action. Open: cash summary with end before start shows the API message only; void-reason "required" reuses the catalogue key |
| W2-E | overview, stock, finance | done, reviewed, merged | 57279218, report 22c495da, merge d87e246c | Finance source added to ALL, BOOK_PARTS and the web lists; sold30 adds offline books and set books. Open: sale code sits in the Reason cell; the sales chart includes offline totals |
| W2-F | activity page + book facts | done, merged (after one fix) | 48db4241, report 1f5ab14e, fix 3c3dc430, merge 7c8e57f1 | Fix: a bulk book change (SHOP_BOOK_BULK_) was listed under Books and Prices; Books now excludes it. Open: deleted rows still link to a deleted item page |
| W2 merge | D, E, F, then C; compile, tsc, eslint | done | 7c3ae3d1 | API compile exit 0 with the whole set. tsc: 0 errors outside tests/ (11 pre-existing in tests/). eslint on 39 changed web files: 0 errors, 1 pre-existing warning (notifications-page.tsx unused locale). 14 notice call sites; ShopCouriers calls COURIER in create and update, as the brief asks |
| W2 restart | API on 8092 and web on 3000 run the merged code | done | | API: old tree (cmd 26180, java 23684, app 1896) stopped by pid; new start validated 123 migrations and started. Web: old tree (next 25696, server 18876) stopped by pid; web/.next/dev deleted; started with NEXT_PUBLIC_SHOP=1; /staff/bookstore/offline-sales returns 200 |
| W3 | browser check (PLAN.md section 8) | done 19 Dec (round 4), with fixes | aac7066f (fixes); screenshots and this status in the next commit | Screenshots: `docs/staff-library/screenshots/01-…23-*.png`. Browser: own headless Chrome, stopped by pid after the pass |
| W3 API checks | section 8 steps over the API | done 19 Dec | b7386dc8 | see "W3 API checks" below |
| Wrap-up | memory note, worktrees removed, report to Shahriar | memory updated; report to Shahriar | | worktrees removed in the close-out |

## Environment notes
- **Dev API:** port 8092, DB `coaching_center_sample`. Env: `SHOP_ENABLED=true`, `COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`,
  `SEED_DEV=false`.
- **Dev web:** port 3000 with `NEXT_PUBLIC_SHOP=1`. See memory `dev-server-start.md`.
- **Left running by the planning session:** the API launcher pid 24480 (plus its java child on 8092) and web node pid 25696. Shahriar
  allows the next session to stop exactly these pids to restart them. Check they still exist first
  (`Get-NetTCPConnection -LocalPort 8092,3000`).
- **Master Admin browser session:** the old session logged in with a script that reads `api/.env` without printing it. Never print
  passwords.
- **Scratchpad leftovers** from the old session (in its own temp folder, not this one): Shahriar may delete them. Also remind him to
  delete `F:\scratchpad-tsc-f1.txt`.
- **Tests:** none until Shahriar says. Wave 4 tests of the earlier client round are still pending too.

## Process check (19 Dec, before W1 merge)
- API tree: cmd launcher pid 24480 → java pid 8588 (listens 8092). Its cwd is `F:\cc-wt\cui-main\api`.
- Web tree: next dev pid 25696 → server pid 18876 (listens 3000) and its node children.
- Plan: after the W1 merge, stop the API tree by pid (24480, 8588, and its conhost) and restart it from `F:\cc-wt\cui-main\api`
  against `coaching_center_sample`. Web tree (25696, 18876 and children) stays until W2 is merged, then restarts with the browser check.
- Worktree note: the `mklink /J` from Git Bash failed ("Invalid switch"). Junctions were made in PowerShell with `New-Item -ItemType Junction`.

## Open questions for Shahriar
- (none yet)

## W3 browser check (19 Dec, round 4)
- The Playwright MCP browser still cannot start: its profile `mcp-chrome-e384c8a` is held by Chrome root pid 25936 (started 18 Dec 3:36 AM). That tree was NOT stopped; it is not this session's.
- Instead I started my own headless Chrome (remote debugging port 9333, a profile in the session scratchpad) and drove it with a script. Its tree was stopped by pid 18304 after the pass; port 9333 is free.
- Master Admin, checked: overview; offline list (light, dark, Bangla); new sale; detail, active and void (after fix 1); cash summary; Library Activity (English and Bangla); stock history; finance "Offline book sales" checkbox; notifications with the Activity tab (after fix 2); book editor "Last changed by … Sold: 13 online, 1 offline".
- Phone width 375 px: offline list, new sale, detail, book editor: 0 px sideways overflow (after fix 3).
- System Admin, checked: no Delete buttons on book editor, set editor, books, writers, tags, categories (they show "Only a Master Admin can delete"), discounts, reviews, storefront, settings, customers. Offline list and new sale work. Library Activity is refused. Notifications have no Activity tab. Nav has "Offline Sales" and no "Library Activity".
- Fixes made in this round (commit aac7066f):
  1. Offline sale detail: an active sale showed the void banner and hid "Void Sale". The API omits null fields, so `!== null` was wrong. Now `Boolean(sale.voidedAt)` and a truthy check.
  2. Notifications: the Activity tab was clipped off the right. The tabs now wrap (`wrap` prop).
  3. Book editor on phones: sections, writers list and rows shrink to the screen (min-w-0, grid-cols-1).
  4. Library activity: a deleted item shows its label without a link.
  5. Offline form: stock checks use `typeof … === "number"`, since the API omits null.
  6. PaymentRecordController comment: System Admins also see bookstore sales (comment only).
- Round-4 checks: tsc 0 errors outside tests/ (11 pre-existing in tests/); eslint 0 errors on the changed files; API compile exit 0. The API on 8092 still runs the jar from before the comment-only change; no behaviour change.
- Screenshots: `docs/staff-library/screenshots/` (01–23). 23 (desktop book editor) was taken before the min-w-0 change; the desktop layout is unaffected.

## W3 API checks (19 Dec, sample DB, dev API on 8092)
Run through the API with a System Admin (staff1) and the Master Admin. Data written: sale OFS-000001 and its void, on the sample DB only.
- Permissions: System Admin DELETE writer → 403; Master Admin → 404 for an unknown id (passes the permission check). Activity page: Master 200, System 403.
- Offline sale (book line qty 2 at a changed price, set line qty 1, BKASH): 200. Stock drop exact: book -2, each counted set book -1 (three books checked). Uncounted books have no count and are not touched.
- Short stock (qty 999): 409 shopErrors.offlineStockShort.
- Stock history shows OFS-000001 with reason OFFLINE_SALE (3 rows).
- Finance today: OFFLINE_BOOK_SALES total 2150, count 1.
- Receipt PDF 200 (application/pdf), CSV 200 (text/csv), cash summary 200 (1 row).
- Overview: offlineSales.today orders 1, amount 2150; online today 0.
- Void by System Admin: 200; stock back to the value before the sale. Second void: 409 offlineAlreadyVoid.
- Master Admin: ACTIVITY_OFFLINE_SALE_VOIDED present (payload keys amount, reason, saleCode, personName). System Admin: not present.
- Activity OFFLINE rows for the Master Admin: created and voided, both by the System Admin.
- Book facts: 200, "Last changed by Master Admin" shown; sold online 13, offline 0 for the first published book.
- System Admin hide, then publish, on the same book: both 200; the book is back to PUBLISHED.

Later in round 4, on the same sample DB, as System Admin unless stated: discount create 201 and switch-off 200; settings GET and PUT 200; courier create and update 200, delete 403 (Master cleanup 200); COD block create 200, unblock 403 (Master cleanup 200). Master alerts ACTIVITY_SHOP_SETTINGS (4) and ACTIVITY_DISCOUNT (2) arrived. Price change +1 and revert 200 → two ACTIVITY_BOOK_PRICE alerts to Master. A student review PUT 200 → BOOK_REVIEW_WAITING task for Master; System Admin approve 200 → task cleared. Paid DELIVERED order BK-000030 returned 200 → BOOK_REFUND_DUE task for Master; refund recorded 200 → ACTIVITY_BOOK_REFUND to Master and the task cleared; System Admin got no ACTIVITY_BOOK_REFUND.

**Not checked (open):** order cancel and cash-received as System Admin (not run in these passes); the 09:00 daily summary (`StaffDailySummaryJob`, Dhaka, next run 19 Dec 09:00; it sends ACTIVITY_DAILY_SUMMARY only when a figure is non-zero, and it has not been run by hand). No real payment was run.

## Close-out (19 Dec)
- Feature branches (sl-a to sl-f) removed; their branches deleted after merge. Junctions removed with rmdir (target node_modules intact).
- Dev API (8092) and web (3000) left running on the merged code, for Shahriar's review.
- Nothing pushed, no tests run, not released. Shop stays off in the release until Shahriar decides.

## Open questions for Shahriar
1. The old Playwright-profile Chrome tree (root pid 25936, started 18 Dec) is still running. It is not blocking now, since the pass used my own Chrome. Stop it, or leave it?
2. Settled in aac7066f: the PaymentRecordController comment now says System Admins see bookstore sales too.
3. Settled: bulk price changes show under Prices only (3c3dc430). Deleted activity rows show their label with no link (aac7066f).
4. Sale code stays in the Reason cell of the stock history. The Note cell repeats it. Say if you want it moved.
5. Not fixed (nits): the offline list says "1 sales" (English plural). The cash summary with end before start shows only the API message. Neither blocks release.
6. Nothing pushed, no tests run, not released. The shop stays off in the release until you decide.
7. After 09:00 Dhaka on 19 Dec: check that the Master Admin's daily summary arrives (ACTIVITY_DAILY_SUMMARY for 18 Dec, only if a figure is non-zero).
## Browser re-run (19 Dec, early morning, after round 4)
Driver: my own headless Chrome on port 9333 (DevTools protocol), not the Playwright MCP tool, which still cannot start (profile held by pid 25936, not stopped). Its tree was stopped by pid 11536 after the re-run. Results: `scratchpad/qa-master-results.json` and `qa-system-results.json` (session scratchpad).

Master Admin (22 checks): 22 pass after inspection.
- M02b "voided" text match was wrong: the list shows a "Void" badge (screenshot 02).
- M13 book editor at 375 px flagged 9 elements, all in the rich-text toolbar's own `overflow-x: auto` scroller. Page sideways scroll is 0. Pass.
- Everything else passed first time: overview, offline list, new sale form, void detail, cash summary, activity, stock history, finance, notifications tabs, book facts, dark mode, Bangla list and activity, phone pages 18–20, 24, 25.

System Admin (21 checks): 21 pass.
- No delete action on book, set, books list, writers, tags, categories, discounts, reviews, storefront, settings, customers. Book and set editors still show row-remove buttons with aria-label "Delete" (1 and 3). They remove a row, so they are edit controls per the brief. See open question 3.
- Offline sale created through the UI (OFS-000004) and voided through the UI with a reason. Master got ACTIVITY_OFFLINE_SALE_VOIDED for it.
- Library Activity: "Page Not Found" for System Admin.
- Notification tabs: no Activity tab. Nav: Offline Sales yes, Library Activity no.
- Phone 375 px, offline list and book editor: page sideways scroll 0.

Order actions as System Admin (done in the UI, sample DB):
- BK-000036 (COD): Confirm, Mark packed, Mark shipped (courier "Sample Courier" required), Mark delivered, Cash received. Result over the API: DELIVERED, paid 1670, due 0.
- BK-000026 (COD): Cancel order with reason "Browser check: cancel test". Result over the API: CANCELLED, due 0. No Master alert for a cancel: the code defines no cancel kind, only BOOK_ORDER_NEW for new orders.

Master notifications, real mouse clicks (the tab reacts to pointer events; a scripted `.click()` does not select it):
- Activity: the void OFS-000004, the refund on BK-000030 and the two price changes are listed.
- Needs Action: "Nothing needs action" (the refund-due and review tasks were cleared).
- Bookstore: new-order notices. Refund and review alerts are tasks, not here.

Still open after the re-run:
1. The 09:00 Dhaka daily summary has not run yet (the re-run was at about 2 AM Dhaka on 19 Dec). Check that ACTIVITY_DAILY_SUMMARY for 18 Dec reached the Master Admin.
2. The Playwright MCP browser is still blocked by pid 25936. Stop it or keep it: your call.
3. The row-remove buttons on the book and set editors have aria-label "Delete" for a System Admin. The brief says deletes are Master-only. Keep the label, or rename it to "Remove from set" / "Remove writer"?
4. Nits not fixed: "1 sales" (English plural) on the offline list; cash summary with end before start shows only the API message.

Playwright MCP tool, after the lock cleared (pid 25936 had exited): signed in as the System Admin, Offline Sales in the nav, Library Activity absent, /staff/bookstore/activity shows "Page Not Found". Screenshot: `docs/staff-library/screenshots/29-playwright-system-offline-list.png`.
