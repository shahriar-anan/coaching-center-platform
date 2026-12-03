# Agent D progress: leaderboard download (Part 3)

## Step 1: API (done, compiles)

- `common/audit/AuditRecorder.java`: `LIVE_EXAM_LEADERBOARD_EXPORTED` constant. No check constraint on `audit_log.action` in the migrations (V1 only has a VARCHAR(64)), so no migration and no "Needs orchestrator" item.
- `exams/LiveExamLeaderboardService.java`: `csv(examId, actor)` builds the file from `board(..., true)`; private helpers `titleOf`, `slug`, `line`, `cell`; records `Csv(fileName, bytes)`; constants for Dhaka time and date formats.
- `exams/LiveExamEvaluationController.java`: `GET /api/v1/live-exams/{id}/leaderboard.csv`, role check (MASTER_ADMIN or SYSTEM_ADMIN, else 403), audit row, `text/csv; charset=UTF-8`, attachment, `CacheControl.noCache().cachePrivate()`. `AuditRecorder` added to the constructor.
- Deviations from the brief: `Role` is `com.coachingcenter.api.auth.Role` (the brief said `users.Role`; that package does not exist). The audit row is written in the controller, outside the read-only transaction (a read-only transaction would not flush the save).
- Compile: `dec-mvn.ps1 -Agent D -Goal test-compile` exit 0.

## Step 2: API tests (written, not run; test-compile exit 0)

- `api/src/test/java/com/coachingcenter/api/exams/LeaderboardCsvIT.java` (new). Setup copied from `LeaderboardPositionIT`. Tests:
  - `masterAdminAndSystemAdminGetTheBoardAsCsvAndEachDownloadIsAudited`: MCQ board with two rows (10 and 6), file name, BOM, header, rank order, and two audit rows for two downloads.
  - `aWrittenBoardIsDownloadedWithItsTypeAndItsReleasedRow`: written exam, one released paper of 6 out of 10; `Type,Written`, file name, row values.
  - `instructorsStudentsAndAnonymousVisitorsGetNoCsvAndNoAuditRow`: instructor and student get 403, no sign-in 401, no audit row added.
  - `aNameStartingWithAFormulaCharacterIsWrittenAsText`: a student named `=SUM(1)` appears as `'=SUM(1)`.
  - `theRowsMatchTheStaffBoard`: the CSV row has the same name and score as the board JSON.
- `api/src/test/java/com/coachingcenter/api/common/audit/AuditLogIT.java`: `GET /api/v1/live-exams/{id}/leaderboard.csv` added to `API_OPERATIONS`, marked `// DEC-D`.

## Step 3: web (done; tsc exit 0, eslint exit 0 on the changed files)

- `web/src/lib/api/exam/staff-ops.ts`: `downloadLeaderboardCsv(examId)` through `apiFile`, the same pattern as `downloadAccountingEntriesCsv`; the server's file name is used, `leaderboard.csv` as fallback.
- `web/src/app/(staff)/staff/exams/[examId]/leaderboard/page.tsx`: "Download (CSV)" button in the page header's actions, shown only when the session role is MASTER_ADMIN or SYSTEM_ADMIN; disabled while the board loads, while it is empty, or while a download runs (busy state via `loading`); a danger toast on failure.
- `web/src/i18n/messages/en/staffOps.ts` and `bn/staffOps.ts`: `leaderboard.download` and `leaderboard.downloadFailed`, appended inside `leaderboard`.
- `web/tests/dec-d/leaderboard-download.test.tsx` (new), four tests: Master Admin sees the button and a click calls the download with the exam id; System Admin sees it; an instructor does not; the button is disabled while the board has no rows. `downloadLeaderboardCsv` is mocked with `vi.mock` so the test does not need a file response.

Not run (per brief): vitest, Maven tests.

## Needs orchestrator

- None for the code. The brief's rule of "no migration" holds: `audit_log.action` has no check constraint.
- Brief deviations, for the merge review: `Role` comes from `com.coachingcenter.api.auth` (the brief's `users.Role` does not exist); the audit row is written in the controller, not inside the read-only service transaction, so the controller gained an `AuditRecorder` constructor argument.
