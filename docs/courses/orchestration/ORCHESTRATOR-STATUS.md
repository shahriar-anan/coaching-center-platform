# Online courses: orchestrator status and resume guide

Read this first if you are a new orchestrator session. Last updated 29 Nov 2026 (review after the halt).

## Where things stand

| Phase | State |
|---|---|
| Stage U (UI on sample data) | Committed on `lms/integration` (`d02c616`). Shahriar clicked through the student side; class page and routine redesigned on 25 Nov. |
| Orchestration plan | Written and reviewed 25 Nov; committed with stage U on `lms/integration` (`d02c616`). Agents run on **Haiku** (Shahriar, 25 Nov). |
| Phase 1 (F) | **Done.** Merged (`a18f8723`); gate 1 passed 25 Nov (API 1306 tests, web 2197). |
| Phase 2 (S, P, M, C, W) | **Merged** (S `1dff4be9`, P and C `001cc48a`, M `ea67ff44`, W `ca85a29d`). Every agent branch is fully contained in `lms/integration` (0 commits ahead). **Gate 2 not passed** (see below). |
| Phase 3 (integration) | Not started. Revised order below (29 Nov). |

## Halt review (29 Nov 2026)

The session stopped on 28 Nov at 04:16, right after starting gate 2. Found on 29 Nov:

- **Gate 2 API full run did finish** (28 Nov 04:16 to 04:32, on `ca85a29d`, reused database): 1523 tests, **7 failures in 2 classes**:
  - `LmsReminderJobIT` (6 errors): the context fails to load. The test's `@Primary RecordingNotices` and C's `@Primary LmsNoticeWriter`
    are both primary once C and M are merged. A test-only fix (for example `@MockitoBean LmsNotices` or `@MockitoSpyBean`).
  - `LmsFinanceIT` (1 failure): expected 1000, got 29840. The test sums **all** `lms_payments` in the period, so other money ITs in
    the same run add to it. It fails on a fresh database too; scope the assertion to the test's own course or compare before and after.
- **Gate 2 web side** (full vitest, lint, typecheck, build): no record that it ran. Run it.
- **Live is ahead of this branch.** Accounting went live 28 Nov 03:58 (`ca7f97ae`, Flyway **107.2**) on `demo/client-review`, on the new
  box `symam-vps` (72.62.69.214). `demo/client-review` has 33 commits not in `lms/integration`. A trial merge gives **11 conflicts**:
  `Permissions`, `ErrorCode`, `FinanceService`, `AuditLogIT`, `staff-nav.ts`, finance entries page and theme, payment-records page,
  `i18n/messages/index.ts`, `lib/api/exam/finance.ts`, `lib/api/exam/payment-records.ts`. Most are two lists that both grew.
  `FinanceService`: accounting moved offline instructor pay onto `acc_entries` and added `ACCOUNTS_EXPENSE/INCOME`; keep both sets of
  sources and add `COURSE_REFUNDS` to the new `direction()`. Accounting also rewrote `PaymentRecordService` (-82 lines) and removed
  `OfflineInstructorPay*`, so the course kind in Payment records must be built **after** this merge.
- **Migrations:** live is at 107.2; the course migrations are V108, V111, V112 (V109 and V110 unused), so they apply in order on live.
  `cc_test_lms_int` already ran V108 without V107_1/V107_2: after the merge, every gate run uses `-ResetDb`.

## Launch steps (phase 1)

1. Commit stage U and this folder; create `lms/integration` from that commit.
2. `git worktree add F:\cc-wt\lms-f -b lms/f-foundation lms/integration`; copy `api\.env`.
3. Launch F (prompts.md). When F reports: review, merge into `lms/integration`, run gate 1 (README section 5), log it here.
4. Then worktrees and launches for S, P, M, C, W in one go.

## Merging an agent

1. Read its report and last progress note.
2. `git diff --stat lms/integration..lms/<branch>`: files outside its ownership; contract changes; deleted or weakened assertions;
   changes to exam order behaviour (M).
3. On the main checkout, branch `lms/integration`: `git merge --no-ff lms/<branch>`. In `AuditLogIT`, keep every `// LMS-<agent>` block.
4. API full suite: `powershell -NoProfile -File docs\courses\orchestration\tools\lms-mvn.ps1 -Agent INT -Full` (background).
5. Log the result below.

## Phase 3 (integration, orchestrator), revised 29 Nov

Each step ends at its check; wait for Shahriar's go between steps 3.1, 3.3 and 3.5.

**3.1 Catch up with live.** On `lms/integration`: `git merge --no-ff demo/client-review`. Resolve the 11 conflicts by keeping both
sides (halt review above). In `AuditLogIT` keep the accounting routes and every `// LMS-<agent>` block. Check: compiles; web typecheck.

**3.2 Fix gate 2.** The two test fixes above (`LmsReminderJobIT`, `LmsFinanceIT`), then gate 2 again: API
`lms-mvn.ps1 -Agent INT -Full -ResetDb`; web full vitest, lint, typecheck, `npm run build`. Answer W3's question on the pdf-viewer
test (is it red on `lms/integration` before W too).

**3.3 Close the open API and web gaps** with agents **S4, M4, C4, W4 in parallel**, then **W5** for 3.4 (Shahriar, 29 Nov: multi-agent
as planned). Slices, ownership and order: [phase3.md](phase3.md); new shapes: contracts.md section 9; launch lines: prompts.md.
G6's name source is `admin_profiles.full_name` (live Payment records already uses it).

| # | Gap | Owner | Needed for release |
|---|---|---|---|
| G1 | Payment records `COURSE` kind (rows, kinds, apply, permission), on the accounting version of `PaymentRecordService` | API | Yes (plan 7: office payments editable) |
| G2 | Finance labels for `COURSE_PAYMENTS`, `COURSE_REFUNDS` (en, bn) | Web | Yes |
| G3 | Route for one student's course enrolments, for the Courses section on `/staff/students/[id]` | API + web | Yes (D19) |
| G4 | `course` block in `StudentInboxService.NoticeView` (course id, titles, item id) so course notices link | API + web | Yes |
| G5 | Instructor file access only for own courses (S gap) | API | Yes |
| G6 | `recordedBy` on course payments is null: show the staff name the way Payment records does today, or the role | API | Decide (Q2) |
| G7 | Web error keys listed in S's report | Web | Yes |

**3.4 Real API.** Delete `web/src/lib/api/lms/preview/`, the preview bar and `lmsPreview` (keep the release-build refusal), so
`lmsRequest` always calls the API. Start the dev API with `COURSES_ENABLED=true` (dev-server note: sample DB, `SEED_DEV=false`) and the
web with `NEXT_PUBLIC_COURSES=1` on port 3000; build one course by hand through the staff pages; SSLCommerz sandbox runs of plan
stage 4's gate (full, instalment, late part locks and unlocks, balance, exam grant follows).

**3.5 Gate 3.** API full (`-ResetDb`), web full, lint, typecheck, build; Shahriar's browser check of every course screen. Update
`docs/exam-site/current-api.md` and the plan's build log.

**Release (phase 4)** only on Shahriar's go, by plan section 16. Before it: Brevo accepts the new box's IP (it refused it on 26 Nov),
the client confirms the YouTube channel (embedding on, not monetised), and `demo/client-review` has nothing newer than what 3.1 merged.

### Questions for Shahriar: answered 29 Nov, all as recommended (phase3.md section 3)

- Q1. Material PDFs with "downloadable" off: P serves the file inline to anyone who may open the item; only the Download button
  hides. Enough, or should the server refuse a download? (Recommendation: enough; the viewer already watermarks.)
- Q2. Staff name on course payments (G6): name, or role only? (Recommendation: name, as Payment records.)
- Q3. Overdue reminders: one notice per part, once (built). A weekly repeat is not built. (Recommendation: keep once for v1.)
- Q4. Exam picker in the course editor caps at 100 exams per kind. Live had 166 exams on 25 Nov, so a kind can pass 100. (Recommendation: add a search box.)

## Review (25 Nov, before launch)

Checked the plan for parallel safety:
- Every file has one owner; shared files are only `AuditLogIT` (blocks per agent) and the F interfaces.
- Cross-area triggers go through `LmsNotices` (C) and `LmsExamGrants` (M), with do-nothing defaults from F, so S, P, M and C build and
  test without each other.
- One migration (V108) holds every table and constraint change; V109 to V112 are reserved, so numbers cannot clash.
- Tests per agent use their own database (`cc_test_lms_<x>`), at most two runs at once; full runs are exclusive.
- Decisions made for the build (recorded in contracts.md): UUID ids from the web; drafts stored as JSONB with an `lms_items` index;
  own tables for course reviews, favourites and announcements; refusals as 409 `LMS_REFUSED` with an i18n key.
- Known risk: M changes `SslCommerzGateway` and exam grant code that real exam payments use. Its spec requires every exam order test
  to stay green; review M's diff of `exams/` line by line before merging.

## Log

- 30 Nov: re-check done (38 of 44 fixed at first; the rest fixed or explained). Final web 2374 tests, build with courses off and on. Rehearsals G4 and G5 pass. Report `browser-check/report.md`: code ready; release waits on G6 to G9 of `../release-plan.md`. Test site left running on `cc_qa_lms`.
- 30 Nov: triage approved (D1 to D7 as recommended). Fixes committed (`fd23f544`, `56449529` and test commits). Gate 3: API full on a rebuilt database 1670 tests, 2 test-only failures fixed and rerun green; web 349 files, 2374 tests, typecheck, lint 7 old errors, production build with courses on. Not changed on purpose: B3-04, B3-08 (iPhone only), B5-06 (hint says it), and the later list. Browser re-check running (`browser-check/recheck.md`).
- 30 Nov: **browser check B1 to B10 complete**: 75 findings (`browser-check/findings-B*.md`), B10 passed. B3-06/09/11/13 fixed on the way (`af1f355f`). Triage in `browser-check/triage.md`: 2 blockers, bugs to fix without questions, 7 decisions (D1 to D7) for Shahriar. Check servers (API 8092 jar, web 3000, courses on, `cc_qa_lms`) left running for the re-check; restart them with `F:lms-browser-check	oolsservers.ps1 -Courses 1`.
- 30 Nov: Shahriar gave the go for the browser check. B0 done: `cc_qa_lms` restored from the pre-courses sample dump, all 5 migrations applied; API jar on 8092 and web on 3000 (pids in `F:lms-browser-check
otespids.json`); helper `tools/bc.mjs` proved with all 12 roles. Stage agents run one at a time.
- 30 Nov: **code review before the browser check** (Shahriar). Fixed in `1d343bf4`, each with a test: instalments of an archived course could not be paid online; course exam grants kept the old end after an extension and were never restored after an access end; exam items added after enrolment were never granted (now on every sync, and on publish for enrolled students); office payments were accepted on a revoked enrolment; voiding a refunded payment could leave a negative paid total; a free course could not be taken again after its access ended, and a double click could hit the one-enrolment rule; options without an id were accepted. 105 tests in 13 affected API classes pass; course web tests 77 pass. Browser check still waiting for Shahriar's go.
- 30 Nov: office course payments now need a reference, as offline fees do (Shahriar; `62d6e962`; 37 affected API tests and 77 course web tests pass). Browser check planned in `browser-check.md`: B0 set-up and helper by the orchestrator; B1 to B8 one Haiku agent each, check and report only; B9 switch off; B10 production migration rehearsal; then triage, fixes with tests, re-check, gate 3. **Waiting for Shahriar's go.**
- 30 Nov: **3.4, API part done.** Dev API (8092, `coaching_center_sample`, `COURSES_ENABLED=true`) applied the 5 new migrations (backup first: `F:cc-releasesdev-db-backupscoaching_center_sample-before-courses-20261130.dump`); web on 3000 with `NEXT_PUBLIC_COURSES=1`. A scripted walkthrough (author, stage, publish, public pages, free class, sandbox order started, grant with an overdue part, lock, office payment unlock, receipt, review, Payment records correction, Finance, notices, refund) ended with 0 problems; it left several `Walkthrough course` rows in the sample database. Not done: completing sandbox payments in a browser (full, instalment, balance), exam grant check live, browser check of the screens. Open: a course office payment may be saved without a reference, but correcting it requires one.
- 30 Nov: **W5 merged** (`c2b238bb`): preview store removed. Review fixes: the staff payment list sent `student` as a name string (now an object) and instructor photos were never sent (`39786a7e`). Merged web: 348 files, 2372 tests, typecheck, lint 7 old errors, Turbopack build with courses on. Affected API tests pass; no full API run since 3.3m (that is gate 3). Plan items cover upload, enrol-page card, quick search, link previews and watch report exist (W5, not browser-checked). 3.4 started.
- 30 Nov: **3.3m passed.** API full on a rebuilt database 1653 tests, 0 failures (about 21 minutes); web 347 files, 2363 tests, typecheck clean, lint 7 old errors. Staff name removed from the student views (Shahriar), 28 affected API tests and the course web tests pass. Test schedule from here (Shahriar, 30 Nov): affected classes per fix or slice, web tests only for W5, **one** more full API run, at gate 3.
- 30 Nov: **3.3 agents merged** (S4, C4, M4, W4; Haiku 5.5). Review fixes by the orchestrator: S4 had left an empty SQL escape in the exam search and the picker capped both kinds together (`a00eaa57`); M4 had added a no-self-decision rule to all payment corrections (removed, live behaviour kept) and a course correction could go below the refunded sum (guarded) (`5f1d0953`). 3.3m full runs started.
- Open after 3.3: with courses off, Payment records and Finance still offer the course kind and sources (hide in W5); voiding a payment after a refund can leave a negative paid sum (older code); course refunds are not rows in Payment records; course notices sit under the Exams tab.
- 30 Nov: **gate 2 passed.** API full on a rebuilt database: 1638 tests, 2 failures, both `LmsReminderJobIT` seeing other tests' enrolments; the test now counts only its own and passes on the same used database (not followed by a second full run; 3.3m runs it). Web: 346 files, 2352 tests (pdf-viewer test green, W3's question closed); lint 7 old errors; build first failed on `/my-courses` (no Suspense around `RequireStudent`), fixed, then build, typecheck and `tests/lms` clean. 3.3 launched.
- 29 Nov: **3.1 done** (`02a5e8e2`): live merged, 11 conflicts kept both sides (courses use Finance colour 9; Payment records kinds are ONLINE, DIRECT, FEE, COURSE, STAFF; web source is still `COURSES` until W4). API test-compile and web typecheck clean (stale `.next/types` aside). 3.2: both test fixes pass on a fresh database; lint 7 known old errors only; full API and web runs started.
- 29 Nov: execution go. Phase 3 agents run on **Haiku 5.5, high effort** (Shahriar); orchestrator on Sonnet.
- 29 Nov: halt review. Gate 2 API result read from the surefire reports (7 failures in 2 classes, causes above). Live found at
  Flyway 107.2 with accounting; phase 3 reordered to merge `demo/client-review` first; gaps G1 to G7 and questions Q1 to Q4 listed.
- 29 Nov: Shahriar approved the revised plan and Q1 to Q4 as recommended, multi-agent execution. Kit checked: six worktrees clean with
  `api\.env`, web junction in place, `cc_test_lms_*` databases present (need `-ResetDb`), runner unchanged. Route check: every web
  course route has an API route except G3 and the preview-only `?simulate=`. Phase 3 agent slices written (`phase3.md`, contracts 9).
- 28 Nov: phase 2 merged. Orchestrator fixes on integration: AuditLogIT joins (`20d453c4`), P routes (`ffda0949`), M3 routes (`328b34d1`); security for public course pages and course callbacks, public files behind the switch, `LmsPublicAccessIT` (`f90cbc46`). A full run on a reused database after P and C had 6 failures; 5 were leftover data (pass on a fresh database), 1 was the missing P audit block. Agents hit the 5-hour limit on 25 Nov and were resumed.
- **Before any course release:** merge `demo/client-review` (accounting, V107_1 and V107_2, Flyway 107.2, live 28 Nov) into `lms/integration`. M changed `FinanceService` too, so expect a conflict there.
- Open for phase 3: payment-records COURSE kind (M3 not built), staff names on course payments (null), per-student enrolments route for the staff student page (W asked), course notice links in the student inbox (C asked), instructor file access narrowed to own courses (S gap), BUNNY not built (later), web error keys from S's report.

- 25 Nov: orchestration plan written and reviewed.
- 25 Nov: gate 1 API: full suite 1306 tests, 1 failure (StaffAssignmentWatcherIT, a reused-database row count); rerun alone on a fresh database: 3 of 3 pass. Gate 1 passes. Stale `.heavy.lock` from F's interrupted run removed.
- 25 Nov: F merged. Production check: `exam_modules` has 0 rows (no ENROLLED_ONLY module loses access). Web gate 1: two stale tests updated, course lint fixed (`386f5275`); 7 old lint errors remain in files this build does not touch.
