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
