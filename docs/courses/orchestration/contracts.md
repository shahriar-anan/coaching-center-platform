# Course API contract

The shapes are `web/src/lib/api/lms/types.ts` (stage U). This file adds what the types do not say: paths, ids, errors, uploads, the
switch, permissions and notice kinds. The preview store (`web/src/lib/api/lms/preview/store.ts`) shows the intended behaviour of every
route; read it when a rule here is short. Rules that differ from the preview are marked **(API)**.

## 1. General

- JSON field names exactly as `types.ts`. Money as JSON numbers (BDT, two decimals at most). Days `YYYY-MM-DD` (Dhaka). Instants ISO
  UTC.
- **Ids are UUID strings everywhere (API).** The web makes new section, item and option ids with `crypto.randomUUID()`; the server
  rejects a draft whose ids are not UUIDs (400) and never rewrites them, so progress and Q&A keep pointing at the same item.
- Lists are plain arrays (no paging) unless stated; course counts are small.
- Signed-in student routes need role STUDENT; a staff token gets 403.

## 2. Errors

| Case | Status | Body |
|---|---|---|
| A rule refuses the action (any `courses.errors.*` case in the preview store) | 409 | `code: "LMS_REFUSED"`, `message: "courses.errors.<key>"` |
| A malformed request (bad id, missing field, wrong type) | 400 | `VALIDATION_FAILED` as today, field errors as today |
| No permission | 403 | `ACCESS_DENIED` as today |
| Not signed in | 401 | as today |
| No such course, item, enrolment, or a draft course read by a student | 404 | `RESOURCE_NOT_FOUND` as today |
| Courses switched off | 404 | `RESOURCE_NOT_FOUND`, for every route below |

The web shows `t(message)` when the message starts with `courses.`. The keys are the `errors` block of
`web/src/i18n/messages/bn/courses.ts`; a new refusal needs a key there (W adds it; the agent lists it in its report).
`lms/LmsErrors.refuse("<key>")` (F) throws the 409.

## 3. Routes by workstream

### Public and student, P

| Method and path | Returns |
|---|---|
| `GET /api/v1/lms/categories` | `LmsCategory[]` with published counts, categories with none left out |
| `GET /api/v1/lms/courses?category=&q=` | `LmsCourseCard[]`, published only |
| `GET /api/v1/lms/courses/{id}` | `LmsCourseDetail`; anonymous allowed; archived only for an enrolled student |
| `GET /api/v1/lms/courses/{id}/routine.pdf` | the routine PDF (watermarked copy as other student PDFs) |
| `POST /api/v1/lms/courses/{id}/enrol` | free course only, 204 |
| `GET /api/v1/me/lms/courses` | `LmsMyCourse[]` |
| `GET /api/v1/me/lms/items/{id}` | `LmsItemDetail` |
| `GET /api/v1/me/lms/items/{id}/play` | `LmsPlay` (token from `play-token.ts` rules, ported) |
| `POST /api/v1/me/lms/items/{id}/progress` | body `LmsProgressReport`, returns `LmsProgressResult` |
| `GET /api/v1/me/lms/items/{id}/file?attachment=N` | the item's PDF, or attachment N |
| `PUT` / `DELETE /api/v1/me/favourites/courses/{id}` | 204 |
| `GET /api/v1/lms/courses/{id}/reviews` | `LmsReview[]` (approved, plus the student's own) |
| `GET /api/v1/staff/lms/courses/{id}/watch` | `LmsWatchRow[]` |

### Staff authoring, S

| Method and path | Returns |
|---|---|
| `GET /api/v1/staff/lms/courses` | `LmsStaffCourseRow[]` (an Instructor sees only courses linked to them) |
| `POST /api/v1/staff/lms/courses` | body `LmsCreateCourse`, returns `{ id }` |
| `GET /api/v1/staff/lms/courses/{id}` | `LmsStaffCourse` (with `changes`) |
| `PUT /api/v1/staff/lms/courses/{id}/draft` | body `LmsCourseDraft`, returns `LmsStaffCourse` |
| `POST /api/v1/staff/lms/courses/{id}/publish` / `discard` / `archive` / `restore` | `LmsStaffCourse` |
| `DELETE /api/v1/staff/lms/courses/{id}` | 204 |
| `POST /api/v1/staff/lms/uploads` **(API)** | multipart `file` (PDF, 25 MB) or image (cover, instructor photo, 5 MB) with `kind=PDF|IMAGE`; returns `{ storedName, name, byteSize, url }` |
| `GET/POST /api/v1/staff/lms/categories`, `PUT/DELETE /api/v1/staff/lms/categories/{id}`, `POST /api/v1/staff/lms/categories/order` | as the preview |
| `GET/POST /api/v1/staff/lms/instructors`, `PUT /api/v1/staff/lms/instructors/{id}` | as the preview |
| `GET /api/v1/staff/lms/instructor-accounts` | `LmsStaffInstructorAccount[]` (active staff Instructor users) |
| `GET /api/v1/staff/lms/youtube?url=` | `LmsYoutubeCheck` (YouTube oEmbed, server side) |
| `GET /api/v1/staff/lms/exam-options?q=` | `LmsExamRef[]` (published exams and packages) |

### Money and access, M

| Method and path | Returns |
|---|---|
| `POST /api/v1/lms/orders` | body `LmsOrderRequest`, returns `LmsOrderStarted` (`redirectUrl` is SSLCommerz's gateway page) |
| `GET /api/v1/lms/orders/{tranId}` | `LmsOrderResult` (the student's own order; asks SSLCommerz again while it is `INITIATED`, as exam orders do) |
| `GET/POST /api/v1/course-orders/{tranId}/return`, `POST /api/v1/course-orders/{tranId}/ipn` | SSLCommerz callbacks; return redirects to `/courses/{id}/checkout/result?tran=` |
| `GET /api/v1/me/lms/payments` | `LmsPayment[]` |
| `GET /api/v1/me/lms/payments/{id}/receipt.pdf` **(API)** | the receipt |
| `GET /api/v1/staff/lms/courses/{id}/enrolments` | `LmsStaffEnrolmentRow[]` |
| `GET /api/v1/staff/lms/enrolments/{id}` | `LmsStaffEnrolment` |
| `POST /api/v1/staff/lms/enrolments/{id}/payments` | body `LmsRecordPayment` |
| `POST /api/v1/staff/lms/enrolments/{id}/extend` / `revoke` / `refund` | as the preview |
| `POST /api/v1/staff/lms/payments/{id}/void` / `reviewed` | as the preview |
| `GET /api/v1/staff/lms/payments?review=TO_REVIEW` | `LmsPayment[]` plus `student` |
| `POST /api/v1/staff/lms/grants` | body `LmsGrantRequest`, returns `LmsGrantResult` |
| `GET /api/v1/staff/lms/students?q=` | `LmsStudentHit[]` (2+ characters) |
| `GET /api/v1/staff/lms/batches` | `LmsBatchHit[]` (offline batches with their active admissions) |

### Community and notices, C

| Method and path | Returns |
|---|---|
| `GET/POST /api/v1/me/lms/items/{id}/questions`, `DELETE /api/v1/me/lms/questions/{id}` | as the preview |
| `POST /api/v1/me/lms/courses/{id}/review` | body `{ rating, comment }` |
| `GET /api/v1/staff/lms/courses/{id}/questions`, `POST /api/v1/staff/lms/questions/{id}/answers`, `POST /api/v1/staff/lms/questions/{id}/hide` | as the preview |
| `GET /api/v1/staff/lms/courses/{id}/reviews`, `POST /api/v1/staff/lms/reviews/{id}/moderate` | as the preview |
| `GET/POST /api/v1/staff/lms/courses/{id}/announcements` | as the preview |

## 4. Who may do what

Permissions (F adds them to `Permissions.java` and grants them in `LmsPermissionContributor`):

| Permission | Master Admin | System Admin | Instructor |
|---|---|---|---|
| `LMS_READ` (staff course pages) | yes | yes | yes (own courses only, checked in the service) |
| `LMS_EDIT` (create, save draft, categories, instructors, uploads, discard) | yes | yes | no |
| `LMS_PUBLISH` (publish, archive, restore, delete) | yes | no | no |
| `LMS_GRANT` (grants, extend, revoke, custom plan) | yes | no | no |
| `LMS_PAYMENT_RECORD` (office payment) | yes | yes | no |
| `LMS_PAYMENT_VOID` (void, mark reviewed) | yes | no | no |
| `LMS_REFUND` | yes | no | no |
| `LMS_QA_ANSWER` | yes | yes | yes (own courses only) |
| `LMS_QA_MODERATE` (hide questions, moderate reviews, announcements) | yes | yes | no |

## 5. The course switch

`app.courses.enabled` (env `COURSES_ENABLED`, default `false`). Off: every route above answers 404 and jobs do nothing (F's
`LmsSwitchFilter`, as `OfflineAdmissionSwitchFilter`). Tests that need it set the property on the class. The web's
`NEXT_PUBLIC_COURSES` must match.

## 6. Storage of a course (decided 25 Nov for the parallel build)

- `lms_courses` holds the **live draft** and the **staged draft** as JSONB (`LmsCourseDraft`), plus copies of the fields lists need
  (titles, category, price, popular, status). S writes them; everyone reads them through `LmsDrafts` (F).
- `lms_items` is an index of every item that was ever live: id, course, section id, kind, free, available-from, exam ref, duration,
  `removed_at`. S rewrites it on publish (upsert, and `removed_at` for items gone from the live draft). Progress, questions and
  exam grants point at it, so removing an item keeps their rows (plan section 9).
- Reviews, favourites and announcements of courses get their own tables (`lms_reviews`, `lms_favourites`, `lms_announcements`) rather
  than new columns on the exam tables. **This replaces plan section 5's `course_id` on `live_exam_reviews` and `student_favourites`.**

## 7. Notices and mail (C implements, others call)

F declares `lms/LmsNotices` with one method per event; the F default writes nothing. C implements it. Kinds (F adds them to the
check constraints in V108, re-created from their last definition):

- Student notices: `COURSE_ENROLLED`, `COURSE_PAYMENT_RECEIVED`, `COURSE_INSTALMENT_DUE_SOON`, `COURSE_INSTALMENT_DUE_TODAY`,
  `COURSE_INSTALMENT_OVERDUE`, `COURSE_LOCKED`, `COURSE_UNLOCKED`, `COURSE_ACCESS_ENDING`, `COURSE_NEW_ITEM`, `COURSE_QA_ANSWERED`,
  `COURSE_ANNOUNCEMENT`.
- Mail: `COURSE_RECEIPT`, `COURSE_INSTALMENT_DUE_SOON`, `COURSE_INSTALMENT_OVERDUE`, `COURSE_LOCKED`.
- Staff notifications: `COURSE_CHANGES_WAITING`, `COURSE_QUESTION`, `COURSE_PAYMENT_TO_REVIEW`.

W renders the student notice kinds on the notices page and the staff kinds in the staff bell.

## 9. Phase 3 additions (29 Nov, see phase3.md)

1. `GET /api/v1/staff/lms/students/{id}/enrolments` (M), `LMS_READ`, Instructor 403: `LmsStudentEnrolment[]` as in `types.ts`
   (`LmsStaffEnrolmentRow` plus `courseId`, `courseTitleEn`, `courseTitleBn`), newest first.
2. Staff exam options (S) take an optional `q`: title match in en or bn, at most 100 per kind.
3. Student inbox `NoticeView` (C) gains `course: { id, titleEn, titleBn, itemId } | null`; `itemId` is null unless the kind names an
   item. The web's `NoticeCourse` gains `itemId: string | null`.
4. Finance sources: `COURSE_PAYMENTS` (income) and `COURSE_REFUNDS` (expense).
5. Payment records kind `COURSE` (office course payments editable; online rows read-only).
6. `recordedBy` on course payments, **staff views only**: staff name (`admin_profiles.full_name`), `""` when missing, `null` for online
   payments. Student views (`/me/lms/payments`, receipts) never send it (Shahriar, 30 Nov).

## 8. The foundation as built (agent F, merged 25 Nov as `a18f8723`)

Read `progress/f-f1.md` to `f-f3.md`. In short:
- Package `com.coachingcenter.api.lms`: `LmsSwitch`, `LmsSwitchFilter`, `LmsPermissionContributor`, `LmsErrors` (use
  `throw LmsErrors.refuse("<key>")`, code `LMS_REFUSED`), draft records (`LmsCourseDraft` and the rest) and enums, `LmsDrafts`
  (JSONB read and write; it does not write the list columns of `lms_courses`, S does), `LmsStanding` (port of `money.ts`,
  `BigDecimal` and `LocalDate`), `LmsEnrolmentReader`, `LmsAccess`, and the interfaces `LmsNotices` and `LmsExamGrants` with default
  beans.
- **No JPA entities for the lms tables.** The shared classes use JDBC. Each agent adds the entities or JDBC code it needs, in its own
  package.
- Test helpers: `LmsTestData` (test sources, package `lms`). Add methods only at the end of the class.
- Old course code is gone (`courses` package, course catalog routes, course purchases, `ENROLLED_ONLY` exam-module access). Production
  had no rows on those paths (checked 25 Nov).
