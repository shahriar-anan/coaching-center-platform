# Online courses: release plan

Written 30 Nov 2026 (05:45 Dhaka) from a read-only check of the live server. **Step A ran 30 Nov 06:33 Dhaka** (record in `docs/exam-site/reports/client-review-deploy.md`); step B ran 06:40 (live checks of B5 open). Each release step needs
Shahriar's go. Replaces section 16 of [course-feature-plan.md](course-feature-plan.md).

## 1. Live state (checked 30 Nov, 05:38 Dhaka)

| Item | Value |
|---|---|
| Box | `symam-vps` 72.62.69.214 (SSH `exam-kvm`), up 4 days, load 0, RAM 6.2 GB available, disk 87 GB free |
| Release | accounting, `ca7f97ae`; jar SHA-256 `f5b87b07…ca52` (matches `F:\cc-releases\api-ca7f97ae.jar`); web build `1kLe9z1Mk_gIgwegt354q` |
| Database | `coaching`, 26 MB, Flyway **107.2**, 0 failed; 270 students, 6 instructors, 3 System Admins, 1 Master Admin |
| Data the release touches | old course and book tables 0 rows, `exam_modules` 0 rows, no `lms_` tables; exam grants 32 manual, 6 order |
| Services | API, web, nginx, PostgreSQL, fail2ban active; 0 API errors in 24 h; 0 5xx today |
| Gateway | **live** SSLCommerz; callbacks to `https://symamlaw.com` (nginx sends `/api/` to the API, so course callbacks need no nginx change) |
| Uploads | nginx allows 105 MB (course PDFs fit); 741 MB stored |
| Certificates | valid 62 to 64 days |
| Backups | nightly 02:30 on the box (latest 29 Nov), 14 days; PC pull has the 28 Nov dump. The last PC pull task ended abnormally (code `0xC000013A`) |
| Env | `OFFLINE_ADMISSION_ENABLED=true`; no `COURSES_ENABLED` (defaults to off) |
| Old pages | `/courses` and `/books` answer 200 with the old unused admin pages |
| **Mail** | **Broken.** Brevo answers `525 5.7.1 Unauthorized IP address`: 32 refusals in 48 h, 17 exam mails failed in 5 days, last sent 25 Nov |

### 1.1 Act now, whatever happens to courses

Add `72.62.69.214` in Brevo (Security, Authorised IPs). Until then no sign-up, admission or password-reset code and no receipt
reaches anyone. Then: send a password-reset to an own address and check the log shows no `525`. Failed mails are not resent by
this plan; check what the queue does with them.

## 2. What the release changes

- **Code:** `lms/integration` (head at the time of release) on top of live. It contains all of `demo/client-review`.
- **Database:** `V108`, `V111`, `V112`. New `lms_` tables; on existing tables one new nullable column
  (`live_exam_grants.lms_enrolment_id`) and four widened check constraints (grant source, notice kind, mail kind, payment edit
  kind). No row is changed or deleted.
- **Changes users see even with courses off:** the old `/courses`, `/books` and other old admin pages disappear; the exam page no
  longer shows a price on an exam the student already has; course grants and labels appear only when courses exist. Old course
  and book-purchase API code is removed (their tables are empty).
- **Shared code touched** (why the exam and money checks below matter): payment gateway callbacks, exam grants, Finance, Payment
  records, notices, sign-in rules, the student and staff shells.

## 3. Strategy: two steps

| Step | What goes live | Why |
|---|---|---|
| **A. Dark release** | New API and web, migrations, courses **off** | Proves the shared code and migrations in production with nothing new on show; rollback is clean (no course data) |
| **B. Switch on** | `COURSES_ENABLED=true` and the courses web build | Small and reversible; done with the Master Admin at hand to publish the first course |

Step B follows step A in the same session once the checks of A4 and A5 pass.

## 4. Gates before deploying (all must be green)

| # | Gate | Who | State 30 Nov |
|---|---|---|---|
| G1 | Browser re-check of the fixes finished (`orchestration/browser-check/recheck.md`), anything broken fixed with tests | Claude | **Done 30 Nov** |
| G2 | Final report with verdict (`browser-check/report.md`) | Claude | **Done 30 Nov** (`orchestration/browser-check/report.md`) |
| G3 | If code changed after gate 3: affected tests; one full API and web run on the release commit | Claude | **Done 30 Nov** (report); repeat only if code changes |
| G4 | **Rollback rehearsal** on a copy of the newest production dump: new jar migrates, courses on, create a course and a course exam grant, then the **live jar** `api-ca7f97ae.jar` starts on that database, student exam list, sign-in, Finance and Payment records answer 200 with 0 errors; then the new jar again | Claude | **Passed 30 Nov** (`orchestration/browser-check/g4-g5-rehearsal.md`); repeat if `api/` changes |
| G5 | Migration rehearsal (browser-check B10) repeated with the **release jar** on the newest dump | Claude | **Passed 30 Nov** on the dump of 29 Nov; repeat if `api/` changes |
| G6 | Mail delivering (section 1.1) | Shahriar | Set aside (Shahriar, 30 Nov: later); still broken |
| G7 | Shahriar's look at the screens on the test site, and one class video on a real iPhone | Shahriar | iPhone check set aside (Shahriar, 30 Nov) |
| G8 | Client confirms the YouTube channel: embedding on, not monetised | Shahriar | Open |
| G9 | Go for merge, push and release | Shahriar | Given 30 Nov |

Every gate is green before step A (Shahriar, 30 Nov).

## 5. Timing

**Deploy as soon as every gate is green. The exam schedule does not decide the date** (Shahriar, 30 Nov). The earlier releases'
quiet-window rule does not apply. The API restart takes under a minute; a student answering an exam, or returning from a payment,
in that minute gets an error and has to retry. The pre-check A1.1 only reports how many are active at that moment.

## 6. Step A: dark release

### A0. The day before
1. Merge `lms/integration` into `demo/client-review` (`--no-ff`), push both (on the go).
2. From that clean commit in the main checkout:
   - `cd api; .\mvnw.cmd -q clean package -DskipTests` (`clean` matters: a stale migration once got into a jar). Copy to
     `F:\cc-releases\api-<sha>.jar`; note SHA-256; list the jar's migrations: they end at V112 and include V107_1, V107_2.
   - Two web packages, in Git Bash:
     `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=0 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>-off.tgz`
     and the same with `COURSES=1` to `web-<sha>-on.tgz` (for step B, same commit).
3. `powershell -NoProfile -File web\scripts\deploy-web.ps1 -Package <off.tgz> -DryRun`.
4. Run G4 and G5 with exactly this jar.

### A1. Pre-checks (T minus 30 minutes)
1. Report the sittings in progress and the payments started in the last 15 minutes (information, not a stop).
2. Live preflight `MODE=live`: 0 failed.
3. Record baselines: Flyway version, user counts, grants by source, paid exam orders and their sum, offline fee payments and sum,
   accounting entries and sum, notices and outbound mail counts; Finance summary for the year (screenshot or numbers).

### A2. Backups (stamp them)
1. On the box: `pg_dump -Fc coaching` to `/var/backups/coaching/coaching-pre-courses-<stamp>.dump`, verify with
   `pg_restore --list`; copy `/etc/coaching-api.env` and `/opt/coaching-api/api.jar` with the same stamp suffix.
2. Pull the dump and the env copy to `F:\cc-releases\backup-pre-courses-<stamp>\`; check SHA-256.
3. Files are not changed by the release: confirm the PC mirror is current (run `pull-backups.ps1`, read `pull.log`).

### A3. Swap (API, then web, minutes apart)
1. Add `COURSES_ENABLED=false` to `/etc/coaching-api.env` (explicit, not by default).
2. Upload the jar to `/opt/coaching-api/api.jar.new`, check SHA-256, set owner `deploy:deploy`, mode 640.
3. `systemctl stop coaching-api`; move `api.jar.new` over `api.jar`; `systemctl start coaching-api`.
4. Wait for `Started ApiApplication`; expect "Successfully applied 3 migrations", version 112, no `ERROR` line.
5. `deploy-web.ps1 -Package <off.tgz>` (it checks the bundle, swaps, health-checks, and rolls itself back if unhealthy).
6. Run the scripts from a file piped to `ssh exam-kvm` (inline quotes are stripped by PowerShell).

Expected downtime: under a minute for the API, seconds for the web.

### A4. Checks (agent, no sign-in)
- Both hosts 200; `/admission` renders and the home menu links to it (the 22 Nov mistake).
- `/courses` and `/books` answer the not-found page; `/api/v1/lms/courses` answers 404.
- The PDF worker unchanged; exam and finance routes 401 without sign-in; 0 API errors, 0 5xx.
- Baselines of A1.3 unchanged, except Flyway.
- Certificates and cron untouched; preflight 0 failed.

### A5. Checks (Shahriar, signed in, same morning)
Student: dashboard shows MCQ and Written as before; open an exam, a bought exam, a PDF, notices. Master Admin: Finance totals equal
the baseline, Payment records, Accounting (its ৳1 live check is still open: charge, pay, void), a staff student page. One real
10 BDT exam payment through SSLCommerz, then Finance shows it (the callback code is shared).

### A6. Watch and record
API errors, 5xx, sittings, payments; look again after the next exam. Record the release in `docs/exam-site/reports/client-review-deploy.md`.

## 7. Step B: switch courses on

1. A4 and A5 passed. Fresh database dump (A2.1, A2.2).
2. Set `COURSES_ENABLED=true`; restart `coaching-api`; check `Started`, `/api/v1/lms/courses` answers 200 `[]`.
3. `deploy-web.ps1 -Package <on.tgz>`.
4. Students now see Courses with "nothing published yet", so do the next steps in the same sitting.
5. Live checks, Master Admin with Shahriar (plan section 16, step 5):
   - a test course "QA live check" (draft), publish; a System Admin change, staged and published;
   - a free class plays on a phone (and an iPhone); the link preview of the course page;
   - a **10 BDT** instalment purchase through SSLCommerz: enrolment, receipt, receipt mail arrives;
   - an office payment with a reference; lock by a custom plan with an overdue part, unlock; the course exam opens;
   - refund it; Finance equals the baseline plus the test lines; Payment records shows them;
   - archive the test course (a course with students cannot be deleted); void or refund so no money stays counted.
6. Next day: the 00:05 job ran (log), no errors, reminders as expected.
7. The client builds the real courses; Master Admin publishes.

## 8. Rollback

| Situation | Action |
|---|---|
| Problem only in courses, after B | Set `COURSES_ENABLED=false`, restart the API, deploy the `off` web package. Course data stays. Check no course order is still `INITIATED` first (its callback would answer 404): settle it before |
| Problem in the existing site, after A or B | Stop `coaching-api`, restore `api.jar.before-courses-<stamp>`, start; stop `coaching-web`, move `/opt/coaching-web` aside, restore `/opt/coaching-web.before-<stamp>`, start. **Both together.** The database stays at 112 (G4 proves the old jar runs on it) |
| Rolling back after course students exist | The old release lets them keep course exams and ignores locks and end dates. Revoke with the SQL in `g4-g5-rehearsal.md` if that matters. Queued course mails are dropped |
| After step B with real course sales | Do not roll back the code if it can be avoided: the old release cannot see course payments or access. Switch courses off and fix forward |
| Data damaged | Last resort, Shahriar's decision: restore the pre-release dump; everything entered since is lost and is re-entered from SSLCommerz and the office records |

Decide to roll back within 30 minutes if: the API does not start, a migration fails, sign-in fails, an exam cannot be sat, a
payment cannot complete, or Finance totals differ from the baseline.

## 9. After the release

- Push the release record; keep the jar, web packages and backups in `F:\cc-releases\`.
- Open items: B4-04 (Bangla names on receipts), B6-09 (activity log codes), B8-03, B3-16; Google sign-in untested on the new
  box; off-site (object storage) backups; fix the PC backup task's abnormal end; remove the test database `cc_qa_lms` and
  the course worktrees.
