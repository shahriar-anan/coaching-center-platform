# Release plan: accounting row actions and delete, English by default

Written 2 Dec 2026. **RELEASED 2 Dec 2026, 02:29 to 02:30 Dhaka** (code `26c2cc79`); the record is in
`docs/exam-site/reports/client-review-deploy.md`. Format follows the 28 Nov accounting and 30 Nov courses releases in
`docs/exam-site/reports/client-review-deploy.md`.

## 1. What ships

Two commits on `demo/client-review`, on top of `77be92d9` (not pushed: the branch is 2 ahead of origin):

| Commit | What |
|---|---|
| `a17ec208` | Default language is English: `DEFAULT_LOCALE` "bn" to "en" and `<html lang>` "en". A browser that already chose a language keeps it. |
| `74f54ba1` | Accounting: Edit and Delete buttons on each row of a person's entries (the entry number links to the entry page); `DELETE /api/v1/accounting/entries/{id}?alsoDeletePaired=` (Master Admin only); every deleted entry is copied in full into `audit_log.metadata`. |

Against what is live (API `1d0f1e85`, web `0523fed6`, checked from the git diff today):

- **API:** 3 source files (`AccEntryController`, `AccEntryService`, `AuditRecorder`), plus tests. **No migration** (Flyway stays 112), **no env change.**
- **Web:** 7 source files (`layout.tsx`, `locale-context.tsx`, `entry-page.tsx`, `payee-page.tsx`, `entries.ts`, the en and bn accounting texts), plus tests.
- The audit log table, trigger and column already exist (`audit_log.metadata jsonb`, append-only since V1). Nothing to alter.

## 2. What people will notice (read before saying go)

| # | Change | Who sees it | Note |
|---|---|---|---|
| R1 | **English by default** | Every student and staff browser that never pressed the language switch (almost all of them today) | The choice is stored per browser (localStorage), so each person sees English once and can switch to বাং. Someone who chose Bangla keeps Bangla, but the first paint is English for a moment before Bangla applies (the existing mechanism: the server and the first browser render both use the default). Emails, SMS, notices and PDFs are made by the API and do not change. |
| R2 | **Delete is permanent** | Master Admin only | A deleted entry is gone from balances, statements, reports and Finance (as a void is). **Rolling back the jar does not bring it back.** Only a database restore would, and that loses everything newer. The full copy in the audit log lets it be entered again by hand. Void stays the normal choice and keeps the entry visible. |
| R3 | Deleting an old moved-over class payment | Master Admin | Sets its class back to "Scheduled" when no other active payment points at it (a void does the same). |
| R4 | The person's entries table has two new buttons | Master Admin | Edit uses the same form and the same rules as the entry page. |

Decision D1 (needs Shahriar): is English-first right for the live student base? If yes, nothing more. If not wanted for students, the
change can be limited to the staff host (small code change, a new commit, retest).

## 3. Gates before the release

| # | Gate | State 2 Dec |
|---|---|---|
| G1 | API classes `AccEntryEditIT`, `AccEntryIT`, `AccAccessIT` on a fresh database (`-ResetDb`) | **Passed: 31 of 31** (delete cases, audit copy, access check) |
| G2 | Web: accounting suite plus the new language test | **Passed: 101 of 101** |
| G3 | **Full API suite** on a fresh database (`acc-mvn.ps1 -Agent INT -Full -ResetDb`). Needed because `AuditRecorder` is used by every audited action | To run on go (about 1,400 tests; exclusive lock, needs 3 GB free; keep the dev servers off) |
| G4 | **Web:** full `npx vitest run`, `npx tsc --noEmit -p .`, `npm run lint` (no new errors against the 3 known ones), production build. Expected: only the known `pdf-viewer` worker test and the course test that passes alone may fail, as on 28 Nov | To run on go |
| G5 | Boot check: start the release jar on a restored copy of the newest production dump; expect "Successfully applied 0 migrations" (or "up to date"), version 112, 0 errors | To run on go (local only, copy deleted after) |
| G6 | Shahriar's go, and D1 answered | Open |

A migration rehearsal and a rollback rehearsal (the 28 and 30 Nov gates) are **not needed**: no schema change, and the old jar runs
on the same schema unchanged.

## 4. Build (day of release, from the clean commit in the main checkout)

1. `git status` clean, on `demo/client-review` at the release commit. Push on go.
2. API: `cd api; .\mvnw.cmd -q clean package -DskipTests` (`clean` matters: a stale migration once got into a jar). Copy to
   `F:\cc-releases\api-<sha>.jar`; note SHA-256; list the jar's migrations: they must end at V112 and nothing new.
3. Web, **Git Bash** (PowerShell deletes an empty variable), **courses are ON in production, so `COURSES=1`; offline admission is ON, so `OFFLINE_ADMISSION=1`:**
   `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>.tgz`
   - `NEXT_PUBLIC_LMS_PREVIEW` must not be set (the script refuses). The API base is baked empty (the script checks it).
   - A build without `COURSES=1` would hide Courses on live; one without `OFFLINE_ADMISSION=1` hides the admission section (22 Nov incident).
4. `powershell -NoProfile -File web\scripts\deploy-web.ps1 -Package F:\cc-releases\web-<sha>.tgz -DryRun` and read the result.
5. Keep the previous packages for rollback: `F:\cc-releases\web-0523fed6-on.tgz` and `F:\cc-releases\api-1d0f1e85.jar`.

## 5. Release steps (box `exam-kvm`, 72.62.69.214, services `coaching-api` and `coaching-web`)

Run remote scripts from a file: `cmd /c "ssh exam-kvm bash -s < <script>.sh"` (inline quotes are stripped by PowerShell). Windows OpenSSH only.

**Step 0, re-check the live state (read only, nothing changes):** live jar SHA-256 equals `api-1d0f1e85.jar` (`a5b7d7d5…b9e9`); live web build
is `alHIemVMWxUAfmVb7Drx1`; Flyway 112 with 0 failed; services active; disk and RAM; 0 API errors in 24 h; no release by anyone since 30 Nov.
If any differs, stop and report.

**A1. Pre-checks (T minus 30 minutes).** Report sittings in progress and payments started in the last 15 minutes (information, not a stop:
the API restart takes under a minute and an exam answer or payment return in that minute fails and is retried). Live preflight
`MODE=live`: 0 failed (the Brevo mail failures are known and set aside). Record **baselines**: Flyway version, user counts, exam grants by
source, paid exam orders and sum, course orders, offline fee payments and sum, **accounting entries by kind and status with sums, number of
`ACC_ENTRY_DELETED` audit rows (expect 0)**, Finance summary for the year.

**A2. Backups (stamp them, e.g. `20261202-HHMMSS`).** On the box: `pg_dump -Fc coaching` to
`/var/backups/coaching/coaching-pre-accdel-<stamp>.dump`, verify with `pg_restore --list`; copy `/etc/coaching-api.env` and
`/opt/coaching-api/api.jar` with the stamp suffix. Pull the dump and env to `F:\cc-releases\backup-pre-accdel-<stamp>\` and check SHA-256.
Files are not touched by this release.

**A3. API first, then web (never web first).** The new web calls the new DELETE route; the old API has no such route, so a new web on an
old API would show a Delete button that errors.
1. Upload the jar to `/opt/coaching-api/api.jar.new`, check SHA-256, owner `deploy:deploy`, mode 640.
2. `systemctl stop coaching-api`; move `api.jar.new` over `api.jar`; `systemctl start coaching-api`.
3. Wait for `Started`; expect no migration applied, Flyway 112, no `ERROR` line.
4. A few minutes later: `deploy-web.ps1 -Package <web-<sha>.tgz>` (it checks the bundle, swaps, health-checks and rolls itself back if unhealthy).

Expected downtime: under a minute for the API, seconds for the web.

## 6. Checks after

**Agent (no sign-in):**
- `https://symamlaw.com` and `https://admin.symamlaw.com` answer 200; **the served HTML has `<html lang="en">` on both hosts.**
- `/admission` renders (not the not-found page) and the home menu links to it; `/courses` 200 (courses are on); `/exams`, admin login 200.
- Accounting, Finance and Payment records API routes answer 401 without a sign-in; PDF worker file unchanged (1,321,391 bytes).
- Baselines of A1 unchanged, except nothing should have changed at all (no data change in this release); 0 API errors and 0 5xx; preflight 0 failed.
- Jar on the box matches the SHA-256 built.

**Shahriar (signed in as Master Admin, a private window so there is no stored language):**
1. The site opens in English; the বাং switch turns it Bangla and it stays after a reload.
2. Accounting, a person's page: Edit and Delete show on each row; the entry number opens the entry.
3. **Delete smoke test with no real data:** create a person "QA delete check" in Suppliers, add a ৳1 charge with "Paid now",
   edit the ৳1 to ৳2 from the row's Edit (needs a reason), then Delete with the paired payment ticked. Both rows go, the balance is 0,
   Finance equals the baseline. Archive the test person. (The correction and the two audit copies stay forever; that is expected.)
4. Never use a real person for the test: Delete cannot be undone.

**Agent afterwards (read only on the box):** the two `ACC_ENTRY_DELETED` audit rows for the test carry the full copy (amount, person,
corrections, `deletedWithPair`).

## 7. Rollback

| Situation | Action |
|---|---|
| Language problem only | Web only: `deploy-web.ps1 -Package F:\cc-releases\web-0523fed6-on.tgz` (or put `/opt/coaching-web.before-<stamp>` back). The API stays. |
| API problem | Stop `coaching-api`, copy `api.jar.before-pre-accdel-<stamp>` over `api.jar`, start it. No schema change, so the old jar runs as is. Roll the web back too (the new web calls a route the old jar lacks). |
| An entry deleted by mistake | **Not restored by any rollback.** Enter it again from its audit copy (`audit_log.metadata`). A database restore from A2 would also work but loses everything saved since. |
| Language revert in code | `git revert a17ec208`, rebuild web only, deploy. |

## 8. Open points

- D1 above (English-first for students).
- Brevo mail is still refused (set aside by Shahriar); no effect on this release.
- The PC backup pull task ended abnormally on 30 Nov (`0xC000013A`): confirm `pull.log` is current at A2.
- Server-made texts (emails, SMS, PDFs, notices) are not part of the English default.
