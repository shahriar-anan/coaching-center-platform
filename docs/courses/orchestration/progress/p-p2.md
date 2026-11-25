# P2: learning (agent P, 25 Nov 2026)

## Built

Package `com.coachingcenter.api.lms.learn`:
- `LearnStudentController` (`/api/v1/me/lms/...`): `courses` (My courses), `items/{id}` (learn page), `items/{id}/play`,
  `items/{id}/progress` (POST), `items/{id}/file?attachment=N` (inline PDF).
- `LearnFileController`: `GET /api/v1/lms/courses/{id}/routine.pdf` (published, or archived when enrolled).
- `LearnWatchController`: `GET /api/v1/staff/lms/courses/{id}/watch`. Needs LMS_READ (checked through `PermissionChecker`), and for
  an Instructor a course they teach.
- `LearnItemService`: item locate and state (`LmsDrafts.findLiveItem` plus `LmsAccess`), learn page (notes, attachments, neighbours,
  `canAsk`), opening records `last_opened_at` (progress row), a free exam opened is granted through `LmsExamGrants.ensureFreeGrant`.
  Play: open CLASS only; token from `LearnPlayToken`; resume from stored ranges; watermark (student full name, phone). Progress: clamp
  to the length, merge, done at 80% or on `done`, `done: false` clears it (done at kept or cleared).
- `LearnMyCoursesService`: live enrolments, continue item (last opened not done, else first open non-exam not done), next dated item.
- `LearnWatchService`: per non-exam item, opened (rows with `last_opened_at`) and finished, over live enrolments only.
- `LearnFiles`: serves course PDFs like the student PDFs (view copy when ready, `X-Pdf-Copy`, inline, `no-store`, frame-ancestors).
- `LearnPlayToken` (P1), `LearnProgressReport` (request body record).

## Tests

- `LearnPlayTokenTest` 2 of 2 (vectors from `play-token.ts`, computed with node).
- `LmsItemIT` 7 of 7 (open item with notes and neighbours, locked hides content, free item for a visitor-student, SOON, opening
  is recorded, staff 403, unknown 404).
- `LmsPlayIT` 4 of 4 (token decodes, resume point, locked 403 with `courses.errors.locked`, exam has no video).
- `LmsProgressIT` 6 of 6 (merge and count once, 80% done, skipping does not count, ranges clamped, manual mark, locked takes no report).
- `LmsMyCoursesIT` 5 of 5 (continue and next, progress after a report, finished drops out of continue, revoked not listed, staff 403).
- `LmsFilesIT` 5 of 5 (open file inline with exact bytes, attachment missing on disk 404, attachment out of range 404, locked 403,
  routine served, no routine 404).
- `LmsWatchReportIT` 5 of 5 (counts over live enrolments, revoked left out, the course's Instructor reads, another Instructor and a
  student refused).
- Run once through `lms-mvn.ps1 -Agent P` (34 tests in P2 classes, all green). No test failures; no rerun needed.

## Decisions and open questions

1. Same as P1: anonymous `GET /api/v1/lms/**` (catalogue, course page, routine PDF, reviews) needs `permitAll` in `SecurityConfig`.
   Not in P's ownership. The routine test uses a student token.
2. The file route serves the PDF inline for any open item. The `downloadable` flag is sent in the item view for the Download button
   only; the server does not refuse a file when it is off. Confirm this is the intended rule.
3. Watermark name comes from `student_profiles.full_name` (empty when the profile is missing).
4. Opened count for the watch report uses `last_opened_at is not null`; a progress report always follows an open.
5. `lms_progress.item_id` references `lms_items`, so an item must be indexed (S's publish) before a student can open it.
6. BUNNY video source is not implemented: play always returns source YOUTUBE with the stored video id (plan says BUNNY comes later).
