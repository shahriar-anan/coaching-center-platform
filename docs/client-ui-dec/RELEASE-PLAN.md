# Release plan: client UI round, library redesign and staff library

Written 19 Dec 2026, 03:40 Dhaka; revised 19 Dec after Shahriar's decisions (shop on at release, phone check done, no 10 BDT check, push done).
**Nothing on the server runs without Shahriar's go.** No release step has been run.
Modelled on [the 14 Dec plan](../ui-overhaul/RELEASE-PLAN.md) (dark release, then switch on) and the 15 Nov and 22 Nov lessons.

## 1. What ships

Candidate: **`0f965819`** (branch `feat/client-ui-dec`, worktree `F:\cc-wt\cui-main`): the work plus the test fixes of 19 Dec.
**Pushed 19 Dec:** `origin/feat/client-ui-dec` and `origin/demo/client-review` both point at `0f965819` (a clean fast-forward of `1d902b0f` = live code `3e67bddf` + its release record).
97 commits, 498 files. The local `demo/client-review` in `F:\coaching-center-platform` is still at `1d902b0f` (left alone: the dev servers run there); build from the worktree, or fast-forward it in Gate 1.

| Change | API | Website | Database |
|---|---|---|---|
| Shell: no phone tab bar, student menu sections, taller header, footer follows the theme, admin sidebar headings, Montserrat wordmark | no | yes | none |
| Homepage sections, "How to Start", hero with several swipeable YouTube videos (up to 8) or the Next Exam card | yes | yes | none (`site_settings` JSON) |
| "What are you preparing for?" from data, with a Master Admin editor | yes (4 routes) | yes | none (`site_settings`) |
| Blog: writer name, view count, optional categories | yes | yes | **V120**, **V122** |
| Exams, student side: no marks or Mark on the MCQ paper, solid review colours, Question Paper tab, `/my-question-pdf`, 80% full screen | yes (1 route) | yes | none |
| Retake request: amber panel, status card, notice `RETAKE_REQUESTED`, chip on My Orders | yes | yes | **V121** |
| Title Case on English titles (478 strings), plural fixes, PDF-based palette, dashboard doors | no | yes | none |
| Library home, menu, book card, shelf panels, real filters (several values), category strip | yes (filters take lists) | yes | none |
| **Staff library:** System Admins do everything in the bookstore except deletes (`SHOP_DELETE`, Master only) | yes | yes | none |
| **Offline book sales:** sale form, receipt PDF, CSV, cash summary, void; one stock; counted in overview, stock history and Finance | yes (10 routes) | yes (4 pages) | **V123** |
| **Library Activity** page and book facts (Master Admin) | yes (3 routes) | yes | none |
| **Master Admin alerts:** 10 new notification kinds, a daily summary at 09:00 Dhaka | yes | yes (Activity tab) | none |
| Uploads with a progress bar | no | yes | none |

- **Four migrations, all additive.** V120 and V122 add columns and a table to the blog. V121 drops and re-adds one CHECK on `student_notices`
  (3,321 rows on production today, so it is instant). V123 adds three tables, one column on `shop_stock_moves` and re-creates its reason CHECK
  (0 rows on production: the bookstore is empty).
- **No new environment variable, no property change.** `SHOP_ENABLED` and its build twin `SHOP` already exist.
- **One new timed job:** `StaffDailySummaryJob`, 09:00 Dhaka. **It is not tied to the bookstore switch** and counts exam and course income too, so the Master Admin
  will start receiving a daily summary the first morning after release even with the bookstore off (decision D6).
- **The bookstore ships switched on (decision D1):** `SHOP_ENABLED=true` on the API and the `SHOP=1` web package. Students see the Library with **0 books** until the client
  adds them; the client has said he will start entering books right after the release. Offline sales, the Activity page and the bookstore alerts are live for staff at once.
- **Order: API first, then website.** The new website calls routes the old API lacks (prep tracks, offline sales, blog view, my-question-pdf);
  the new API with the old website is safe.

## 2. Live state (read only, 19 Dec 03:33 Dhaka)

Box `exam-kvm` = 72.62.69.214. `coaching-api`, `coaching-web`, `nginx`, `postgresql@16-main` active. Flyway **119**, 0 failed.
`SHOP_ENABLED=false`, `COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`, `OFFLINE_JOIN_CODE=false`, profile `prod`. 398 users, **0 books**.
76 GB disk free, 5.0 GB RAM available. 0 API errors in 24 h. Last backups: nightly 02:30 Dhaka (18 Dec 20:30 UTC) and the 14 Dec pre-V119 dump.

**Published live exams ahead** (Dhaka): 19 Dec 12:01–23:59 (Exam-11), 21 Dec 14:00–23:00, 23 Dec 12:01–23:59, 24 Dec 14:00–23:59, 26 Dec 12:01–23:59,
27 Dec 14:00–23:59, 30 Dec (two). **20 Dec and 22 Dec have none.** The quietest hour is 03:00–05:00.

## 3. Test status

Run on 19 Dec 2026 from `F:\cc-wt\cui-main` (branch `feat/client-ui-dec`), after the test files were brought in line with the current behaviour.

| Suite | Result |
|---|---|
| **API, full** (`shop-mvn.ps1 -Agent INT -Full -ResetDb`, database `cc_test_shop_int`, Flyway to V123) | **282 classes, 1,825 tests, 0 failures, 0 errors, 0 skipped** |
| **Web, full** (`vitest run`) | **385 files, 2,554 tests, all passing** after the fixes (first run: 193 failing in 86 files) |
| `tsc --noEmit`, eslint on the changed tests | clean (0 errors, 0 warnings) |
| OpenAPI contract (`check:openapi`, file from the API run) | exit 0; reports 4 `Counts` properties "missing", a false alarm that is older than this release (four Java records are named `Counts`, and springdoc keeps one) |
| Not run | A real payment, the 10 BDT checks (decision D7), a phone check of the PDF pinch (D3), the browser passes on the real box |

**What was wrong, and it was the tests, not the site.** Every failure was a test that still described an older rule or screen:

- **System Admin rights (the client's request).** A System Admin may now publish and hide, change prices and discounts, cancel orders, show sections, save settings and add couriers. Only deletes, the Activity page and Finance stay with the Master Admin. Five API tests and three web tests still expected "403" or "read-only", and one of them left a running 10% discount in the shared test database, which then broke 8 more tests (prices 270 against 300, "price changed" on checkout). They now assert the new rules, and the discount is created switched off.
- **Lists and routes.** The notification kind list (ten new kinds) and the OpenAPI route list (18 new routes) in two API tests; the finance switch-off test now allows the bookstore source `OFFLINE_BOOK_SALES`.
- **Removed screens.** The phone bottom tab bar, the paper's Mark button and flags, marks printed beside questions, the stacked exam tabs.
- **Wording.** Title Case on about 480 English labels ("My Orders", "Coming Soon", "Notice Board", "Open Menu", "More" for "Extra", "Blog & Case Study"), "1 category" for "1 categories", the Library book card (whole-number prices, a "row" buy button, checkbox filters, banner pictures with alt text).
- **Test tools.** Uploads now go through XMLHttpRequest, so the shared `mockApi` helper answers them too; jsdom needed a `ResizeObserver` stub for the book shelves.

**What is still thin (does not block the release).** No automated test yet for offline sales, the Library Activity page and book facts, the shop notification kinds and the 09:00 daily summary, or the System Admin refusals for deletes. They were checked by hand in the browser (see `docs/staff-library/ORCHESTRATOR-STATUS.md`). Worth adding after the release, not before.

**How to repeat the runs.** API: `powershell -File F:\coaching-center-platform\docs\bookstore\orchestration\tools\shop-mvn.ps1 -Agent INT -Full -ResetDb` from the worktree (it waits for 3 GB of free RAM, creates the `cc_test_shop_int` database, never touches `coaching_center_gate` or production, about 20 minutes). Web: `cd web; npx vitest run` (about 8 minutes). Docker is not installed on this PC, so Testcontainers is not used.

## 4. Decisions

| # | Decision | Status |
|---|---|---|
| D1 | Bookstore at launch | **Decided: on.** One step, shop-on package. The client enters the books after the release. |
| D2 | Window | **Open.** Recommended **22 Dec, 04:00 Dhaka** (no exam that day, after the 02:30 backup). Fallback **25 Dec 04:00**. Not during a live exam (19, 21, 23, 24, 26, 27, 30 Dec). |
| D3 | Phone PDF pinch on a real device | **Done** by Shahriar. |
| D4 | `/my-question-pdf` serves the original when there is no viewing copy | Leave as built (default). |
| D5 | Agent commit trailers | Kept (they are pushed now). |
| D6 | Daily summary 09:00 Dhaka to the Master Admin | Accept (default). With the shop on it also shows book and offline sales. |
| D7 | 10 BDT money checks | **Decided: not needed** (the gateway path is tested in the exam and course segments). Offline sales need no gateway. |
| D8 | Push and fast-forward `demo/client-review` | **Done** 19 Dec (`0f965819`). |
| D9 | Bangla copy read by a native speaker | Accept; the client reads the offline sale and Activity pages in the first week (default). |

## 5. Gate 1: prepare (no production effect; the day before)

1. ~~Tests green, commit, push~~ done (section 3, `0f965819`).
2. API jar from the worktree: `cd F:\cc-wt\cui-main\api; .\mvnw.cmd -q clean package -DskipTests` (`clean` matters: a stale migration once got into a jar).
   Copy to `F:\cc-releases\api-0f965819.jar`, note the SHA-256, list the jar's migrations: they must end at **V123** and include V120–V123.
3. Web package, shop on (Git Bash, from the worktree):
   `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 SHOP=1 bash web/scripts/release-build.sh F:/cc-releases/web-0f965819-shop-on.tgz`.
   **All the flags are required** (a build without `OFFLINE_ADMISSION=1` hid offline admission for 15 hours on 22 Nov). Also build the `SHOP=0` package as the bookstore-off fallback
   (`web-0f965819-shop-off.tgz`). Keep both build logs; the script refuses a bundle whose API base is not empty.
4. `deploy-web.ps1 -Package F:\cc-releases\web-0f965819-shop-on.tgz -DryRun`.
5. **Rehearsal on that night's production dump with exactly this jar** (recommended; it is what made 14 Dec uneventful), in a database owned by a non-superuser role like production:
   - migrate 119 → 123: no error, a few seconds;
   - every existing table: row counts and money sums identical before and after ([release-baseline.sql](../ui-overhaul/release-baseline.sql)); only new empty tables and columns;
   - start the jar with `SHOP_ENABLED=true`: public `/api/v1/shop/home` answers 200 (empty), `/api/v1/staff/shop/offline-sales` answers 401 without sign-in;
   - **rollback rehearsal:** write one of each new row (a `RETAKE_REQUESTED` notice, an `ACTIVITY_*` and a `BOOK_REFUND_DUE` staff notification, an offline sale with its stock move),
     start the **live jar** (`api-3e67bddf`) on that database and read notices, staff notifications, bookstore stock and Finance: all 200;
   - run the daily summary once for yesterday and read what the Master Admin would get;
   - short browser sweep on the copy (student, Master Admin, System Admin; English, Bangla, phone). Then drop the rehearsal database.
6. Bookstore settings ready to type in on the day: delivery charges inside and outside Rajshahi, cash on delivery on or off, pickup address (from the client).
   Brief the client: the new look, Title Case, how to add a book, how to enter an offline sale.

## 6. Gate 2: release, one step with the shop on (box `exam-kvm`; remote scripts from a file: `cmd /c "ssh exam-kvm bash -s < script.sh"`, Windows OpenSSH only)

1. **Pre-checks (T-15 min).** No sitting in progress, no payment in the last 15 minutes (wait if one is mid-way). Live preflight `docs/exam-site/deploy/live-payment-preflight.sh` with `MODE=live`: 0 failed.
2. **Baselines:** per-table row counts and money sums ([release-baseline.sql](../ui-overhaul/release-baseline.sql)), Flyway version, users by role, notices and staff notification counts, mail by status, Finance summary for the year.
3. **Backups (stamp):** `pg_dump -Fc coaching` to `/var/backups/coaching/coaching-pre-v123-<stamp>.dump`, check with `pg_restore --list`; copy the jar to `api.jar.before-v123-<stamp>`
   and `/etc/coaching-api.env` with the same stamp. Pull the dump to `F:\cc-releases\backup-pre-v123-<stamp>\` and check the SHA-256.
4. **API:** upload `api.jar.new`, check SHA-256, ownership and mode. In `/etc/coaching-api.env` set `SHOP_ENABLED=true` (only that line changes). Stop, swap, start.
   Expect "Successfully applied 4 migrations … now at version v123", `Started ApiApplication`, no `ERROR`. Pause under a minute.
5. **Website:** `deploy-web.ps1 -Package F:\cc-releases\web-0f965819-shop-on.tgz` (checks, swaps, health-checks, rolls itself back if unhealthy).
6. **Checks (agent, no sign-in):**
   - Both hosts 200, new build id; `/`, `/courses`, `/packages`, `/exams`, `/admission`, `/blog`, `/materials`, `/notices`, `/login` render; `/books` shows the Library (empty);
     public shop routes 200; `/api/v1/staff/shop/offline-sales` 401.
   - `/api/v1/public/homepage/prep-tracks` and `/api/v1/public/homepage-video` answer 200.
   - Flyway 123, 0 failed; every baseline of step 2 identical except the new tables and Flyway.
   - Exam, finance and notice routes 401 without sign-in; preflight 0 failed; 0 API errors, 0 5xx; cron and certificates untouched.
7. **Checks (Shahriar, signed in, same morning, phone and desktop, English and Bangla):**
   - Student: homepage, dashboard, a bought exam and its PDF, an MCQ paper (no Mark button, no marks), a written result (Question Paper tab), a retake request, notices, bell, the empty Library.
   - Master Admin: Finance totals equal the baseline (plus an "Offline book sales" line at 0); Payment records; Notifications and the Activity tab; homepage videos; prep tracks; a blog draft.
   - Bookstore settings (Gate 1 item 6), then **one test book**: add, publish, find it by a misspelt title (`pg_trgm`), then hide it or hand it to the client.
   - System Admin: records an offline sale (cash) for the test book, prints the receipt; stock goes down; the Master Admin sees it on the overview, in Finance and on Activity;
     the System Admin voids it with a reason and the Master Admin gets the alert; no delete button for the System Admin anywhere; an offline admission still works.
   - Hand over to the client to enter the real books.
8. **Next morning:** the 09:00 daily summary ran (log line) and reads sensibly; the bookstore recheck and expiry jobs and the 03:40 notice clean-up ran; no errors.
   **First real online book order:** watch it end to end (paid, stock down, student notice, "Needs action" for both admins, cleared for the other once one confirms).

## 7. Rollback

Decide within 30 minutes if: the API does not start, a migration fails, sign-in fails, an exam cannot be sat, a payment cannot complete, or the Finance totals differ from the baseline.

| Situation | Action |
|---|---|
| Website unhealthy at deploy | `deploy-web.ps1` rolls itself back |
| Problem only in the bookstore | `SHOP_ENABLED=false`, restart, deploy `web-0f965819-shop-off.tgz`. Data stays. First settle any book order still waiting for SSLCommerz (its callback answers 404 while off) |
| Problem in the existing site, before any book sale | Stop `coaching-api`, restore `api.jar.before-v123-<stamp>` and the env file, start; website `deploy-web.ps1` with `web-3e67bddf-shop-off.tgz`. **Both together.** The database stays at 123 (the rehearsal proves the live jar reads the new rows) |
| After real book sales or offline sales | Do not roll the code back (the old release cannot see offline sales or the new stock moves); switch the bookstore off if needed and fix forward |
| Data damaged | Last resort, Shahriar's decision: restore the pre-release dump; everything entered since is lost |

## 8. Watch-list

- **Size** (498 files, 478 changed English strings): staff meet new screens and wording with real work. Watch the API log for the first day.
- **Bookstore money paths** have not run end to end on production; the first real online book order is the first one (D7: no 10 BDT check). Watch it.
- **Offline sales** have been checked on the sample database and in the browser, not on live data until Gate 2 item 7.
- **Empty Library for students** until the client enters books; the home page Library link goes to an empty shelf meanwhile.
- **The daily summary** is new on production (D6).
- **The Master Admin's Activity tab** shows only to the Master Admin; a System Admin must not see it (checked in the browser).
- **Title Case** is only on the website; API messages and e-mails are unchanged.
