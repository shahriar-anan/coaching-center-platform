# Agent D progress: leaderboard download (Part 3)

## Step 1: API (done, compiles)

- `common/audit/AuditRecorder.java`: `LIVE_EXAM_LEADERBOARD_EXPORTED` constant. No check constraint on `audit_log.action` in the migrations (V1 only has a VARCHAR(64)), so no migration and no "Needs orchestrator" item.
- `exams/LiveExamLeaderboardService.java`: `csv(examId, actor)` builds the file from `board(..., true)`; private helpers `titleOf`, `slug`, `line`, `cell`; records `Csv(fileName, bytes)`; constants for Dhaka time and date formats.
- `exams/LiveExamEvaluationController.java`: `GET /api/v1/live-exams/{id}/leaderboard.csv`, role check (MASTER_ADMIN or SYSTEM_ADMIN, else 403), audit row, `text/csv; charset=UTF-8`, attachment, `CacheControl.noCache().cachePrivate()`. `AuditRecorder` added to the constructor.
- Deviations from the brief: `Role` is `com.coachingcenter.api.auth.Role` (the brief said `users.Role`; that package does not exist). The audit row is written in the controller, outside the read-only transaction (a read-only transaction would not flush the save).
- Compile: `dec-mvn.ps1 -Agent D -Goal test-compile` exit 0.
