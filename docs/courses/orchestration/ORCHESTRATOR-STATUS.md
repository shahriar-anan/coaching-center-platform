# Online courses: orchestrator status and resume guide

Read this first if you are a new orchestrator session. Last updated 25 Nov 2026.

## Where things stand

| Phase | State |
|---|---|
| Stage U (UI on sample data) | Committed on `lms/integration` (`d02c616`). Shahriar clicked through the student side; class page and routine redesigned on 25 Nov. |
| Orchestration plan | Written and reviewed 25 Nov; committed with stage U on `lms/integration` (`d02c616`). Agents run on **Haiku** (Shahriar, 25 Nov). |
| Phase 1 (F) | **Merged** into `lms/integration` (`a18f8723`): F1 `73d66342`, F2 `79542a9e`, F3 `1e40f04a`. F stopped before F4 (its own full run); gate 1 replaces it. Gate 1 web: green (2197 tests). Gate 1 API full suite: running. |
| Phase 2 (S, P, M, C, W) | **All merged** into `lms/integration`: S `1dff4be9`, P and C `001cc48a`, M `ea67ff44`, W `ca85a29d`. Gate 2 running. |
| Phase 3 (integration) | Not started. |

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

## Phase 3 (integration, orchestrator)

1. After S, P, C, M and W are merged and gate 2 passes: delete `web/src/lib/api/lms/preview/`, the preview bar and `lmsPreview`
   (keep the release-build refusal), so `lmsRequest` always calls the API.
2. Start the dev API with `COURSES_ENABLED=true` (see the dev-server note: sample DB, `SEED_DEV=false`) and the web with
   `NEXT_PUBLIC_COURSES=1` on port 3000; seed one course by hand through the staff pages.
3. Gate 3, then Shahriar's browser check of every course screen. Update `docs/exam-site/current-api.md` and the plan's build log.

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

- 28 Nov: phase 2 merged. Orchestrator fixes on integration: AuditLogIT joins (`20d453c4`), P routes (`ffda0949`), M3 routes (`328b34d1`); security for public course pages and course callbacks, public files behind the switch, `LmsPublicAccessIT` (`f90cbc46`). A full run on a reused database after P and C had 6 failures; 5 were leftover data (pass on a fresh database), 1 was the missing P audit block. Agents hit the 5-hour limit on 25 Nov and were resumed.
- **Before any course release:** merge `demo/client-review` (accounting, V107_1 and V107_2, Flyway 107.2, live 28 Nov) into `lms/integration`. M changed `FinanceService` too, so expect a conflict there.
- Open for phase 3: payment-records COURSE kind (M3 not built), staff names on course payments (null), per-student enrolments route for the staff student page (W asked), course notice links in the student inbox (C asked), instructor file access narrowed to own courses (S gap), BUNNY not built (later), web error keys from S's report.

- 25 Nov: orchestration plan written and reviewed.
- 25 Nov: gate 1 API: full suite 1306 tests, 1 failure (StaffAssignmentWatcherIT, a reused-database row count); rerun alone on a fresh database: 3 of 3 pass. Gate 1 passes. Stale `.heavy.lock` from F's interrupted run removed.
- 25 Nov: F merged. Production check: `exam_modules` has 0 rows (no ENROLLED_ONLY module loses access). Web gate 1: two stale tests updated, course lint fixed (`386f5275`); 7 old lint errors remain in files this build does not touch.
