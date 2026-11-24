# W1: contract alignment (web)

Branch `lms/w-web`, worktree `F:\cc-wt\lms-w`. Built 25 Nov 2026 (session date per the orchestrator; the run was on the same day).

## Built

- New ids: sections, items and payment options are made with `newLmsId()` (`web/src/lib/api/lms/ids.ts`, `crypto.randomUUID`, with a
  random-bytes fallback for a plain http page). The three old `Math.random` makers are gone.
- Uploads: `lmsUpload()` in `request.ts` posts to `POST /api/v1/staff/lms/uploads` (multipart `file` and `kind`, progress through
  `apiUpload`). The shared picker `components/lms/shared/lms-file-drop.tsx` sends the file as soon as it is chosen; the draft keeps
  `storedName` (materials, attachments, routine PDF) or `url` (cover, instructor photo).
- Item dialog: material and attachment PDFs use the picker; routine PDF on the People tab too.
- Details tab: cover picture (new, replaces the "later" line); instructor dialog: photo picker. `FileDrop` gained `accept="image"`
  (JPEG, PNG, WebP only; two new `common.file` keys in both locales).
- Receipt link: `components/lms/shared/receipt-link.tsx` opens `/api/v1/me/lms/payments/{id}/receipt.pdf` in a new tab. The checkout
  result page shows it when the student's payment list has the order's receipt number.
- Preview store: `POST /api/v1/staff/lms/uploads` (made-up stored name) and the receipt PDF, both in the preview only.
- Old course helpers removed from `client.ts` (`listCourses` ... `deleteCourseCategory`, `admitStudent`, `courseNode`) and the old
  course types from `types.ts` (`CourseView`, `CourseNodeView`, `MaterialView`, `CourseStatus`, `ContentLanguage`, `DeliveryMode`,
  `AccessType`). Books and exam categories stay. `listPayments` keeps its shape but takes `BOOK_ORDER` only.
- DraftProps `setDraft` accepts an updater, so an upload that ends later does not overwrite edits made in the meantime.

## Tests and checks

- `npx tsc --noEmit -p .`: clean.
- `npx eslint` on the changed files: no new findings (3 existing warnings in preview `store.ts`, not new).
- `npx vitest run tests/lms`: 5 passed (`w1-contract.test.ts`: ids, upload path and form, client helpers gone).
- Existing suites near the touched modules (finance, s1-int, student-footer, submit-lock, ws0, ws3, ws9, stu-lms, staff-admin):
  99 files, 756 tests passed.

## Open questions for the orchestrator

1. Cover and instructor photo: the draft's `coverUrl` and `photoUrl` take the upload's `url`. Students see these pictures without
   signing in on the course list, so the API's `url` must be public (or a public path). Confirm with S.
2. Preview only: an uploaded image shows through a browser object URL (lost on reload). Real API unaffected.
3. Preview seed data still uses non-UUID ids (`course-…`, `sec-…`). The real API would refuse a seeded draft saved unchanged; the
   phase 3 seed must use UUIDs.
4. Unused keys left in place: `courses.staff.pdfOnly`, `pdfTooBig`, `coverLater` (removed). Say if you want the first two deleted.
