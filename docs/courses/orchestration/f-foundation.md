# Workstream F: clean-up and foundation (phase 1)

Agent F works alone; every other workstream waits for it. Read [README.md](README.md) and [contracts.md](contracts.md) first.

## F1. Remove the old course system (plan stage 0)

The pre-exam-site course LMS is dead and its tables are empty in production. Remove its **code** and keep every **table** (V2 to V13
stay, nothing is dropped) and everything about **books**.

- Delete the `courses` package (`api/src/main/java/com/coachingcenter/api/courses/**`) and its tests (`api/src/test/java/.../courses/**`).
- `catalog/`: remove the course routes of `CatalogController` (`/api/v1/catalog/course-categories`, `/catalog/courses`,
  `/catalog/courses/{id}`, `/catalog/courses/{id}/lectures/{lectureId}`, `/catalog/courses/{id}/materials/{materialId}`,
  `/me/courses`, `/me/courses/{courseId}/progress`), the course parts of `CatalogService`, `ContentAccessService` if it serves only
  courses, `LectureProgress*`, and the tests `CatalogCourseReadIT`, `ContentAccessIT`, `LectureProgressIT`. Keep the book routes
  and the exam-module routes.
- `purchases/`: remove `CourseRosterService` and the course-enrolment purchase paths (`COURSE_ENROLLMENT` payments, `Enrollment`
  use) but keep book orders and their payment verification working. Remove course purchase tests (`CoursePurchaseIT` and the like).
- `files/`: remove course-material access from `FileAccessService` and `FileController`; book files stay.
- `exams/ExamAccessService`, `exams/ExamModuleService`: remove what reads the old `courses` table; the old exam-module API itself stays.
- `Permissions.java`: remove `COURSE_READ`, `COURSE_MANAGE`, `COURSE_PRICE`, `COURSE_CLOSE`, `COURSE_DELETE`, `CONTENT_READ`,
  `ENROLLMENT_GRANT` and their grants, if nothing else uses them. Keep book permissions.
- `common/audit/AuditLogIT`: remove the deleted routes from the route list.
- Done when: it compiles; `grep` finds no route above and no import of the removed classes; book tests pass (`Book*IT`).

## F2. Schema `V108__lms_foundation.sql`

New tables, prefix `lms_`, `TIMESTAMPTZ`, UUID keys, checks as in the plan. Additive only: the previous release must run on it.

| Table | Columns (main) |
|---|---|
| `lms_categories` | id, title_en, title_bn, position, created_at, updated_at, deleted_at |
| `lms_instructors` | id, name_en, name_bn, bio_en, bio_bn, photo_stored_name, user_id (FK users, null), created_at, updated_at, archived_at |
| `lms_files` | id, stored_name (unique), original_name, content_type, byte_size, kind (`PDF`, `IMAGE`), uploaded_by, uploaded_at |
| `lms_courses` | id, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), live_draft JSONB, staged_draft JSONB null, staged_by, staged_at, published_at, published_by, title_en, title_bn, category_id (FK), price, popular, created_by, created_at, updated_at, version |
| `lms_change_log` | id, course_id, changes JSONB, published_by, published_at |
| `lms_items` | id (UUID from the draft), course_id, section_id, kind (`CLASS`, `EXAM`, `MATERIAL`), free, available_from, duration_minutes, exam_id null, module_id null, first_live_at, removed_at |
| `lms_enrolments` | id, course_id, student_id, source (`ORDER`, `MANUAL`, `BATCH`), plan (`FULL`, `INSTALMENT`, `CUSTOM`, `FREE`), option_id null, list_price, discount_percent, agreed_total, started_at, access_ends_at null, revoked_at, revoked_by, revoke_reason, extended_by, extended_at, batch_id null, created_by, version; unique live enrolment per student and course (partial index `revoked_at IS NULL`) |
| `lms_instalments` | id, enrolment_id, seq (1 to 24), amount (> 0), due_on DATE; unique (enrolment_id, seq) |
| `lms_orders` | id, student_id, course_id, enrolment_id null, purpose (`FULL`, `INSTALMENT`, `BALANCE`), option_id null, amount, list_price, currency `BDT`, method `SSLCOMMERZ`, tran_id (unique), status (`INITIATED`, `SUCCEEDED`, `FAILED`, `CANCELLED`), val_id, created_at, updated_at; one `INITIATED` per student and course (partial unique index) |
| `lms_payments` | id, enrolment_id, order_id null, amount (> 0), method (`SSLCOMMERZ`, `CASH`, `BKASH`, `NAGAD`, `ROCKET`, `BANK`), reference, paid_on DATE, receipt_no (unique), note, refund boolean, recorded_by null, recorded_by_role null, review_status (`NONE`, `TO_REVIEW`, `REVIEWED`), reviewed_by, reviewed_at, voided_at, voided_by, void_reason, created_at |
| `lms_progress` | student_id, item_id (FK lms_items), course_id, seconds JSONB (merged ranges), done, done_at, last_opened_at; PK (student_id, item_id) |
| `lms_questions` | id, course_id, item_id, student_id, body (≤ 1000), hidden, hidden_by, hidden_at, created_at, deleted_at |
| `lms_answers` | id, question_id, author_id, author_role, body, created_at |
| `lms_reviews` | id, course_id, student_id, rating 1 to 5, comment, status (`PENDING`, `APPROVED`, `HIDDEN`), featured, moderated_by, moderated_at, created_at, updated_at; unique (course_id, student_id) |
| `lms_favourites` | student_id, course_id, created_at; PK both |
| `lms_announcements` | id, course_id, title_en, title_bn, body_en, body_bn, created_by, created_at |

Changes to existing tables (re-create each check from its **last** definition in the migrations, as V84 does):

- `live_exam_grants.source` gains `COURSE`; new column `lms_enrolment_id UUID NULL REFERENCES lms_enrolments`.
- `student_notices.kind`, `exam_outbound_mail.kind`, staff notification kinds (if constrained): add the kinds of contracts §7.
- `payment_edits.kind` gains `COURSE`.

## F3. Shared code in `com.coachingcenter.api.lms` (public classes, used by S, P, M, C)

| Class | What |
|---|---|
| `LmsSwitch`, `LmsSwitchFilter` | `app.courses.enabled`; off → 404 for every contract route (contracts §5). Property in `application.properties` (`app.courses.enabled=${COURSES_ENABLED:false}`). |
| `LmsPermissionContributor` | contracts §4. Constants added to `Permissions.java`. |
| `LmsErrors` | `refuse(key)` → 409 `LMS_REFUSED` with `message = "courses.errors." + key`, through the existing `ApiExceptionHandler`. |
| `LmsDraft` records | Java records mirroring `LmsCourseDraft`, `LmsSectionDraft`, `LmsItemDraft`, `LmsPaymentOption`, `LmsOptionPart`, `LmsAccessRule`, `LmsPdfRef`, `LmsExamRef` (Jackson, field names as types.ts). |
| `LmsDrafts` | read/write the live and staged drafts of a course (JSONB ↔ records); `liveCourse(id)`, `liveItems(courseId)`, item lookup by id across live courses. |
| `LmsStanding` | Port of `web/src/lib/api/lms/money.ts`: `dhakaToday`, `addDays`, `discountActive`, `discounted`, `resolveOption`, `accessEndDay`, `optionsPastAccess`, `standing` (statuses, part states, `nextDue`, `locksOn`), `opensPaidItems`. Same results as the TS for the same inputs. |
| `LmsEnrolmentReader` | the live enrolment of a student on a course, its parts and its paid total (non-voided payments, refunds subtracted); `standingOf(enrolment)`. |
| `LmsAccess` | the item state of contracts/types (`OPEN`, `SOON`, `SIGN_IN`, `BUY`, `OVERDUE`, `ENDED`) for (item, student or anonymous, now), as `itemState` in the preview store. |
| `LmsNotices` | interface; a default bean that only logs; C replaces it with `@Primary`. Methods (ids, amounts and days only, no entities): `enrolled`, `paymentReceived`, `instalmentDueSoon`, `instalmentDueToday`, `instalmentOverdue`, `locked`, `unlocked`, `accessEnding`, `newItems`, `questionAsked`, `questionAnswered`, `announcement`, `courseChangesWaiting`, `paymentToReview`. |
| `LmsExamGrants` | interface; default bean does nothing; M replaces it with `@Primary`. Methods: `grantForEnrolment(enrolmentId)` (paid exam items of the course), `ensureFreeGrant(studentId, itemId)` (a free-in-course exam opened by a signed-in student), `sync(enrolmentId)` (revoke or restore the course's own grants after a payment, void, refund, revoke or extend). |
| `LmsClock` | none: use the app `Clock` bean as the rest of the API does. |

Tests (test sources, package `lms`): `LmsSchemaIT` (migration, checks, unique indexes), `LmsStandingTest` (the cases of plan
section 7: discount remainder, past fixed dates folded, lock day = due + grace + 1, overdue in grace, ended, revoked, completed),
`LmsAccessTest`, `LmsSwitchIT`, and `LmsTestData` (JDBC helpers to insert a category, a course with a live draft and its
`lms_items`, an enrolment with parts, a payment) for every agent's tests.

## F4. Finish

1. Run your classes, then **once** `-Agent F -Full`. Report the totals.
2. Progress notes `progress/f-f1.md`, `f-f2.md`, `f-f3.md`; one commit per part.
3. Report: what was removed, anything kept on purpose, anything the contract needs changed.
