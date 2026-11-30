# Workstream P: catalogue and learning (phase 2)

Package `com.coachingcenter.api.lms.learn`. Routes: contracts §3 "Public and student". Plan sections 6, 8 and 10. Behaviour reference:
`card`, `detail`, `itemView`, `routine`, the `/me/lms/...` routes and `previewBlob` in `web/src/lib/api/lms/preview/store.ts`.

## Slices

**P1. Catalogue and course page.**
- Categories with published counts; course cards (published; `category` and `q` filters on both titles and summaries); detail.
- Pricing (`PriceView`): free when price 0; discount only while active. Options resolved with `LmsStanding.resolveOption`, only those
  available.
- Item views through `LmsAccess`; `thumbnailUrl` is always null for students (plan section 8); `exam` refreshed from the exam.
- Routine rows: items with `availableFrom`, exams with their window (`liveAt`), sorted.
- Enrolled-only fields: `whatsappUrl`, `announcements` (read `lms_announcements`), `enrolment` (`LmsEnrolmentView` from
  `LmsEnrolmentReader`), `canReview` (enrolled, no review yet).
- Ratings from approved `lms_reviews`. Favourites (`lms_favourites`) and the favourite flag.
- Free enrol: price 0 only, creates the enrolment with plan `FREE` and the access end of the rule; `LmsExamGrants.grantForEnrolment`
  and `LmsNotices.enrolled` (both F interfaces; M and C implement them).
- Tests: `LmsCatalogueIT` (draft hidden, archived hidden unless enrolled, filters, discount on and off), `LmsCourseDetailIT` (each
  student state of the preview bar: anonymous, signed in, paid, instalments, due soon, grace, locked, ended), `LmsFreeEnrolIT`.

**P2. Learning.**
- Item detail (`LmsItemDetail`): notes and attachments only when open; previous and next in course order; `canAsk` for an open class.
  Opening records `last_opened_at`. Opening an open, free-in-course EXAM item calls `LmsExamGrants.ensureFreeGrant`.
- Play: open CLASS only; token = the port of `web/src/lib/api/lms/play-token.ts` (same output for the same id); `resumeAt` from the
  stored ranges; watermark name and phone of the student.
- Progress: merge ranges, count each second once, done at 80% of the length or on `{ done: true }`; `{ done: false }` clears it.
- My courses: live enrolments with `continueItem` and `nextItem` as the preview.
- Files: item PDF and attachments served only when open, through the existing student PDF path (watermarked view copy as
  `PdfViewCopies`); the routine PDF for a published course.
- Staff watch report: per non-exam item, students opened and finished, among live enrolments.
- Tests: `LmsItemIT` (open, locked, soon, sign-in), `LmsPlayIT` (token decodes to the video id; 403 when locked), `LmsProgressIT`
  (ranges merge, skipping to the end does not reach 80%, manual done), `LmsMyCoursesIT`, `LmsFilesIT`, `LmsWatchReportIT`.

## Not yours

Course authoring (S), money, orders, grants (M), questions, reviews writing, announcements writing, notices (C).
