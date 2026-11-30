# Workstream S: staff authoring (phase 2)

Package `com.coachingcenter.api.lms.staff`. Routes: contracts §3 "Staff authoring". Plan sections 9 and 11. Behaviour reference: the
staff routes of `web/src/lib/api/lms/preview/store.ts` (`changeList`, `validateDraft`, `staffCourse`).

## Slices

**S1. Categories, instructors, uploads.**
- Categories CRUD, order, delete refused while a live or staged draft uses it.
- Instructor profiles; `instructor-accounts` lists active users with role INSTRUCTOR. Photo through uploads.
- `POST /api/v1/staff/lms/uploads`: PDF (25 MB, checked as a PDF like `PdfUploads`) or image (5 MB, through the existing image
  processing used for covers); stores the file with the existing local storage; row in `lms_files`; returns
  `{ storedName, name, byteSize, url }`.
- Tests: `LmsCategoryIT`, `LmsInstructorIT`, `LmsUploadIT`.

**S2. Courses, drafts, staging, publish.**
- Create (draft, defaults as the preview), list (Instructor: courses whose live draft names an instructor profile linked to them),
  read (`LmsStaffCourse` with `changes`), save draft (DRAFT: replaces live; PUBLISHED or ARCHIVED: sets staged, or clears it when
  equal to live), discard, publish (DRAFT → PUBLISHED with at least one item; staged → live with a `lms_change_log` row), archive,
  restore, delete (draft with no enrolments).
- Validation on save and on publish: as `validateDraft` in the preview, plus: ids are UUIDs and unique; a CLASS has a YouTube
  `videoId` of 11 characters (or is saved without one only while the course is a draft); an EXAM item points at an existing
  published exam or package (refresh its titles and window from the exam); a MATERIAL and every attachment points at an
  `lms_files` row of kind PDF; the cover at an IMAGE row.
- Change list: the preview's `changeList`, keys exactly as there (they are i18n keys under `courses.changes`).
- On publish, rewrite `lms_items` for the course (upsert every live item, `first_live_at` kept, `removed_at` for items gone).
- Staged save by a System Admin: `LmsNotices.courseChangesWaiting(courseId)`.
- Audit every write.
- Tests: `LmsCourseDraftIT` (create, save as each role, staged vs live, Instructor 403 on save), `LmsPublishIT` (draft publish,
  staged publish, change list contents, `lms_items` rewrite keeps removed items), `LmsDraftValidationIT`.

**S3. YouTube check and exam options.**
- `youtube?url=`: parse the id (watch, youtu.be, embed, live, shorts links); call
  `https://www.youtube.com/oembed?url=...&format=json` with a 5 s timeout through a small client bean that tests replace; 401/403 →
  `EMBED_OFF`, 404 → `NOT_FOUND`, otherwise `ok` with the title and `https://i.ytimg.com/vi/<id>/hqdefault.jpg`.
- `exam-options?q=`: published exams and packages matching the title, as `LmsExamRef` (packages with their exam count).
- Tests: `LmsYoutubeCheckIT` (fake client), `LmsExamOptionsIT`.

## Not yours

Enrolments and money (M), what students see (P), Q&A, reviews and announcements (C).
