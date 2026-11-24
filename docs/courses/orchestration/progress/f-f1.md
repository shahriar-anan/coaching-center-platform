# F1: old course code removed (agent F, 25 Nov 2026)

## Built

- Deleted the `courses` package (main and tests) and the course tests `CatalogCourseReadIT`, `ContentAccessIT`, `LectureProgressIT`,
  `CoursePurchaseIT`, the old purchases-package `OfflineAdmissionIT` (course admissions), and `ExamAccessGateIT` and
  `ExamAccessModeIT` (exam access gated by the old course).
- Catalog: course routes removed from `CatalogController` (`catalog/course-categories`, `catalog/courses`, `catalog/courses/{id}`,
  lecture and material reads, `me/courses`, progress). `CatalogService` keeps the book reads only. `ContentAccessService`,
  `LectureProgress`, `LectureProgressRepository` deleted. `CONTENT_READ` grant removed.
- Purchases: `CourseRosterService`, `Enrollment`, `EnrollmentRepository` deleted. `PurchaseService` keeps book orders only; routes
  `courses/{id}/purchases` and `me/purchases` removed. `PaymentAccessService`: COURSE_ENROLLMENT branches, `admitStudent` and
  `AdmissionResult` removed. `PaymentAccessController`: `courses/{id}/enrollments` and `courses/{id}/admissions` removed, and
  `COURSE_ENROLLMENT` is no longer an accepted `payableType` filter (400). `ENROLLMENT_GRANT` grants removed.
  `PURCHASE_CREATE` stays (book orders and exam purchases).
- Books and files: `Material` and `MaterialRepository` moved to the `library` package and reduced to book files (course, lecture and
  section columns are no longer mapped; the table keeps them). `FileAccessService` keeps book files and book covers only.
  `FileController` uses the moved classes.
- Exams: `ExamAccessService` no longer reads courses (ENROLLED_ONLY is never granted). `ExamModuleService` no longer accepts
  `ENROLLED_ONLY` (400 `VALIDATION_FAILED`); OPEN and PURCHASE_REQUIRED still refuse a `courseId` (409, as before).
- `Permissions.java`: removed `COURSE_READ`, `COURSE_MANAGE`, `COURSE_PRICE`, `COURSE_CLOSE`, `COURSE_DELETE`, `CONTENT_READ`,
  `ENROLLMENT_GRANT`.
- `AuditLogIT` API list: course routes removed (openapi must match the implemented endpoints).
- Kept on purpose: every table and column (no migration in F1), `ErrorCode` course constants, `AuditRecorder` course constants,
  `VerifyPaymentResult.enrollmentStatus` (always null now).

## Tests

Run through `lms-mvn.ps1 -Agent F` (not -Full): 12 classes, 31 tests, all passing.

- FoundationIT 3, SchemaIT 5, AuthorizationTest 4, AuditLogIT 3, CatalogBrowseIT 1, ExamMcqAttemptIT 5, ExamPurchaseIT 1,
  BookCatalogIT 1, BookCategoryIT 3, BookOrderIT 1, OrderFulfillmentIT 1, PaymentVerifyIT 2.

## Open questions

1. Exam modules linked to the old course (`access_mode = ENROLLED_ONLY`) are no longer open to anyone. The M agent's COURSE grant
   replaces that path. If any production row holds ENROLLED_ONLY, the orchestrator decides what to do with it.
2. `web/src/lib/api/client.ts` still has the old course client methods (`/api/v1/courses...`). W owns the web.
