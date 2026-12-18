# Release plan: client UI round, library redesign and staff library

Written 19 Dec 2026, 03:40 Dhaka. **Nothing here runs without Shahriar's go.** This is a plan only; no release step has been run.
Modelled on [the 14 Dec plan](../ui-overhaul/RELEASE-PLAN.md) (dark release, then switch on) and the 15 Nov and 22 Nov lessons.

## 1. What ships

Candidate: branch `feat/client-ui-dec` (worktree `F:\cc-wt\cui-main`), HEAD `50d2749b` plus the test fixes of 19 Dec.
It is **96 commits, a clean fast-forward** of the live branch `demo/client-review` (`1d902b0f` = live code `3e67bddf` + its release record).
399 files: 59 API, 216 web, 124 docs. Not pushed.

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
- **Everything about the library and the offline sales is invisible while `SHOP_ENABLED=false`** (the API answers 404 for the routes and the website leaves the pages out).
  So shipping with the shop off ships the rest of the list only.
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

## 4. Decisions for Shahriar before the go

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Bookstore at launch.** Switching it on shows the library, the offline sales and the Activity page to staff and students at once, with 0 books. | Ship with the shop **off** (step A). Step B (on) only when the client sits down to enter the first books that same hour, as on 14 Dec. |
| D2 | **Window.** | **22 Dec, 04:00 Dhaka**: no exam that day, after the 02:30 backup, leaves 2 days to finish the rehearsal and the real-phone check. Fallback **25 Dec 04:00**. Not 20 Dec: too little time for the rehearsal. |
| D3 | **Real-device check of the phone PDF pinch (D-6).** Verified only with touch emulation. | Shahriar tries it on one iPhone and one Android on the staging copy before the go; if it fails, ship without it (it is one file, `pdf-viewer-impl.tsx`). |
| D4 | **N-05 `/my-question-pdf`:** strict (viewing copy only) or serve the original when no viewing copy exists. | Leave as built (serves the original if there is no viewing copy) and write it in the release note. |
| D5 | **Agent commit trailers** (15 Haiku, 32 Opus). | Keep. A rewrite changes every hash after it and the fast-forward; no benefit to the client. |
| D6 | **Daily summary at 09:00 Dhaka** reaches the Master Admin on production even with the shop off. | Accept: it shows yesterday's exam and course income and refunds, and sends nothing on a day with none. Or switch it off with `app.exam-jobs.scheduled=false` (not recommended: that also stops the other timed jobs). |
| D7 | **Money checks after release:** a 10 BDT online book order (step B), and a refund test. Who pays, refund or keep. | Shahriar, as before. An offline sale needs no gateway. |
| D8 | **Push** `feat/client-ui-dec` and fast-forward `demo/client-review`. | Yes, in Gate 1. |
| D9 | **Bangla copy** of the new pages has not been read by a native speaker. | Accept for the release; Shahriar or the client reads the offline sale and activity pages in the first week. |

## 5. Gate 1: prepare (no production effect; the evening before)

1. Tests green (section 3). Commit the test fixes. Push `feat/client-ui-dec`, fast-forward `demo/client-review` (D8). Main checkout clean at the release commit.
2. `cd api; .\mvnw.cmd -q clean package -DskipTests` (`clean` matters: a stale migration once got into a jar). Copy to `F:\cc-releases\api-<sha>.jar`,
   note the SHA-256, list the jar's migrations: they must end at **V123** and include V120–V123.
3. Two web packages from the same commit (Git Bash):
   `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 SHOP=0 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>-shop-off.tgz`
   and the same with `SHOP=1` to `web-<sha>-shop-on.tgz`. **All three flags are required**: a build without `OFFLINE_ADMISSION=1` hid offline admission for 15 hours on 22 Nov.
   The script's own check also refuses a bundle whose API base is not empty (29 Oct logout bug). Keep both build logs.
4. `powershell -NoProfile -File web\scripts\deploy-web.ps1 -Package <shop-off.tgz> -DryRun`.
5. **Rehearsal on that night's production dump with exactly this jar**, into a database owned by a non-superuser role like production:
   - migrate 119 → 123: no error, a few seconds;
   - every existing table: row count and money sums before and after are identical ([release-baseline.sql](../ui-overhaul/release-baseline.sql)); only new empty tables and columns;
   - start the jar with `SHOP_ENABLED=false`: `/api/v1/staff/shop/offline-sales` answers 404; start with `true`: it answers 401 without sign-in;
   - **rollback rehearsal:** write the new kinds of rows (a `RETAKE_REQUESTED` student notice, an `ACTIVITY_*` and a `BOOK_REFUND_DUE` staff notification, an offline sale with its stock move),
     then start the **live jar** (`api-3e67bddf`) on the migrated database and read the notices, the staff notifications, the bookstore stock page and Finance: all 200, no error (live code maps an unknown staff kind to "other"; this proves it);
   - run the daily summary once for yesterday's date (D6) and look at what the Master Admin would get;
   - browser sweep on the copy: student, Master Admin, System Admin, instructor; English, Bangla, dark, phone; about 120 pages.
   Then drop the rehearsal database.
6. Real-device PDF check (D3). Brief the client: the new look, the Title Case, how to enter an offline sale.

## 6. Gate 2: release (box `exam-kvm`; remote scripts from a file: `cmd /c "ssh exam-kvm bash -s < script.sh"`, Windows OpenSSH only)

### Step A: everything except the bookstore (`SHOP_ENABLED=false`, shop-off package)

A1. **Pre-checks (T-15 min).** Sittings in progress and payments in the last 15 minutes (information; wait if a payment is mid-way). Live preflight `docs/exam-site/deploy/live-payment-preflight.sh` with `MODE=live`: 0 failed.
A2. **Baselines:** per-table row counts and money sums ([release-baseline.sql](../ui-overhaul/release-baseline.sql)), Flyway version, users by role, notices and staff notifications counts, mail by status, Finance summary for the year.
A3. **Backups (stamp):** `pg_dump -Fc coaching` to `/var/backups/coaching/coaching-pre-v123-<stamp>.dump`, check with `pg_restore --list`; copy the current jar to `api.jar.before-v123-<stamp>` and `/etc/coaching-api.env` with the same stamp.
    Pull the dump to `F:\cc-releases\backup-pre-v123-<stamp>\` and check SHA-256.
A4. **API:** upload the jar as `api.jar.new`, check SHA-256, ownership and mode as before. Stop, swap, start. Expect "Successfully applied 4 migrations … now at version v123", `Started ApiApplication`, no `ERROR`. API pause under a minute.
A5. **Website:** `deploy-web.ps1 -Package <shop-off.tgz>` (checks, swaps, health-checks, rolls itself back if unhealthy).
A6. **Checks (agent, no sign-in):**
    - Both hosts 200, new build id; `/`, `/courses`, `/packages`, `/exams`, `/admission` (and the home menu links to it), `/blog`, `/materials`, `/notices`, `/login` render; `/books` shows the not-found page; `/api/v1/shop/...` and `/api/v1/staff/shop/offline-sales` answer 404.
    - `/api/v1/public/homepage/prep-tracks` and `/api/v1/public/homepage-video` answer 200 with data or an empty list.
    - Flyway 123, 0 failed; every baseline of A2 identical except the new tables and Flyway.
    - Exam, finance and notice routes 401 without sign-in; preflight 0 failed; 0 API errors, 0 5xx; cron and certificates untouched.
A7. **Checks (Shahriar, signed in, same morning, phone and desktop, English and Bangla):**
    - Student: homepage (videos or Next Exam card), dashboard, a bought exam and its PDF (phone: pinch and full screen), an MCQ paper (no Mark button, no marks), a written result (Question Paper tab), a retake request (panel, status card, notice, My Orders chip), notices, bell.
    - Master Admin: Finance totals equal the baseline; Payment records; Notifications with the new look; homepage videos page (add one, move it, remove it); prep tracks editor; blog (create a draft with a category, do not publish).
    - System Admin: an offline admission and a fee approval; finishing a task clears it for the Master Admin too.
    - **A 10 BDT course package purchase** through SSLCommerz if D7 asks for it.
A8. **Next morning:** the 09:00 daily summary ran (log line); the Master Admin's alert reads sensibly; the 03:40 notice clean-up ran; no errors.

### Step B: switch the bookstore on (when the client is ready, D1)

B1. Fresh dump as A3.
B2. Set `SHOP_ENABLED=true`, restart `coaching-api`, check `Started`; `/api/v1/shop/...` public routes answer 200; `/api/v1/staff/shop/offline-sales` answers 401.
B3. `deploy-web.ps1 -Package <shop-on.tgz>`.
B4. Same sitting: bookstore settings (delivery charges, cash on delivery, pickup address), then the client adds and publishes the first books; search finds a book by a misspelt title (`pg_trgm`).
B5. **Staff library on live data:** the System Admin records an offline sale (cash), prints the receipt; stock goes down by the same number online and offline; the Master Admin sees the sale on the overview and in Finance
    ("Offline book sales"), and the Activity page lists it; the System Admin voids it with a reason and the Master Admin gets the alert; the System Admin sees no delete button anywhere.
B6. **10 BDT online book order** (D7): paid, stock down, the student gets the notice, both admins get "Needs action"; one admin confirms it and it clears for the other. A cash-on-delivery order placed and cancelled; a pickup order; a refund recorded on the paid one (the Master Admin gets "refund due", then the refund alert).
B7. Next morning: bookstore recheck and expiry jobs ran with no errors; the daily summary now includes book and offline sales.

## 7. Rollback

Decide within 30 minutes if: the API does not start, a migration fails, sign-in fails, an exam cannot be sat, a payment cannot complete, or the Finance totals differ from the baseline.

| Situation | Action |
|---|---|
| Website unhealthy at deploy | `deploy-web.ps1` rolls itself back |
| Problem only in the bookstore, after step B | `SHOP_ENABLED=false`, restart, deploy the shop-off package. Data stays. First settle any book order still waiting for SSLCommerz (its callback answers 404 while off) |
| Problem in the existing site | Stop `coaching-api`, restore `api.jar.before-v123-<stamp>`, start; website `deploy-web.ps1` with the previous package (`web-3e67bddf-shop-off.tgz`). **Both together.** The database stays at 123: the rehearsal proves the live jar runs on it and reads the new rows |
| After real book or course sales | Avoid rolling the code back (the old release cannot see offline sales or the new stock moves); switch the feature off and fix forward |
| Data damaged | Last resort, Shahriar's decision: restore the pre-release dump; everything entered since is lost |

## 8. Watch-list

- **Size** (399 files, 478 changed English strings): staff will meet new screens and wording with real work. Watch the API log for the first day.
- **Title Case** is only on the website; the API messages and e-mails are unchanged.
- **Bookstore money paths** have never run end to end with the live gateway. Step B6 is the first real one. **Offline sales** have been checked on the sample database and in the browser, not on live data.
- **The daily summary** is new on production and not shop-gated (D6).
- **The Master Admin's Activity tab** shows only to the Master Admin; a System Admin must not see it (checked in the browser).
- **Phone PDF pinch** is not verified on a real device (D3).
- **The `AuditLogIT` route list and the web OpenAPI types** must match the new routes; done and checked in section 3.
