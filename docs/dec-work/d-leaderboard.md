# Agent D: leaderboard download for Master Admin and System Admin (PLAN.md Part 3)

Worktree `F:\cc-wt\dec-d`, branch `dec/d-leaderboard`. API and web. Read README.md section 3 first, then PLAN.md Part 3.

## Files you own

API (`api/src/main/java/com/coachingcenter/api/`):
- `exams/LiveExamEvaluationController.java` (one new method)
- `exams/LiveExamLeaderboardService.java` (one new public method and small private helpers)
- `common/audit/AuditRecorder.java` (one new constant)

API tests:
- `api/src/test/java/com/coachingcenter/api/exams/LeaderboardCsvIT.java` (new)
- `api/src/test/java/com/coachingcenter/api/common/audit/AuditLogIT.java` (add the new route to `API_OPERATIONS`, marked `// DEC-D`; nothing else)

Web:
- `web/src/app/(staff)/staff/exams/[examId]/leaderboard/page.tsx`
- `web/src/lib/api/exam/staff-ops.ts` (one new function)
- `web/src/i18n/messages/en/staffOps.ts`, `web/src/i18n/messages/bn/staffOps.ts` (keys inside `leaderboard`)
- `web/tests/dec-d/leaderboard-download.test.tsx` (new)

`docs/dec-work/progress/d.md`.

## Facts (checked 4 Dec)

- One board for MCQ and written exams: `GET /api/v1/live-exams/{id}/leaderboard` in `LiveExamEvaluationController` → `LiveExamLeaderboardService.board(examId, actor, marker)`. Staff call it with `marker = true`; the service checks `LiveExamEvaluationService.reads(exam, actor)`. Rows: `LeaderboardRow(name, rank, score, maximum, passed, mine, percent)`, ranked by raw score, ties by earlier submit then name.
- The controller has `actor()` (a `CurrentActor` with `role()` and `userId()`) and `permissions`.
- Roles: `com.coachingcenter.api.users.Role` has `MASTER_ADMIN`, `SYSTEM_ADMIN`, `INSTRUCTOR`, `STUDENT`.
- CSV pattern to copy: `FinanceController.entriesCsv` (content type `text/csv; charset=UTF-8`, `Content-Disposition: attachment`, `CacheControl.noCache().cachePrivate()`) and `FinanceService.csvCell` (quote cells with comma, quote or line break). Check how `FinanceService.entriesCsv` writes the UTF-8 byte order mark and copy that.
- Audit: `AuditRecorder.record(String action, String entityType, UUID entityId)`; constants are `public static final String` fields.
- `AuditLogIT.API_OPERATIONS` lists **every** API route as `"METHOD /path"`; a route missing from it fails the test.
- Web: the staff leaderboard page uses `useLeaderboard(examId)` and `useStaffExam(examId)` from `@/lib/api/exam/staff-ops`; role is `useSession().session.user.role` (`@/lib/auth/session-context`) when `session.status === "authenticated"`. Download pattern: `downloadAccountingEntriesCsv` in `web/src/lib/api/accounting/entries.ts` (uses `apiFile` from `@/lib/api/client`).

## Step 1: API

1. `AuditRecorder`: `public static final String LIVE_EXAM_LEADERBOARD_EXPORTED = "LIVE_EXAM_LEADERBOARD_EXPORTED";` next to the other `LIVE_EXAM_*` constants. Check whether the audit action has to be listed anywhere else (search for an existing constant's name across main code and migrations; if a database check constraint lists actions, **stop and write it under "Needs orchestrator"**, because no migration is allowed).
2. `LiveExamLeaderboardService.csv(UUID examId, CurrentActor actor)` returning a small record `Csv(String fileName, byte[] bytes)`:
   - Uses `board(examId, actor, true)` so the rows are exactly what the page shows.
   - First lines: `Exam,<title in English, or Bangla when there is no English>`, `Type,MCQ` or `Type,Written`, `Downloaded,<yyyy-MM-dd HH:mm> (Dhaka time)`, a blank line, then the header `Rank,Name,Score,Full marks,Percent`, then one line per row. Score with `toPlainString()`, percent with 2 decimals or empty when null.
   - Every cell through a `csvCell` like Finance's, and additionally: a cell that starts with `=`, `+`, `-` or `@` gets a leading `'` (so Excel does not run it as a formula).
   - UTF-8 with a byte order mark, lines ending `\r\n`.
   - File name: `leaderboard-<slug>-<yyyy-MM-dd>.csv`, where the slug is the English title in lower case, letters and digits only, words joined by `-`, at most 40 characters, or the exam id when that leaves nothing.
3. `LiveExamEvaluationController`: `@GetMapping("/api/v1/live-exams/{id}/leaderboard.csv")`. Allowed only when `actor().role()` is `MASTER_ADMIN` or `SYSTEM_ADMIN`; anyone else gets the controller's usual 403 (`denied()` or the same `ApiException` used nearby). Records `LIVE_EXAM_LEADERBOARD_EXPORTED` with entity type `"LIVE_EXAM"` and the exam id. Returns the bytes as Finance does, with `Content-Disposition: attachment; filename="<fileName>"`. A short Javadoc: admins only, same rows as the page (4 Dec 2026).

Compile (`dec-mvn.ps1 -Agent D -Goal test-compile`). Commit: "Leaderboard: CSV download for Master Admin and System Admin".

## Step 2: API tests (written, not run)

`LeaderboardCsvIT`, copying the setup of `LeaderboardPositionIT` (how it creates an exam, students and results, and how it signs in staff): for one MCQ exam and one written exam with released results:
- Master Admin and System Admin get 200, `text/csv`, the BOM, the header line, one line per ranked student in rank order, and an audit row `LIVE_EXAM_LEADERBOARD_EXPORTED`.
- An instructor gets 403, a student gets 403, no sign-in gets 401.
- A student named `=SUM(1)` appears as `'=SUM(1)`.

`AuditLogIT`: add `"GET /api/v1/live-exams/{id}/leaderboard.csv"` with a `// DEC-D` comment.

Commit: "Tests: leaderboard CSV".

## Step 3: web

1. `staff-ops.ts`: `downloadLeaderboardCsv(examId: string): Promise<void>` like `downloadAccountingEntriesCsv`, default file name `leaderboard.csv`.
2. Leaderboard page: a "Download" button (the repo's `Button` component, small/secondary variant as used next to other page headers; look at a staff page that has a download button, for example the finance or accounting entries page) in the page header's action area. Shown only when the signed-in role is `MASTER_ADMIN` or `SYSTEM_ADMIN`; disabled while the board is loading or has no rows; shows a busy state while downloading; on failure shows the repo's usual error toast.
3. Texts inside `leaderboard`: en `download: "Download (CSV)"`, `downloadFailed: "The file could not be downloaded. Try again."`; bn in the same style as the existing Bangla `leaderboard` strings (the list is called মেধাতালিকা), for example `download: "ডাউনলোড (CSV)"`, `downloadFailed: "ফাইলটি ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।"`.
4. `web/tests/dec-d/leaderboard-download.test.tsx`, in the style of `web/tests/ws6b/audit-leaderboard-account.test.tsx` (read it first): the button shows for Master Admin and System Admin, not for an instructor; clicking it calls the download function.

Type-check and lint. Commit: "Leaderboard page: download button for admins".

## Done

Final report per README section 3 rule 13.
