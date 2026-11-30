# C1: questions and answers (agent C, 25 Nov 2026)

## Built

- `lms/community/LmsCommunityGuard`: signed-in and student checks, staff permission check, Instructor scope (linked in the live draft), instructor user lookup for notifications.
- `lms/community/LmsQuestionService` (JDBC): student list (open or locked-but-enrolled may read; hidden only to author), ask (open class only, trimmed text, 1000 characters, 10 a Dhaka day), delete own unanswered; staff list (unanswered first), answer (role recorded, Instructor scope), hide and show. Calls `LmsNotices.questionAsked` and `questionAnswered`; audits answers and hide or show.
- `LmsQuestionController` (student routes), `LmsStaffQuestionController` (staff routes).
- `AuditLogIT`: `// LMS-C` block with the six routes.

## Decisions

- The daily limit counts deleted questions too, so deleting does not free a slot. The spec says "10 a day"; the preview counts only live ones.
- Answer author name: admin profile name, else the instructor's English name, else "Centre team".
- Routes answer 204 where the preview returns null.

## Tests

Run through `lms-mvn.ps1 -Agent C`:
- `LmsQuestionIT` 10 tests, all passing (after scoping two lookups to the student; the test DB is shared between classes).
- `LmsAnswerIT` 7 tests, all passing.
- `AuditLogIT` 3 tests, passing (the OpenAPI route check includes the new block).

## Open questions

None for C1.
