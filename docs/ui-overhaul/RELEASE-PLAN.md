# Release plan: UI overhaul (homepage, course packages, blog and materials, bookstore, notifications)

Written 14 Dec 2026, 21:40 Dhaka, on Shahriar's request to plan the release carefully. **Nothing here runs without his go.**
Modelled on [the 5 Dec plan](../merge-test/RELEASE-PLAN.md) and [the courses release](../courses/release-plan.md) (dark release, then switch on).

## 1. What ships

Release commit: `24957c93` on `demo/client-review` (merge `6e8245e8` of `feat/ui-overhaul` + the release-build fix). 203 commits since the
live `874ac8fd`. Not pushed yet.

| Change | API | Website | Database |
|---|---|---|---|
| Homepage redesign, homepage video, offline section | yes | yes | V114 `site_settings` |
| Course packages (several courses sold together) | yes | yes | V115 |
| Blog and study materials, blog comments | yes | yes | V116, V117 |
| Bookstore (books, sets, cart, cash on delivery, pickup, online pay, staff pages) | yes | yes | V118 (+ `pg_trgm` extension) |
| Notifications: area tabs only where the student has business, staff "Needs action" that clears for everyone, bell preview, nightly clean-up | yes | yes | V119 |
| Course categories managed like exam categories; deleting one is Master Admin only (11 Dec work, never released) | yes | yes | none |
| Wishlist for students only | yes | yes | none |

- **Six migrations, all additive** (new tables, new columns, the notice kind check widened). No existing row is changed.
- **New server setting:** `SHOP_ENABLED` (default off). The website has its build-time twin `SHOP` (now required by `release-build.sh`).
- **New timed jobs:** notice clean-up 03:40 Dhaka (deletes 0 rows on production today: the oldest notice is from 3 Nov);
  bookstore order recheck (10 min) and expiry (hourly), both idle while the bookstore is off.
- **Order: API first, then website.** The new website calls routes the old API does not have; the new API with the old website is safe.

## 2. Live state (read only, 14 Dec 21:21 Dhaka)

Box `exam-kvm` = 72.62.69.214. Jar `api.jar` 5 Dec (= `F:\cc-releases\api-874ac8fd.jar`, SHA-256 `9dd0c572…`), web build
`LNTuj3775L7ydpP_mhAcY`, Flyway **113**, 0 failed. Services `coaching-api`, `coaching-web`, `nginx`, `postgresql@16-main` active.
77 GB disk free, 5.6 GB RAM available (API uses 1.8 GB). 0 API errors and 0 5xx in 24 h. **Mail is delivering again:** 52 sent in 7 days, none failed.
Upload limit 105 MB in nginx, 100 MB in the API (new uploads are at most 50 MB). No Content-Security-Policy header, so the YouTube embeds work.
SSLCommerz: live store, callback base `https://symamlaw.com`; the new bookstore and package payments send their own callback addresses
under `/api/`, so **nothing changes in the SSLCommerz panel.**

Database account `coaching`: not a superuser, **owns the database**, may create in it. `pg_trgm` 1.6 is installed on the server and
**trusted**, so the account can create the extension. (This was the one thing that could stop the API from starting.)

**Next live exams:** 15 Dec 14:00–23:59, 16 Dec 12:01–23:59 (two). Traffic is lowest **03:00–05:00 Dhaka**.

## 3. Rehearsal done (14 Dec, on the PC)

| Check | Result |
|---|---|
| Restore of the 14 Dec 02:30 production dump into a database owned by a **non-superuser** role, like production | ok |
| New API migrates 113 → 119 | 0.4 s, no error; `pg_trgm` created by the non-superuser owner |
| Every existing table: row count and money sums before and after | **identical**; only new empty tables added |
| First-night clean-up on production data | would delete 0 rows |
| **Rollback:** the live jar `api-874ac8fd.jar` starts on the migrated database | starts; Flyway accepts the newer migrations |
| Old jar reads rows only the new release writes (a book order notice for a student, a "Needs action" staff notification) | 200, no error; shown under the old tabs |
| Full API suite on the release code | 1825/1825 |
| Full web suite, type check, lint | 2548/2548; clean; 7 old lint errors (unchanged since 5 Dec) |
| Release build (`OFFLINE_ADMISSION=1 COURSES=1 SHOP=1`) and its server | passed the release check; every section renders; unknown page 404 |
| Browser sweep on the production copy: a real student (courses, offline, exams), Master Admin, System Admin, instructor; about 120 pages | no new errors |

Found and fixed: `release-build.sh` had no bookstore switch, so a release would have left out every bookstore page (`24957c93`).
Found, old and harmless: the instructor's exams page gets a refused category request (since November; the page works).

## 4. Decisions for Shahriar before the go

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Bookstore at launch.** There is no "staff only" mode: once on, staff and students see it together, and it has 0 books. | Two steps (section 6): ship everything with the bookstore **off**; switch it on in step B only when the client sits down to add the first books that same hour. |
| D2 | **Window.** | **15 Dec, 04:00 Dhaka** (after the 02:30 backup, quietest hour, ten hours before the 14:00 exam). Fallback 16 Dec 04:00. |
| D3 | **Bookstore settings** to confirm with the client before step B: delivery charges inside and outside Rajshahi (shown today as ৳60 and ৳120), cash on delivery, the pickup address. | Enter them on `/staff/bookstore/settings` right after the switch-on, before the first book is published. |
| D4 | **Real money checks** after release: a 10 BDT course package purchase, and (after step B) a 10 BDT online book order. Who pays, and refund or keep. | Shahriar, as with the earlier 10 BDT checks. |
| D5 | **Empty new sections:** the new homepage, blog and materials go live with nothing in them yet (they show their empty states). | Accept; the client fills them after the release. |
| D6 | **Push** `demo/client-review` (and `feat/ui-overhaul`) to origin. | Yes, in gate 1. |

## 5. Gate 1: prepare (no production effect; the evening before)

1. Push `demo/client-review` and `feat/ui-overhaul` (D6). Main checkout clean at the release commit.
2. `cd api; .\mvnw.cmd -q clean package -DskipTests` (`clean` matters: a stale migration once got into a jar). Copy to
   `F:\cc-releases\api-<sha>.jar`, note SHA-256, list the jar's migrations: they must end at **V119** and include V114–V119.
3. Two web packages from the same commit, Git Bash:
   `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 SHOP=0 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>-shop-off.tgz`
   and the same with `SHOP=1` to `web-<sha>-shop-on.tgz`. Keep both build logs.
4. `powershell -NoProfile -File web\scripts\deploy-web.ps1 -Package <shop-off.tgz> -DryRun`.
5. Repeat the rehearsal of section 3 with **exactly this jar** (not the source run) on that night's newest dump: migrate, start, old jar
   starts on it again. Then drop the rehearsal database.

## 6. Gate 2: release (box `exam-kvm`; remote scripts from a file: `cmd /c "ssh exam-kvm bash -s < script.sh"`, Windows OpenSSH only)

### Step A: everything except the bookstore

A1. **Pre-checks (T−15 min).** Sittings in progress and payments in the last 15 minutes (information; if a payment is mid-way, wait
    for it). Live preflight `docs/exam-site/deploy/live-payment-preflight.sh` with `MODE=live`: 0 failed.
A2. **Baselines:** the per-table row counts and money sums script ([release-baseline.sql](release-baseline.sql)), plus Flyway version, users by
    role, notices and staff notifications counts, mail by status, Finance summary for the year.
A3. **Backups (stamp):** `pg_dump -Fc coaching` → `/var/backups/coaching/coaching-pre-v119-<stamp>.dump`, check with
    `pg_restore --list`; copy `api.jar` → `api.jar.before-v119-<stamp>` and `/etc/coaching-api.env` with the same stamp. Pull the dump to
    `F:\cc-releases\backup-pre-v119-<stamp>\` and check SHA-256. Files are not changed by the release; confirm the PC mirror is current.
A4. **API:** add `SHOP_ENABLED=false` to `/etc/coaching-api.env` (explicit). Upload the jar as `api.jar.new`, check SHA-256,
    `deploy:deploy`, 640. Stop, swap, start. Expect "Successfully applied 6 migrations … now at version v119", `Started ApiApplication`,
    no `ERROR`. Expected API pause under a minute.
A5. **Website:** `deploy-web.ps1 -Package <shop-off.tgz>` (checks, swaps, health-checks, rolls itself back if unhealthy).
A6. **Checks (agent, no sign-in):**
    - Both hosts 200, new build id; `/`, `/courses`, `/packages`, `/exams`, `/admission` (and the home menu links to it, the 22 Nov
      mistake), `/blog`, `/materials`, `/notices`, `/login` render; `/books` shows the not-found page; `/api/v1/shop/...` answers 404.
    - Flyway 119, 0 failed; `pg_trgm` installed; every baseline of A2 identical except the new tables and Flyway.
    - Exam, finance and notice routes 401 without sign-in; preflight 0 failed; 0 API errors, 0 5xx; cron and certificates untouched.
A7. **Checks (Shahriar, signed in, same morning, phone and desktop, English and Bangla):**
    - Student: new homepage, dashboard, a bought exam and its PDF, My courses, notices (only the tabs of their own areas), the bell preview,
      course packages page.
    - Master Admin: Finance totals equal the baseline; Payment records; Notifications with "Needs action"; course categories tree
      (delete is Master only); blog and materials pages (create a draft, do not publish); homepage video page.
    - System Admin: an offline admission and a fee approval; confirm that finishing a task clears it for the Master Admin too.
    - **10 BDT course package purchase** through SSLCommerz (D4): enrolment, receipt, mail arrives; Finance shows it.

### Step B: switch the bookstore on (when the client is ready, D1)

B1. Fresh database dump as A3.
B2. Set `SHOP_ENABLED=true`, restart `coaching-api`, check `Started`, `/api/v1/shop/...` public routes answer 200.
B3. `deploy-web.ps1 -Package <shop-on.tgz>`.
B4. Same sitting: bookstore settings (D3), then the client adds and publishes the first books; search finds a book by a misspelt title
    (checks `pg_trgm`).
B5. **10 BDT online book order** (D4): paid, stock goes down, the student gets the notice, both admins get "Needs action"; one admin
    confirms it and it clears for the other. A cash-on-delivery order placed and cancelled; a pickup order.
B6. Next morning: the 03:40 clean-up ran (log line or nothing to remove), bookstore recheck and expiry jobs ran with no errors.

## 7. Rollback

Decide within 30 minutes if: the API does not start, a migration fails, sign-in fails, an exam cannot be sat, a payment cannot
complete, or the Finance totals differ from the baseline.

| Situation | Action |
|---|---|
| Website unhealthy at deploy | `deploy-web.ps1` rolls itself back |
| Problem only in the bookstore, after step B | `SHOP_ENABLED=false`, restart, deploy the `shop-off` package. Data stays. First settle any book order still waiting for SSLCommerz (its callback answers 404 while off) |
| Problem in the existing site | Stop `coaching-api`, restore `api.jar.before-v119-<stamp>`, start; website `deploy-web.ps1 -Package F:\cc-releases\web-874ac8fd.tgz`. **Both together.** The database stays at 119: the rehearsal proved the old jar runs on it and reads the new rows |
| After real course package or book sales | Avoid rolling the code back (the old release cannot see them); switch the feature off and fix forward |
| Data damaged | Last resort, Shahriar's decision: restore the pre-release dump; everything entered since is lost |

## 8. Watch-list (what could still go wrong)

- **Size of the change** (about 680 files): the browser sweep found no errors, but staff will meet the new screens with real work.
  Watch the API log for the first day.
- **Bookstore money paths** never ran end to end with the live gateway (the sandbox was unreachable). Step B5 is the first real one.
- **"Needs action"** starts empty: notifications made before V119 have no task, so they never show there. Expected.
- **Bangla text** of the new pages has not been read by a native speaker.
- **Memory:** API at 1.8 GB of 7.9 GB; book image and materials uploads are processed in memory (at most 8 MB and 50 MB).
- Open from before: Google sign-in untested on the new box; off-site backups; the instructor exams page's refused category call.

## 9. After the release

Record it in `docs/exam-site/reports/client-review-deploy.md`; keep the jar, both web packages and the backups in `F:\cc-releases\`.
Clean up on his word: rehearsal database `coaching_center_rehearsal` and role `cc_rehearsal`, `F:\cc-rehearsal` (holds real student data
and production files), test database `cc_test_shop_int`, worktree `F:\cc-wt\ui-overhaul`.
