# S2: courses, drafts, staging, publish (agent S, 25 Nov 2026)

## Built

- `LmsCourseService` and `LmsCourseController` (contracts section 3, staff authoring):
  - list (LMS_READ; an Instructor sees courses whose live draft names their profile), create (201, `{ id }`, preview defaults),
    read (`LmsStaffCourse` with `changes`; an Instructor only for their own courses, else 403), save draft (LMS_EDIT),
    discard (LMS_EDIT), publish / archive / restore / delete (LMS_PUBLISH).
  - Save: a DRAFT course writes the live draft and the list columns; any other status writes the staged revision, or clears it when
    it equals the live version. A System Admin's staged save calls `LmsNotices.courseChangesWaiting`.
  - Publish: a DRAFT needs at least one item (`publishEmpty`); a staged revision writes a `lms_change_log` row. Both rewrite the item
    index. Nothing staged is `nothingToPublish`. Archive needs PUBLISHED (`archivePublished`). Delete needs a DRAFT with no enrolments
    (`notDeletable`).
- `LmsDraftChecks`: the preview's `validateDraft` rules (price, options, discount, access, `optionsNeedPrice`, `optionPastAccess`) plus
  the API's own: section and item ids unique (400 on `sections`), a class `videoId` of 11 characters (400 `videoId`; required once
  the course is not a draft), a material and every attachment and the routine PDF at a `lms_files` PDF row (name and size from the
  upload), the cover at an image upload (public path), instructor profiles and the category must exist, an exam item at a published
  exam or package (titles, window and exam count refreshed from the exam table). Prices are stored to two decimals.
- `LmsChangeList`: the port of the preview's `changeList`, same keys (`fields.*`, `sectionAdded`, `itemChanged`, ...).
- `LmsItemIndex`: rewrites `lms_items` on publish. Upsert keeps `first_live_at`; an item no longer live gets `removed_at`; an item
  that returns has `removed_at` cleared.
- Audit: create, draft save, stage, stage discard, publish, change publish, archive, restore, delete (`LMS_COURSE_*`).
- `AuditLogIT`: the S2 routes added to the `// LMS-S` block.

## Tests

Run through `lms-mvn.ps1 -Agent S` (not -Full). Final results:

- `LmsCourseDraftIT` 6, `LmsPublishIT` 4, `LmsDraftValidationIT` 8: all passing (18 new).
- Touched S1 classes in the same run: `LmsCategoryIT` 9, `LmsInstructorIT` 9, `LmsUploadIT` 7, `AuditLogIT` 3: all passing.

Two test bugs fixed on the way (both in test code): the bootstrap token needed a `Bearer ` prefix, and one index assertion
contradicted the next line.

## Open questions

1. Exam item validation reads `live_exams` (status PUBLISHED, `exam_type`, `live_at`, `ends_at`) and `live_exam_modules`. The
   fixtures for a published exam are not in the S2 tests; the S3 exam-options test will need them.
2. `thumbnailUrl` on a class is stored as the client sent it. The contract says students never see a YouTube-named thumbnail; P must
   strip it, or the server should derive it from the stored copy (stage 2).
3. Removing a PDF or photo does not delete the `lms_files` row or file. No cleanup yet.
4. `courses.errors.*` keys used by S2 that W must have in `courses.ts`: `titleRequired`, `nameRequired`, `priceNegative`,
   `optionsNeedPrice`, `optionTwoParts`, `partAmount`, `partDate`, `optionPastAccess`, `discount`, `accessDate`, `accessDays`,
   `publishEmpty`, `nothingToPublish`, `archivePublished`, `notDeletable`, `categoryInUse`.
5. Staged saves by the Master Admin do not notify (per the spec: only System Admin saves call `courseChangesWaiting`).
