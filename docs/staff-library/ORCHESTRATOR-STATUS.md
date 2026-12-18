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
| W3 | browser check (PLAN.md section 8) | not started | | |
| Wrap-up | memory note, worktrees removed, report to Shahriar | not started | | |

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

## W3 browser check: blocked (19 Dec)
- The Playwright MCP browser cannot start: "Browser is already in use for C:\Users\HP\AppData\Local\ms-playwright-mcp\mcp-chrome-e384c8a". Navigate and snapshot both failed twice the same way.
- The profile is held by a Chrome tree started 18 Dec 3:36 AM: root chrome.exe pid 25936 (parent 22464), with about 14 children. It was not started in this session, so it was not stopped. It may be the old session's browser with a signed-in Master Admin.
- Needed from Shahriar: confirm that pid 25936's tree may be stopped, or name another browser to use. Until then, the screenshot part of section 8 is open.
- Meanwhile, the section 8 steps that do not need a browser are checked over the API (see the W3 notes below).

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

**Not checked (open):** the browser pass (blocked above); the System Admin's price change, discount create and switch-off; order cancel, cash-received and refund as System Admin; settings, courier and COD block saves; refund-due and pending-review tasks and their clearing; the 09:00 daily summary (not run by hand); the Activity tab's visibility in the bell; Bangla, dark mode and phone width.

## Close-out (19 Dec)
- Feature branches (sl-a to sl-f) removed; their branches deleted after merge. Junctions removed with rmdir (target node_modules intact).
- Dev API (8092) and web (3000) left running on the merged code, for Shahriar's review.
- Nothing pushed, no tests run, not released. Shop stays off in the release until Shahriar decides.

## Open questions for Shahriar
1. Stop the old Chrome tree (root pid 25936, held by the Playwright profile mcp-chrome-e384c8a), or name another browser for the screenshot pass.
2. PaymentRecordController (lines ~108-109) still says "for the Master Admin only", but System Admins now see bookstore sales there. Keep, or change the comment?
3. Activity: bulk price changes now show under Prices only (fix in 3c3dc430). Deleted rows still link to a deleted item page. Keep the link?
4. Sale code sits in the Reason cell of the stock history. Move it to the Note cell?