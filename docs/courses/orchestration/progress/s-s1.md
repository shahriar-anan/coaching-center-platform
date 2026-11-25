# S1: categories, instructors, uploads (agent S, 25 Nov 2026)

## Built

- Package `com.coachingcenter.api.lms.staff`:
  - `LmsCategoryService` and `LmsCategoryController`: list (position order, course counts over all statuses), create (201),
    rename (200), order (204), soft delete (204). Delete is refused with `courses.errors.categoryInUse` while a live or staged
    draft uses the category.
  - `LmsInstructorService` and `LmsInstructorController`: list, create (201), update, and `instructor-accounts` (active users with
    role INSTRUCTOR). A profile may link an account; the account must be active and an INSTRUCTOR, else 400 on `userId`.
  - `LmsUploadService` and `LmsUploadController`: `POST /api/v1/staff/lms/uploads` (multipart `file`, `kind=PDF|IMAGE`).
    PDF goes through `PdfUploads` (25 MB, `%PDF-` check); IMAGE through `ExamImageStorage` (5 MB, JPEG re-encode as the covers).
    Each file is listed in `lms_files`. Also `GET /api/v1/staff/lms/files/{storedName}` (LMS_READ) and
    `GET /api/v1/public/lms/files/{storedName}` (images only, no sign-in, 404 while the switch is off).
  - `LmsStaffSupport` (helpers, same rules as the offline package's), `LmsStaffAudit` (audit action names), `package-info`.
- Audit: every category and instructor write and every upload is recorded through `AuditRecorder`.
- `AuditLogIT`: one block `// LMS-S` with the 12 S1 routes.

## Tests

Run through `lms-mvn.ps1 -Agent S` (not -Full): 4 classes, 28 tests, all passing.

- `LmsCategoryIT` 9, `LmsInstructorIT` 9, `LmsUploadIT` 7, `AuditLogIT` 3 (touched).

## Decisions and open questions

1. Refusals on blank names (`titleRequired`, `nameRequired`) are 409 `LMS_REFUSED`, as the contract's rule for `courses.errors.*`
   keys. A missing field in the JSON is treated the same way; the contract's "missing field is 400" rule is not applied to names.
   W needs the keys `titleRequired`, `nameRequired`, `categoryInUse` in `courses.ts`.
2. Image and PDF URLs. An image's `url` is `/api/v1/public/lms/files/{storedName}` (public). A PDF's `url` is the staff path. The
   contract names no serving route; P and W should use these. Students still read PDFs through the item file path.
3. The public image route checks `LmsSwitch` in the service, not in `LmsSwitchFilter`, because `/api/v1/public/**` is outside the
   filter's prefixes. F or the orchestrator may prefer the prefix in the filter instead.
4. `LmsStaffSupport` replaces `@PreAuthorize`. The api code uses `PermissionChecker` with `require(...)` (no `@PreAuthorize` anywhere
   in the codebase), so S follows that.
5. Replaced photos and covers leave their old `lms_files` row and file on disk. No cleanup yet.
6. Staff file route lets any LMS_READ user (including an Instructor) read any stored course file by name. S2 may narrow this to
   the instructor's own courses.
