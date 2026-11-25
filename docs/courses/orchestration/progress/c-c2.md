# C2: reviews and announcements (agent C, 25 Nov 2026)

## Built

- `lms/community/LmsReviewService` (JDBC): student review (any live enrolment, once per course via the unique key, rating 1 to 5, comment up to 1000 characters, trimmed; PENDING). Staff list (every status, newest first). Moderate: APPROVED or HIDDEN only; featured only for an approved review with a comment; audited.
- `lms/community/LmsAnnouncementService` (JDBC): list (LMS_READ, Instructor own courses), post (LMS_QA_MODERATE; both languages required, titles up to 300 characters; audited; calls `LmsNotices.announcement` so each enrolled student gets COURSE_ANNOUNCEMENT once C3 is in).
- `LmsReviewController`, `LmsAnnouncementController`.
- `AuditLogIT`: the C2 routes added to the `// LMS-C` block.

## Decisions

- The public `GET /api/v1/lms/courses/{id}/reviews` is P's route (contracts section 3, public table), not built here.
- The comment limit (1000 characters) is not in the spec; it matches the question limit.
- A review's comment is required to be non-blank only to be featured, as in the preview.
- Routes answer 204 where the preview returns null.

## Commit note

The C2 source files were already on disk during the C1 run and were committed by mistake in C1's commit `197f9b96`. C2's own tests validate them; the C2 commit carries the AuditLogIT routes and this note.

## Tests

Run through `lms-mvn.ps1 -Agent C`:
- `LmsReviewIT` 7 tests, all passing.
- `LmsAnnouncementIT` 4 tests, all passing.
- `AuditLogIT` 3 tests, passing (the OpenAPI route check includes the C2 routes).

## Open questions

- The public reviews list (P) must show only APPROVED reviews plus the student's own, as the preview does.
