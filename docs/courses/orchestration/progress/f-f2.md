# F2: schema V108 (agent F, 25 Nov 2026)

## Built

- `api/src/main/resources/db/migration/V108__lms_foundation.sql`: 16 new `lms_` tables (categories, instructors, files, courses with
  JSONB live and staged drafts, change log, items index, enrolments, instalments, orders, payments, progress, questions, answers,
  reviews, favourites, announcements). Checks and unique indexes as the plan (one live enrolment per student and course; one
  INITIATED order per student and course; instalment sequence 1 to 24; payment amount above 0, method and review status lists).
- `live_exam_grants`: `source` check re-created with COURSE (last definition V84); new column `lms_enrolment_id` (FK
  `lms_enrolments`) and a partial index.
- `student_notices_kind_check` re-created from V97 (32 kinds) with the 11 course kinds of contracts section 7.
- `exam_outbound_mail_kind_check` re-created from V84 (18 kinds) with the 4 course mail kinds.
- `payment_edits_kind_check` re-created from V106 with COURSE.
- Staff notification kinds: no check constraint in the database (a fixed list in code), so nothing to change.
- Nothing dropped; `live_exam_reviews` and `student_favourites` are not changed (the contract replaces them with lms tables).

## Decisions

- Columns `created_at` and `updated_at` have a default of `now()`, so JDBC helpers can insert without them. `version` is on the
  tables the contract says staff edit (`lms_courses`, `lms_enrolments`).
- `lms_items.exam_id` and `module_id` have no foreign key: an exam item points at an exam or a package (contract section 1).
- `lms_courses.category_id` references `lms_categories`; `lms_enrolments.batch_id` references `offline_batches`.

## Tests

`LmsSchemaIT` (new), run through `lms-mvn.ps1 -Agent F`: 13 tests, all passing. It covers every table existing, the old course tables
still present, JSONB types, the re-created check constraints keeping old kinds and gaining new ones, the live-enrolment and
open-order unique rules, instalment, payment, review and question checks, and item kind and course status checks.

## Open questions

None for the schema. The JPA entities for the lms tables are not written in F: the shared F classes use JDBC, and each owning agent
adds the entities it needs (the orchestrator to confirm).
