# C4: course block in the student inbox (G4, phase 3, 30 Nov 2026)

## Built

- `exams/StudentInboxService`, course block only:
  - The query joins `lms_courses` on `n.lms_course_id` and selects `lms_course_id`, `lms_item_id` and the course titles.
  - `NoticeView` gains `course` (last component). New public record `NoticeCourse(id, titleEn, titleBn, itemId)`.
  - `course` is set when the notice has a course id (every `COURSE_*` notice written by `StudentNoticeWriter.course`), null otherwise.
  - `itemId` is filled only for `COURSE_NEW_ITEM` and `COURSE_QA_ANSWERED`; the other course kinds carry null.
- No migration. V112 already holds `lms_course_id` and `lms_item_id`, and `LmsNoticeWriter` already stores the class id for
  `COURSE_NEW_ITEM` (first class of the batch) and `COURSE_QA_ANSWERED`.

## Tests

Run through `lms-mvn.ps1 -Agent C -ResetDb` (first run of this worktree), one call:

- `LmsInboxCourseIT` (new) 3 tests, passing: enrolment notice carries course id and titles, `itemId` null, exam null; new-class notice carries the class id; an exam notice has `course: null`.
- `StudentNoticeGroupIT` 4, passing.
- `AnnouncementAudiencesIT` 13, passing.
- `LiveEvaluationIT` 64, passing.
- `LiveExamAttemptSnapshotIT` 12, passing.
- `SampleSeedIT` 7, passing.
- `OfflineOnboardingIT` 27, passing.

Total: 130 tests, 0 failures, 0 errors, 0 skipped (surefire reports of this run).

## Open questions

- `NoticeGroup.of` sends every course kind to the Exams tab (the default). Course notices therefore show under Exams, not a
  Courses tab. Not changed here (it is the inbox tab mapping, not the course block). The orchestrator or W4 decides.
- `COURSE_QA_ANSWERED` carries `itemId` by code path only; no test in this slice asserts the item on that kind.
- `itemId` is returned even when the class was later removed from the course (`lms_items.removed_at`). The web should
  handle a link to a removed class.
- W4 must add `itemId: string | null` to `NoticeCourse` in `web/src/lib/api/exam/notices.ts` (contract 9.3). The API now sends it.
