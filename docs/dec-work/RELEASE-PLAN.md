# December release plan (6 parts, API and website, no migration)

Written 4 Dec 2026 (Friday, 04:10 Dhaka). **Plan only. Nothing here has been done, and nothing starts without Shahriar's go.** Modelled on
[the 2 Dec release plan](../exam-site/plans/accounting-delete-english-release-plan.md). What was built is in [PLAN.md](PLAN.md); how it was
tested is in [ORCHESTRATOR-STATUS.md](ORCHESTRATOR-STATUS.md) and [BROWSER-CHECK-REPORT.md](BROWSER-CHECK-REPORT.md).

## 1. What ships

| Part | Change | API | Website |
|---|---|---|---|
| 4 | Course video no longer goes black after the first progress report; watch progress counts again | | yes |
| 6 | "Our courses" section on the landing page, after the packages | | yes |
| 5 | Phone optional: no phone page after Google sign-in, exams start without one, asked only at payment (exam, package, bundle, course) and saved; email register form optional; video strip shows the student code when there is no phone | yes | yes |
| 3 | Leaderboard CSV download for Master Admin and System Admin (`GET /api/v1/live-exams/{id}/leaderboard.csv`, audited) | yes | yes |
| 1 | Offline routine: Instructor column optional, Word (.docx) accepted (drawn as a PDF), PDF reader gives each date to the rows inside its table-rule block, upload dialog says why a file was refused | yes (new library Apache POI) | yes |
| 2 | Pending exam mail older than 30 minutes is dropped (SKIPPED) and never sent late; a quota, login or IP refusal stops the round | yes | |

- **No migration** (Flyway stays 112), **no env change** needed: the one new setting `app.exam-mail.max-age-minutes` defaults to 30
  (`EXAM_MAIL_MAX_AGE_MINUTES` can override it, not set).
- **Code:** `dec/integration` is 54 commits ahead of `demo/client-review` (`7bebda28`); 57 source files changed under `api/src/main` and `web/src`.
- **Order matters: API first, then website.** The new website sends a `phone` with payments and shows the Download button; the old API
  ignores the phone and would still refuse a phoneless student, and has no CSV route. (The new API with the old website is safe.)

## 2. Live state (read only, 4 Dec 04:03 Dhaka)

Jar `dc604358…` (= `F:\cc-releases\api-26c2cc79.jar`), web build `bP2zKT_kGr51wXk4DhkW4`, Flyway 112 with 0 failed, `coaching-api`,
`coaching-web`, nginx and postgres active, disk 14% used (83 GB free), RAM 7.9 GB with 4.6 GB available (the API uses 2.5 GB), 0 sittings in
progress, 0 orders in 30 minutes, 1 API error in 24 h (a client disconnect, harmless), 0 5xx. Mail: 88 refusals "525 Unauthorized IP" in
24 h (Brevo still blocks the VPS); `exam_outbound_mail` has 0 PENDING (39 FAILED, 1,687 SENT, 1 SKIPPED). 12 students have no phone.
4 published courses (all free, 2 enrolments), 5 active offline batches. **Next live exam: Exam-07, 5 Dec 12:01 Dhaka.** Previous release
artefacts for rollback are in `F:\cc-releases\` (`api-26c2cc79.jar`, `web-26c2cc79.tgz`) and on the box (`/opt/coaching-api/api.jar.before-*`,
`/opt/coaching-web.before-*`).

## 3. Decisions needed from Shahriar before go

1. **Window.** Must be finished and checked well before Exam-07 (5 Dec 12:01). Proposal: any time up to about 09:00 on 5 Dec; the quietest is
   02:00 to 03:00 Dhaka (as on 2 Dec). The API restart is under a minute; an exam answer or payment return in that minute fails and is retried.
2. **Brevo.** Add the VPS IP (72.62.69.214) under Brevo > Security > Authorised IPs **before** the release (recommended), so the mail rules start
   on a working mail path. Until it is added: every mail is refused, and with this release a refused mail is dropped for good after 30 minutes
   (before, it ended FAILED after three tries; either way it is not sent). Nothing is lost that is not already being lost. After he adds it, the
   agent confirms from the log that the 525 lines stop (or a password-reset to his own account sends).
3. **The landing page will show the 4 published courses** to every visitor as soon as the website is live (all free: Specific Relief Act,
   Limitation Act, Laws relating to Property, Constitution/GCA/Interpretation). If any should not be public yet, unpublish it first.
4. **Branch flow.** Merge `dec/integration` into `demo/client-review` in the main checkout (merge commit, history kept), build from that commit,
   push on his go (as on 2 Dec).
5. **Separate, after the release, his word:** correct "Constitution, Lecture-08" from 11 Nov to 13 Nov in the 4 production batches that carry the
   old PDF reading (4 class-date edits, section 8); upload the December routine on the real batch; drop the scratch database and worktrees.

## 4. Two gates

- **Gate 1, "go to prepare" (no effect on production):** merge locally into `demo/client-review`, build the jar and the website package,
  record SHA-256s, dry-run the website deploy, write the release record draft. Report back; nothing is pushed or uploaded.
- **Gate 2, "go to deploy":** backups, API, then website, checks, push, release record.

## 5. Gate 1: prepare (main checkout `F:\coaching-center-platform`)

1. `git status` clean on `demo/client-review` at `7bebda28`. First commit the one test file still untracked on `dec/integration`
   (`OfflineRoutineReaderTest`) and re-read `git log --oneline demo/client-review..dec/integration` once.
2. `git merge --no-ff dec/integration` (expect no conflicts: `demo/client-review` has not moved since the branch point). Note the release SHA.
3. `api\mvnw.cmd -q clean package -DskipTests` (`clean` matters). Copy to `F:\cc-releases\api-<sha>.jar`; SHA-256; list the jar's migrations:
   they must end at V112 and add nothing; check the jar contains `poi-ooxml`. Compile-only: no tests are run for the build.
4. Website, **Git Bash**: `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>.tgz`
   (`COURSES=1` or Courses vanish from the live menu; `OFFLINE_ADMISSION=1` or the admission section vanishes, the 22 Nov incident; the script
   checks the API base is empty and refuses `NEXT_PUBLIC_LMS_PREVIEW`). Check the chunks, as on earlier releases.
5. `powershell -NoProfile -File web\scripts\deploy-web.ps1 -Package F:\cc-releases\web-<sha>.tgz -DryRun`; read the result.
6. Draft the release record (section 10). Report: SHA, both SHA-256s, jar migrations, dry-run result.

## 6. Gate 2: release (box `exam-kvm` = 72.62.69.214; remote scripts from a file: `cmd /c "ssh exam-kvm bash -s < script.sh"`, Windows OpenSSH only)

**Step 0, re-check the live state (read only).** Live jar SHA-256 still `dc604358…`, web build still `bP2zKT_kGr51wXk4DhkW4`, Flyway 112, services
active, disk and RAM, errors 0 or only client disconnects, nobody released since. If anything differs, stop and report.

**A1. Pre-checks (T minus 30 minutes).** Sittings in progress and payments started in the last 15 minutes (information, not a stop).
`docs/exam-site/deploy/live-payment-preflight.sh` with `MODE=live`: 0 failed. **Baselines:** Flyway version, user counts (and users without a
phone: 12), exam grants by source, paid exam orders and their sum, course orders, offline fee payments and sum, accounting entries by kind and
status with sums, `exam_outbound_mail` counts by status (0 PENDING), offline routines and classes counts, audit rows for
`LIVE_EXAM_LEADERBOARD_EXPORTED` (0), Finance summary for the year.

**A2. Backups (stamp `YYYYMMDD-HHMMSS`).** On the box: `pg_dump -Fc coaching` to `/var/backups/coaching/coaching-pre-dec-<stamp>.dump`, check with
`pg_restore --list`; copy `/etc/coaching-api.env` and `/opt/coaching-api/api.jar` with the stamp suffix. Pull the dump and env to
`F:\cc-releases\backup-pre-dec-<stamp>\` and check SHA-256. Files are not touched by this release.

**A3. API first, then website.**
1. Upload the jar to `/opt/coaching-api/api.jar.new`, check SHA-256, owner `deploy:deploy`, mode 640.
2. `systemctl stop coaching-api`; move `api.jar.new` over `api.jar`; `systemctl start coaching-api`.
3. Wait for `Started`; expect "validated 112 migrations", none applied, Flyway 112, no `ERROR`, memory settled (the jar is larger by the POI library).
4. A few minutes later: `deploy-web.ps1 -Package <web-<sha>.tgz>` (checks the bundle, swaps, health-checks, rolls itself back if unhealthy).
   Expected downtime: under a minute for the API, seconds for the website.

## 7. Checks after

**Agent, no sign-in:**
- `https://symamlaw.com` and `https://admin.symamlaw.com` 200 and `<html lang="en">` on both; `/courses`, `/exams`, `/admission`, admin login 200.
- The public course list API answers with the 4 courses (the landing section's data); the landing HTML still has "Our packages".
- `GET /api/v1/live-exams/<id>/leaderboard.csv` answers **401** without a sign-in (the route is live, and protected); Accounting, Finance and
  Payment records routes still 401; PDF worker file unchanged (1,321,391 bytes).
- Jar on the box matches the SHA-256 built; Flyway 112; every baseline of A1 identical; preflight 0 failed; 0 API errors, 0 web errors, 0 5xx.
- Log: after the first 5-minute mail scan there is no `exam mail expired`/`stopped` line unless mail was queued; no address in any mail line.

**Shahriar, signed in (a private window; desktop and phone):**
1. The landing page shows "Our courses" after the packages; the cards open the courses; Bangla reads right.
2. **A course video plays past one minute without going black** (the one thing headless testing could not show on a real screen).
3. Master Admin: the leaderboard of an MCQ exam and of a written exam shows **Download (CSV)**; the file opens in Excel with readable Bangla. An
   instructor sees no button.
4. Routine: on the real batch, upload the December **PDF** (preview: 27 rows, no instructors, "Penal Code Lecture-10" on 19 December, one
   warning for the 30 Dec Exam row) and, if he likes, the **Word** file; the picker lists both types. Confirm only when the dates look right.
5. Phone: register a new test student with email and no phone; start a free exam; open a payment sheet: it asks for the mobile number. The
   planned **10 BDT live payment test** can double as this check (a phoneless test account pays 10 BDT; the number is saved; the second payment
   does not ask).
6. Google sign-in with an account that has never signed in: straight to the home page, no phone page; a dismissible optional reminder.

**Agent afterwards, read only:** the audit rows `LIVE_EXAM_LEADERBOARD_EXPORTED` for his downloads (ids only); the saved phone on the test
account; `exam_outbound_mail` by status; the mail log lines; no new errors for 30 minutes.

## 8. After the release (his word on each)

- **November class dates:** "Constitution, Lecture-08" is on 11 Nov (09:00) instead of 13 Nov in the 20th BJS Foundation Batch, the Bar Council
  batch and the two "Anan Test" batches; each is still Scheduled with no result sheet. Fix by editing the class date in each batch's Classes tab.
- Stop the scratch servers (3000, 8092), drop `coaching_center_dec`, remove the `F:\cc-wt\dec-*` worktrees (their `api\.env` copies hold secrets),
  keep `F:\cc-releases\`.
- Release record in `docs/exam-site/reports/client-review-deploy.md`, a "Release record" commit, push.

## 9. Rollback (no schema change, so the old jar runs on the same data)

| Situation | Action |
|---|---|
| Website unhealthy at deploy | `deploy-web.ps1` rolls itself back |
| API fails to start | Stop `coaching-api`, copy `api.jar.before-dec-<stamp>` over `api.jar`, start it |
| Both, after the fact | API as above; website `deploy-web.ps1 -Package F:\cc-releases\web-26c2cc79.tgz`, or put `/opt/coaching-web.before-<stamp>` back |
| Course video or landing only | Website alone (parts 4 and 6 are website-only) |

What a rollback leaves behind: a phone saved at payment stays on the account (harmless); a student who registered without a phone **cannot
start an exam on the old code until they add one** (the old rule); routines uploaded stay (a Word upload is stored as a PDF); the CSV route
disappears together with the button. Roll the API and the website back **together** for parts 5 and 3.

## 10. Honest record of the tests (for the release record)

Full API suite on a fresh database, round 1: 1,703 run, 2 failures (my wrong expectation in two new routine tests, fixed). Round 2: 1,703 run,
1 failure: `LmsNoticesIT` (a test that raced two clocks by 2.7 ms; reproduced, fixed in the test, 12 of 12 after; not product code). A third
full run was not made (Shahriar's call). After that the PDF reader was changed (rule-line blocks): the five classes that use the reader were
re-run (routine IT 16, class IT 6, matcher 3, Word unit 6, reader unit 1: all pass), and the old and new reader were compared on the five real
routine PDFs (only the two expected dates differ). Website: full suite 358 files, 2,408 tests, all pass; type check clean; lint 3 errors (the
same three files as 28 Nov, unchanged); webpack build passes. Browser check: [BROWSER-CHECK-REPORT.md](BROWSER-CHECK-REPORT.md).

## 11. Watch-list (what could still go wrong)

- **Payment with a phone (part 5):** the only change on a money path. The sandbox gateway hand-off was proven for exam and course checkout, the
  live payment is Shahriar's step 5. If a payment fails to start, roll back both.
- **Mail (part 2):** harmless while Brevo blocks the IP, and the first thing that matters once it does not. Watch the log for
  `exam mail stopped reason=…` after the IP is added.
- **Word upload memory:** a 20 MB .docx is read in memory by the POI library; the box has 4.6 GB available. Watch memory after the first upload.
- **A routine PDF with an unseen layout:** always read the preview dates before confirming (the preview can be edited).
- **Build flags:** `COURSES=1` and `OFFLINE_ADMISSION=1` (a build without either hides a whole section on the live site).
