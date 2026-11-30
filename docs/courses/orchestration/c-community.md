# Workstream C: community and notices (phase 2)

Package `com.coachingcenter.api.lms.community`. Routes: contracts §3 "Community and notices". Plan sections 10 and 12 and D16 to D18.
Behaviour reference: the question, review and announcement routes of `web/src/lib/api/lms/preview/store.ts`.

## Slices

**C1. Questions and answers.**
- Student: list for an item (open or locked-but-enrolled may read; hidden ones only to their author), ask (open class only, 1000
  characters, 10 a day per student by Dhaka day), delete own unanswered.
- Staff: list per course (unanswered first), answer (Master Admin, System Admin, or an Instructor linked to the course), hide/show
  (Master Admin, System Admin).
- On a new question: staff notification `COURSE_QUESTION` to admins and the course's linked instructors. On an answer: student
  notice `COURSE_QA_ANSWERED`.
- Tests: `LmsQuestionIT` (limits, visibility, delete rules), `LmsAnswerIT` (roles, instructor scope, notices written).

**C2. Reviews and announcements.**
- Student review: enrolled (any live enrolment), once; status PENDING.
- Staff moderation: approve, hide, feature (approved with a comment only).
- Announcements: post (both languages required); each enrolled student gets `COURSE_ANNOUNCEMENT`.
- Tests: `LmsReviewIT`, `LmsAnnouncementIT`.

**C3. Notices and mail (`LmsNotices` implementation, `@Primary`).**
- Implement every method of F's `LmsNotices` with the existing `StudentNoticeWriter`, `ExamMailQueue` and staff notification writer:
  kinds of contracts §7, Bangla and English texts as the existing notices, links to the course or item page. Mail only for receipt,
  due soon, overdue, locked. Grouping: `COURSE_NEW_ITEM` once a day per student and course.
- New-item notices: an hourly job (switch on only) finds `lms_items` whose `available_from` (or `first_live_at` when it has none) passed
  since its last run, and sends `COURSE_NEW_ITEM` to the course's live enrolments, once a day per student and course.
- Idempotent per natural key (a reminder for a part is written once), as the instalment reminders do.
- Tests: `LmsNoticesIT` (each method writes the right kind and link once; mail kinds queued).

## Not yours

Authoring (S), learning (P), money and the jobs that decide when a reminder is due (M calls you).
