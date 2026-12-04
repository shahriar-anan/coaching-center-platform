# Course subcategories + admin result exports: merge and test plan

Written 5 Dec 2026. This is a plan only: nothing in it starts without Shahriar's go (see "Gates" at the end).

## 1. What is being merged

| | Course subcategories | Admin result lists and downloads |
|---|---|---|
| Branch | `feat/course-subcategories` | `feat/admin-result-exports` |
| Where | worktree `F:\cc-wt\course-subcats` | main checkout `F:\coaching-center-platform` |
| State | committed `65d5cd9f` (33 files), local only | **not committed**: 9 modified + 6 new files in the working tree; the branch itself still points at `c0126a0f` |
| Base | `c0126a0f` (`demo/client-review`, live line) | `c0126a0f` |
| Migration | **V113** `lms_category_parent` (nullable `parent_id`) | none |
| Plan | `docs/courses/course-subcategories-plan.md` (in the worktree) | only in the 4 Dec session; summarised in section 5.2 below |

**What it does**
- **Courses:** course categories nest at any depth. `/courses` becomes a door with search and category cards; `/courses/c/[id]` has breadcrumbs, subcategory cards, All / Free / Enrolled tabs and an "include subcategories" switch (off by default). Empty categories show "Coming soon". The staff categories screen becomes a tree with a parent picker.
- **Exports:** the staff leaderboard page gives Master Admin and System Admin four tabs: Live board (ranked, every live participant with Pass/Fail), Retaken, Passed and Failed (unranked). Each tab downloads as CSV or PDF; the PDF embeds a Bengali font. Instructors keep the old merit list with no download. The student leaderboard is unchanged.

**Overlap check (done 5 Dec):** the two changes share **no files**. Neither adds a new route the other's tests pin, and the export work already added its three endpoints to `AuditLogIT`. The course branch changes only query parameters and the `PUT /staff/lms/categories/{id}` body (now read as raw JSON so "no parent sent" and "make top level" differ). So the merge should be clean. The risk is in behaviour, not in conflicts.

## 2. What has been tested, and the gaps

| | Course subcategories | Admin exports |
|---|---|---|
| API tests | whole LMS package, 297 pass (private Postgres, port 55432) | scoped set 27 pass on `cc_export_it`: `ResultExportIT` 6, `LeaderboardCsvIT` 5, `LeaderboardPositionIT` 5, `ExamResultsIT` 4, `AuditLogIT` 3, `LiveExamResultPdfTest` 4 |
| Web tests | LMS 106 pass; full suite pass (after the PDF-asset copy step) | full suite pass, 358 files / 2,410 tests |
| tsc / lint | pass (one old warning) | pass on changed files |
| **Full API suite** | **not run** | **not run** |
| **OpenAPI type check** (`npm run check:openapi`) | **not run** (the category update body type changed) | not run |
| **Production web build** | **not run** | **not run** |
| **Browser check** | **not run** | **not run** (only curl on a 3-student test exam) |
| Known thin spots | V113 never ran on a copy of real data | Retaken view has no test with real retake data; PDF from real data never opened by eye; Bangla name only checked on a synthetic PDF |

The browser check is the main gap for both. Sections 6 and 7 cover it.

## 3. Step 0: merge into a new test branch (needs go)

1. **Commit the export work** on `feat/admin-result-exports` in the main checkout: the 9 modified files and the 6 untracked paths in `git status`, including `api/src/main/resources/fonts/` (`NotoSansBengali.ttf`, `OFL.txt`). Do not add `docs/merge-test/` to that commit.
2. **Tidy the course worktree:** `web/public/pdf.worker.min.mjs` shows as modified, but it is a line-ending-only change from the asset-copy script. Run `git checkout -- web/public/pdf.worker.min.mjs` there.
3. **New worktree and branch** from the live line:
   `git worktree add -b test/courses-exports F:\cc-wt\merge-test c0126a0f`
4. In `F:\cc-wt\merge-test`: `git merge --no-ff feat/course-subcategories`, then `git merge --no-ff feat/admin-result-exports`. If either merge conflicts, **stop and report**: the overlap check says it should not.
5. Copy this plan into `docs/merge-test/` on the test branch and commit it there.
6. Install the web packages in the new worktree (`npm ci` in `web\`), and run `node scripts/copy-pdfjs-assets.mjs` once. A fresh worktree fails the PDF-worker test without that step (seen 5 Dec). Afterwards revert `web/public/pdf.worker.min.mjs` again if it shows as modified.

`demo/client-review`, `main` and both feature branches are never written to by any later step. All fixes found while testing go onto `test/courses-exports`.

## 4. Step 1: static checks (in the merge worktree)

| Check | Command | Pass means |
|---|---|---|
| API compile, main + tests | `api\mvnw.cmd -q -o test-compile` | no errors |
| Web types | `npx tsc --noEmit` in `web\` | no errors |
| Web lint | `npx eslint` on the files changed by both branches | no errors; the one known `CalendarDays` warning is old |
| **Production build** | Git Bash, in `web\`: `NEXT_PUBLIC_API_BASE_URL= OFFLINE_ADMISSION=1 NEXT_PUBLIC_OFFLINE_ADMISSION=1 NEXT_PUBLIC_COURSES=1 npx next build` | build succeeds; the new routes `/courses/c/[categoryId]` and the staff leaderboard page are listed; no build-only errors (server/client boundary, missing `Suspense` around `useSearchParams`) |

The production build has never run for either branch. Some Next.js errors show only there, so it goes first.

## 5. Step 2: automated suites

### 5.1 Databases
- **Integration tests:** a new empty database `cc_merge_it` on the local Postgres 17 (port 5432, `.env` login, password never printed). Do not reuse `cc_export_it`: the dev API from the 4 Dec session is still running against it.
- **Never** point a test run at `coaching_center_sample`, `coaching_center_dev` or `coaching_center_dec`.

### 5.2 Order
1. **Scoped re-run on the merged code** (fast signal, about 5 minutes):
   - API: `ResultExportIT`, `LeaderboardCsvIT`, `LeaderboardPositionIT`, `ExamResultsIT`, `AuditLogIT`, `LiveExamResultPdfTest`, plus the whole LMS package by path (`**/lms/**`; filtering by class name matched only 5 classes last time, so check the class count is about 40).
   - Web: `web/tests/lms/`, `web/tests/dec-d/`, `web/tests/s1-a/leaderboard-percent.test.tsx`, `web/tests/ws6b/audit-leaderboard-account.test.tsx`, `web/tests/student-results/leaderboard.test.tsx`.
2. **Full web suite** (`npx vitest run`, about 6 minutes). Expect about 358 + 3 new LMS files.
3. **Full API suite** on `cc_merge_it`. Neither branch has run it, V113 is new, and the release handles real money. This includes `OpenApiSnapshotIT`, which writes `api/target/openapi.json`.
4. **OpenAPI type check:** `OPENAPI_FILE=..\api\target\openapi.json npm run check:openapi` in `web\`. This catches a web type that no longer matches the API, in particular the category update body that is now raw JSON.

**Reading results:** always read `BUILD SUCCESS` / `BUILD FAILURE` and the test counts from the Maven log, never the background task's exit code. On 4 Dec that exit code said 0 for a failed run.

**On a failure:** find which branch it belongs to, fix it on `test/courses-exports` with a commit that names the feature, re-run that test class plus the scoped set, and note it in the report. If the fix touches shared code (security config, audit recorder, a repository, `McqAttemptSnapshot`), run the full API suite again.

## 6. Step 3: environment for the browser check

1. **Stop the servers still running from the 4 Dec export session.** The API on 8092 (pid 7080) points at `cc_export_it`, and the web on 3000 (pid 14280) serves the main checkout, so neither serves the merged code. Postgres on 5432 stays up.
2. **Scratch database:** `CREATE DATABASE coaching_center_merge TEMPLATE coaching_center_sample;` (needs no open connection to the sample). The sample itself is never started against. Starting the API runs **V113 on this copy**, which is the first time V113 meets realistic data.
3. **Test data, in `coaching_center_merge` only:**
   - Bangla names: set `full_name` for Student 1 to `রাকিব হাসান` and Student 3 to `সিয়াম আহমেদ`. The sample has no Bangla names (0 of 361 profiles).
   - Formula guard: give one more student a name starting with `=` (for example `=SUM(1)`).
   - Course tree: built through the staff screen in check C2, not by SQL.
4. **API on 8092** from `F:\cc-wt\merge-test\api` ([dev-server-start] memory): `SERVER_PORT=8092`, `DB_URL=jdbc:postgresql://localhost:5432/coaching_center_merge`, `SEED_DEV=false`, `COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`. Without the offline flag, the offline routes answered 404 last time. Check: `GET /api/v1/auth/session` with `X-Client-Type: web` gives 200.
5. **Web on 3000** (CORS allows only 3000): in `web\`, `NEXT_PUBLIC_COURSES=1 NEXT_PUBLIC_OFFLINE_ADMISSION=1 npx next dev --webpack -p 3000`. A worktree needs `--webpack`. A dev 404 on an existing route means: stop, delete `web\.next\dev`, start again.
6. **Accounts** (sample password `root1234`): `student1@example.com` (enrolled in courses?), `student3@example.com` (has a retake), `staff1@example.com` (System Admin), `instructor1@example.com` (exams 7, 12, 13), Master Admin from `api\.env`. Sign out between roles.
7. **Browser:** this session has no browser tool. As on 4 Dec, the checks are driven by **Playwright (`playwright-core` installed in the scratchpad) with the installed Chrome**, at two sizes: desktop 1366 × 768 and phone 390 × 844, in English and Bangla. Each check saves a screenshot. Downloads are saved and opened: each PDF page is turned into a PNG and looked at; each CSV is read as text and its bytes checked.
8. **Evidence:** `F:\cc-wt\merge-browser-evidence\` (outside the repo). Results go into `docs/merge-test/BROWSER-CHECK-REPORT.md` on the test branch, one line per check: pass/fail, evidence file, who ran it.

### Sample data this plan relies on (from `docs/exam-site/qa/seed-map.md` and a count on 5 Dec)
| Case | Exam |
|---|---|
| Finished MCQ with live results | exams 1 to 6 (BJS Preliminary) |
| Written, published pass + fail, failed-to-submit (S2), retake (S3) | exam 12 CrPC Written |
| Written, marked but **not released** (Awaiting) | exam 13 Penal Code Written |
| Written, awaiting marking | exam 14, 17 |
| **Upcoming** (no results yet) | exam 7 Civil Law Written |
| **Live now** (in progress) | exam 15 CPC Written |
| Retake rows | QA MCQ1 (1), Written QA1 (1), Bulk MCQ (copy) (1) |
| **Large, practice rule** | QA practice leaderboard (150 practice attempts) |
| Courses | 6 categories, 6 published courses, all top-level before V113 |

## 7. Step 4: the checks

Each check is **Do → Expect**. "Both languages" means run it in English, switch to Bangla, and check that the Bangla reads naturally with no raw keys. "Phone" means repeat at 390 px wide with nothing scrolling sideways.

### 7.1 Course subcategories (C)

**Migration and staff side (Master Admin, then System Admin)**
- **C1** After the API starts: `flyway_schema_history` has V113 with success; `lms_categories.parent_id` is null for all 6 rows. Staff categories screen: all 6 shown as top-level, order unchanged, course counts unchanged.
- **C2** Create `Law` → "New subcategory" `Bar exam` → under it `Written`. **Expect:** the tree shows three levels with indentation; reload keeps them.
- **C3** Edit `Law`: the parent picker **does not offer** `Law`, `Bar exam` or `Written`. Then call `PUT /staff/lms/categories/{Law}` with `parentId` = `Written` directly. **Expect:** refused (400), tree unchanged.
- **C4** Edit `Bar exam` with only a name change (no `parentId` sent). **Expect:** it stays under `Law`. Then set its parent to none. **Expect:** it becomes top-level. Put it back afterwards.
- **C5** Delete `Law` while it has children. **Expect:** refused, with a readable message in both languages. Delete a category that holds a course. **Expect:** refused. Delete an empty leaf. **Expect:** gone.
- **C6** Reorder arrows on two siblings under `Law`. **Expect:** only siblings move, the first arrow is disabled on the first child and the last on the last child, and the order holds after reload.
- **C7** Course editor, details tab: the category picker shows full paths ("Law › Bar exam › Written"). Move one published course into `Written` and publish. **Expect:** the publish change list shows the path. The staff courses list shows the path in its category column.
- **C8** Instructor: open the staff course and category screens. **Expect:** the same access as before this work (record what happens; compare with `demo/client-review` if unsure).

**Student side (signed in as student1, then signed out; both languages; desktop and phone)**
- **C9** `/courses`: a search box and **top-level** category cards with counts ("1 course", "3 courses", "2 subcategories"). `Law` counts its branch. An empty category shows "Coming soon". The old pill row is gone.
- **C10** Click `Law`: URL `/courses/c/<id>`, breadcrumbs Home › Courses › Law, a `Bar exam` card, and the course list. With the switch **off**, Law's own courses only (none: the empty message shows, not a blank page). Switch **on**: the course in `Written` appears.
- **C11** Go down to `Written`, then click each breadcrumb back up. Browser Back and Forward return to the same tab and switch state.
- **C12** Tabs All / Free / Enrolled: a free course appears under Free; student1's enrolled course under Enrolled; the tab is kept in the URL and survives reload. Signed out: record what the Enrolled tab does (hidden or empty, no error).
- **C13** Search on `/courses`: typing shows matching **course cards**; clearing brings the category cards back; a Bangla query works; a query with no match shows the empty message.
- **C14** Course page of the moved course: the breadcrumbs show Home › Courses › Law › Bar exam › Written › course, and each crumb opens. Buy a priced course from a category page: the payment sheet opens (stop at the gateway page). An enrolled course shows Continue.
- **C15** `/courses/c/<random uuid>` and the id of a category with only unpublished courses. **Expect:** a not-found or empty state, never a crash or a blank page.
- **C16** Regressions next to it: the landing page "Our courses" section still shows 4 newest cards and its "See all" goes to the new `/courses`; the home Courses door opens `/courses`; the exam doors `/mcq` and `/written` and an exam category page look and work as before.

### 7.2 Admin result lists and downloads (X)

**Master Admin first; then repeat X1, X4 and X8 as System Admin (`staff1`)**
- **X1** Staff leaderboard page of a finished MCQ exam (exam 1). **Expect:** four tabs, Live board selected; `?view=` changes in the URL on each tab; reload and Back keep the tab; the Rank column shows **only** on Live; Pass/Fail pills.
- **X2** Cross-check exam 12 against its staff Results page with the kind filter set to LIVE. **Expect:** Live board rows = live attempts; Passed + Failed + Awaiting + In progress = Live rows; names and scores match.
- **X3** Ranks on exam 1: highest score is rank 1. Where two scores tie they share a rank and the next rank skips. A tie may not exist in the sample, in which case record it as covered by `ResultExportIT` only.
- **X4** Retaken tab on exam 12 (S3), QA MCQ1 and Written QA1. **Expect:** rows with no rank; the extra columns show the student's original live score and Pass/Fail; a retake by a student with no live attempt shows blanks there.
- **X5** Exam 12, Student 2 (failed to submit). **Expect:** Fail, score 0, ranked last among final rows, and listed in Failed.
- **X6** Exam 13 (marked, not released). **Expect:** rows tagged "Awaiting result", score and tag blank, no rank, listed after the ranked rows; absent from Passed and Failed. Then release the result as staff and reload. **Expect:** now ranked, with Pass/Fail.
- **X7** Exam 15 (live now) and exam 7 (upcoming). **Expect:** exam 15 in-progress rows show "In progress" with no score; exam 7 shows the empty state and the "opens at" message. On **both**, the CSV and PDF buttons are **enabled**, and each download works with a "No results yet" line.
- **X8** **Downloads:** all 4 views × CSV and PDF on exam 1 (MCQ) and exam 12 (written), which makes 16 files.
  - File names: `<view>-<exam-slug>-<yyyy-mm-dd>`.
  - CSV: starts with the UTF-8 BOM; the header block (Exam, Type, View, Downloaded in Dhaka time); Rank column only for live; live-result columns only for retaken. Open one in Excel on this PC: the Bangla names display correctly.
  - PDF: opens in Chrome's viewer; landscape; title block; column header repeated on each page; "Page n of N"; PASS/FAIL as text; **`রাকিব হাসান` and `সিয়াম আহমেদ` shaped correctly** (check the conjunct in সিয়াম at 200% zoom); long names cut with "…", never overlapping the next column.
- **X9** QA practice leaderboard (150 attempts). **Expect:** each student's first attempt is on the Live board and the rest are under Retaken. The PDF runs to several pages with the header repeated, and downloads within a few seconds. The page table stays usable (no freeze).
- **X10** CSV with the `=SUM(1)` student. **Expect:** the cell is escaped (starts with `'`), so Excel shows text, not a formula.
- **X11** Staff audit page. **Expect:** one row per download, with view and format, the right actor and exam; opening a tab (the JSON read) adds no row.
- **X12** Download button: busy while the file is generated; a quick double click gives one file, not two; an API error (stop the API briefly) shows a message and re-enables the button.
- **X13** Instructor `instructor1` on exam 12 (assigned). **Expect:** the old merit list, no tabs and no download buttons. `GET /api/v1/live-exams/{12}/results-export?view=live` with the instructor's token gives **403**; on an exam they are not assigned to, the existing 403 (this was expected behaviour on 4 Dec).
- **X14** Student side unchanged: as student1 and student3, `/exam/<12>/leaderboard` and `/results` show exactly what `demo/client-review` shows (passed-only board, own position). Compare screenshots with the same pages served from `demo/client-review` if any doubt. `results-export` as a student gives **403**; signed out gives **401**; `view=foo` gives **400**; an unknown exam id gives **404**.
- **X15** Phone width and Bangla on the staff leaderboard page: the tabs wrap or scroll, the table scrolls inside its box, the buttons don't overlap the title, and the Bangla tab names read naturally.

### 7.3 Regression sweep (R)
Same as R1 to R6 in `docs/dec-work/BROWSER-CHECK.md`, run on the merged code:
- **R1:** the session survives a reload for Master Admin, System Admin, instructor and student. (An absolute API base logged admins out once.)
- **R2:** about 17 staff pages and 13 student pages open without an error box. This includes the staff dashboard, exams list, results, audit, payments, offline batches, course list and editor, and categories; and the student home, `/mcq`, `/written`, `/courses`, a course page, `/results` and notices.
- **R3:** the phone width and Bangla spot checks on five of those pages.

## 8. Step 5: Shahriar's own pass (real screen)

Headless Chrome is not a real screen, so the check closes only with Shahriar's own pass. It takes about 20 minutes on the same servers, desktop and phone:
1. `/courses` → a category → a subcategory → a course, and back up by the breadcrumbs (C9 to C11, C14).
2. The staff categories tree: add a subcategory and try to delete its parent (C2, C5).
3. The staff leaderboard on exam 12: all four tabs, then download one CSV and one PDF. Open both, and look at the Bangla names in the PDF (X1, X4, X8).
4. The same page as an instructor: no buttons (X13).
5. The student leaderboard looks as before (X14).

## 9. Exit criteria

- The merge is clean, or any conflict is resolved and noted.
- Static checks and the production build pass.
- The scoped suites, the full web suite, the full API suite and the OpenAPI check are green, with counts pasted into the report.
- Every C, X and R check passes, or is recorded as a finding with Shahriar's decision.
- Shahriar has done his own pass.
- Then, and only with a **separate go**: merge `test/courses-exports` into `demo/client-review` and release.
  - Release build: `OFFLINE_ADMISSION=1`, courses on, an empty `NEXT_PUBLIC_API_BASE_URL`; check the chunks before the swap.
  - Production goes from V112 to **V113**.
  - Before release, staff look at the live course category list: empty test categories will start showing as "Coming soon".

## 10. Clean-up (each item needs its own go)

- Stop the API and web dev servers.
- Drop `coaching_center_merge`, `cc_merge_it` and `cc_export_it`.
- Remove the worktrees `F:\cc-wt\merge-test` and `F:\cc-wt\course-subcats` once merged.
- The 4 Dec session left Postgres running: it was started by hand with `pg_ctl`, not as the service. Leave it or stop it, as Shahriar prefers.

## 11. Gates (what needs a go)

| Gate | Step | Needs |
|---|---|---|
| G0 | Commit the export work, create `test/courses-exports`, merge (section 3) | go |
| G1 | Static checks and production build (section 4) | go to run checks ([no-tests-unless-asked]) |
| G2 | Scoped + full suites (section 5) | go; say if the full API suite should be skipped |
| G3 | Stop the old servers, make `coaching_center_merge`, set the Bangla test names, run the browser checks (sections 6, 7) | go |
| G4 | Shahriar's own pass (section 8) | Shahriar |
| G5 | Merge into `demo/client-review` and release | separate go |

## 12. Risks, highest first

1. **Bangla shaping in the PDF from real data.** It was checked only on a synthetic page. X8 and Shahriar's pass are the real test.
2. **V113 on realistic data, and empty categories becoming visible.** C1 and C9 cover this on the copy; the live category list must be checked before release.
3. **The retaken view.** It has never been tested with real retake rows: X4 and X9.
4. **The category update body is now raw JSON.** The OpenAPI check and C4 cover a client that sends no `parentId`.
5. **The full API suite has never run on either branch.** Section 5.2 step 3 covers it.
