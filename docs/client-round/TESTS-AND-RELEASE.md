# Phases 5 and 6: full tests and release

Modelled on `docs/client-ui-dec/RELEASE-PLAN.md` (19 Dec) and the release notes in memory. **Phase 6 runs only after Shahriar's go**,
and every step that touches the server is announced before it runs.

## 1. Full tests (phase 5, orchestrator, from `F:\cc-wt\cr-main`)

Run these as separate background jobs where they do not compete for the same resource (the API suite holds the Maven exclusive lock;
the web suite does not use Maven):

| Suite | Command | Expect |
|---|---|---|
| API full | `powershell -File docs\client-round\tools\cr-mvn.ps1 -Agent INT -Full -ResetDb` (database `cc_test_cr_int`, ~20–25 min) | 0 failures, 0 errors; count ≥ 1,825 + the new ITs |
| Web full | `cd web; npx vitest run` (~8 min) | all pass |
| Types | `cd web; npx tsc --noEmit -p .` | clean |
| Lint | `cd web; npx eslint .` | 0 errors |
| OpenAPI | `cd web; npm run check:openapi` (file from the API run) | exit 0 (the four `Counts` notes are an old false alarm) |
| Build | Git Bash: `NEXT_PUBLIC_API_BASE_URL= SITE_URL=… STAFF_URL=… OFFLINE_ADMISSION=1 COURSES=1 SHOP=1 bash web/scripts/release-build.sh <scratch>.tgz` | builds; API base empty |

**Expected test churn** (fix the tests, not the site, when the change is intended):
- Lists of finance sources (`FinanceSwitchOffIT` and web finance tests): add `OFFLINE_BOOK_REFUNDS`.
- OpenAPI route list test: the new routes (offline returns/delete/preview, order returns/delete/preview/reverse, slips, attention).
- Course pricing tests that expected discounted instalments.
- Tests that query `spinbutton` (one file) and tests that typed into number inputs expecting browser number behaviour.
- Tests reading the old book editor aside, the old writer form, the old stock page, "Void" labels, "Library" wording, the materials redirect.
- `AuditLogIT` (if it lists actions): the new `SHOP_OFFLINE_SALE_DELETED/RETURNED`, `SHOP_ORDER_DELETED/RETURNED/PAYMENT_REVERSED`.
Each fix goes in its own commit "Tests: …" with the reason. A failure that shows a real bug goes back to the code, then the suite reruns.

Then: commit, report the numbers to Shahriar, and **stop** until he says to release.

## 2. Before the release (no production effect)

1. Shahriar's go to push `feat/client-round` and fast-forward `demo/client-review` to it (it must be a fast-forward from `45df9430`).
2. **Student app note:** confirm `feat/student-app` still carries its own `V124__app_orders.sql`; record in memory that it must be renamed
   (V125+) before that app's release, because production will be at V124 = client round.
3. Read-only check on production (script piped with `cmd /c "ssh exam-kvm bash -s < script.sh"`):
   - Flyway is 123; the seven foreign-key names in V124 section 2 exist with exactly those names (`pg_constraint`); otherwise fix V124 first.
   - Courses with **both** a discount and instalment options (`live_draft->>'discountPercent'` not null and options non-empty): list them
     for Shahriar, because after release instalment buyers on those courses pay the undiscounted amounts.
   - Offline sales count and shop order count (for the baseline).
   - Published live exams in the next 7 days, to choose a window outside them (the quiet hour is 03:00–05:00 Dhaka).
4. API jar: `cd F:\cc-wt\cr-main\api; .\mvnw.cmd -q clean package -DskipTests`; copy to `F:\cc-releases\api-<sha>.jar`; SHA-256; its
   migrations end at **V124**.
5. Web package (Git Bash, all flags required; memory "release build offline flag" and "web build API base"):
   `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 SHOP=1 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>-shop-on.tgz`;
   check the chunks have an empty API base and no `localhost:80`.
6. **Rehearsal** on last night's production dump with exactly this jar, in a database owned by a non-superuser role like production:
   migrate 123 → 124 (seconds; no error); row counts and money sums of every existing table identical before/after except
   `shop_offline_sales.subtotal` now equal to `total`; start the jar: public shop routes 200, staff routes 401 unsigned; **rollback test**:
   insert one return, one deleted-record row and a REVERSED payment, start the **live jar** on that database (Flyway ignores the newer
   V124 by default), read orders, offline sales, stock and Finance (all 200), and **create one offline sale with the live jar** (proves
   the nullable `subtotal` keeps old inserts working). Drop the rehearsal database.
7. `deploy-web.ps1 -Package … -DryRun`.

## 3. Release (box `exam-kvm`, Windows OpenSSH only, scripts from files)

1. Pre-checks T-15: no sitting in progress, no payment in the last 15 minutes; live preflight `MODE=live`: 0 failed.
2. Baselines (`release-baseline.sql`), Flyway version, counts above.
3. Backups with one stamp: `pg_dump -Fc` (+ `pg_restore --list`), the jar, `/etc/coaching-api.env`; pull the dump to
   `F:\cc-releases\backup-pre-v124-<stamp>\` and check SHA-256.
4. API: upload, SHA-256, owner/mode, stop, swap, start. Expect "Successfully applied 1 migration … v124", `Started ApiApplication`, no ERROR.
   No environment change is needed.
5. Website: `deploy-web.ps1 -Package F:\cc-releases\web-<sha>-shop-on.tgz` (it health-checks and rolls back by itself).
6. Checks without sign-in: both hosts 200 with the new build id; `/`, `/courses`, `/materials`, `/books`, `/admission`, `/login` render;
   `/admission` is not the not-found page; public shop info 200; `/api/v1/staff/shop/attention` 401.
7. Shahriar's signed-in checks (Master Admin): sidebar numbers, stock page, an offline sale with discount and courier → slip → return →
   delete; a course with planned counts. Note what he checked.
8. Release record appended to `docs/exam-site/reports/client-review-deploy.md`, commit, push on his go; memory updated (release note,
   student-app V124 rename).

## 4. Rollback

- **Before any new-feature row exists:** old jar + env copy + previous web package (`web-70d89b0a-shop-on.tgz` or the current live one);
  the database stays at V124 (all changes are additive or relax constraints; the old jar ignores the new columns and tables).
- **After returns, deletes or reversed payments exist:** do not roll the code back (the old jar would show deleted records as missing and
  ignore returns); fix forward, or switch the bookstore off (`SHOP_ENABLED=false` + the shop-off web package) while fixing.
