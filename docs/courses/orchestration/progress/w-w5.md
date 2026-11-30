# W5: integration of the web on the real API (phase 3, web)

Branch lms/w5, worktree lms-w (F:\cc-wt\lms-w). Spec: phase3.md section 2 (W5), contracts.md sections 2 and 9. Based on 699704fe.

## Commits

1. `6c616107` shape fixes and the courses switch (items 4 and 5, web side).
2. `bdcd58b0` the sample-data preview store removed (item 1 and 3).
3. this note.

## Built

- **Preview removed (item 1).** `web/src/lib/api/lms/preview/` deleted (store, seed, scenario, sample PDF). `lmsRequest`, `lmsBlob`
  and `lmsUpload` always call the API. The preview bar (`PreviewBar`, role and student switches) is gone from all course pages.
  `lmsPreview` is gone from `lib/config.ts`; `coursesEnabled` is `NEXT_PUBLIC_COURSES` only. `scripts/release-build.sh` still refuses
  `NEXT_PUBLIC_LMS_PREVIEW`. The order result route loses `?simulate=` (page, `OrderResultPage`, `useLmsOrder`); the checkout's
  simulated-failure button is gone. Course link previews no longer check the preview.
- **Store read before deletion.** Every rule of the store was compared with the Java services (see "Shape check" below). The
  refusal keys match: all 40 keys the store uses exist in the API under the same name (`LmsErrors.refuse` adds `courses.errors.`).
- **Switch gating (item 4).** Payment records: no COURSE kind when the switch is off (`payment-records-page.tsx` `kindsFor`).
  Finance: `COURSE_PAYMENTS` and `COURSE_REFUNDS` are dropped from the summary and entries data when the switch is off
  (`lib/api/exam/finance.ts`, `select` of the three hooks). Totals are not changed.
- **Shape fixes (item 5, web side).** The API leaves a null field out of its JSON (only records annotated `ALWAYS` keep it). The web
  checked `=== null` in four places, so a missing value counted as set: `money.ts` (`optionsPastAccess` DAYS branch: a part without
  `dueDays` was never flagged; `discountActive`), `pricing-tab.tsx` (discount end date stayed editable with no discount),
  `item-dialog.tsx` (a material saved without its PDF, an exam without its exam, a class without its video, when the field was
  left out). All now use `== null`.

## Shape check (item 5): API against types.ts

Each route of the store was read against its Java controller and service. Mismatches the web cannot fix (not edited, reported):

| # | Case | API side | Web side |
|---|---|---|---|
| 1 | `GET /api/v1/staff/lms/payments`: `student` is a name string | `money/LmsPaymentReader.java:113-117` and `:171` (`student` is `String`) | `lib/api/lms/staff.ts` `StaffLmsPayment.student: LmsStudentHit`; read as `row.student.name` in `components/lms/staff/courses-list-page.tsx:184`. On the real API the column shows blank. Needs a decision: object in the API, or a string in the web type. |
| 2 | Instructor photos never sent | `learn/LearnCourseReader.java:174-181` (`instructor()` returns `photoUrl` null) | `components/lms/student/course-page.tsx:149` shows the photo when present. Missing on the API. |
| 3 | Staff review list has no `mine` | `community/LmsReviewService.java:134` (`StaffReview`) | `staff.ts` `useStaffCourseReviews` types it as `LmsReview` (`mine` required). No staff screen reads `mine`. Harmless, but the type is wrong for that route. |
| 4 | `recordedByRole` sent on student payments | `money/LmsPaymentReader.java:103-105` (`withoutRecorder` keeps the role) | No web use. Contract 9.6 covers the name only; the role tells a student Master or System Admin took it. Decide whether to drop it. |
| 5 | Null fields omitted (not a bug by itself) | Records without `@JsonInclude(ALWAYS)`: `LmsCourseDraft`, `LmsItemDraft`, `LmsPdfRef`, `LmsStaffCourse` (`publishedAt`, `stagedBy`, `stagedAt`), `StaffRow` (`nextDueOn`, `accessEndsAt`), `LmsPaymentView` (`recordedBy`, `voidedAt`), `Change` (`before`, `after`), `YoutubeCheck` | Fixed where the web compared with `null` (above). Other checks use truthiness or `undefined`. |

Derived behaviour that differs from the store (the API is the target; listed so the orchestrator can decide):

- Question daily limit counts deleted questions (`community/LmsQuestionService.java`, `askedToday`; the store dropped them).
- Staff answers by a Master or System Admin are shown as "Centre team" (`LmsQuestionService.java:256`); the store showed the staff name.
- Watch report `opened` counts only progress rows with `last_opened_at` (`learn/LearnWatchService.java`); the store counted any row.
- Staff course list `income` includes payments of revoked enrolments (`staff/LmsCourseService.java` `LIST_SQL`, lines 47-50); the store
  excluded revoked enrolments.
- Progress ranges are clamped to the class length (`learn/LearnItemService.java`, `clamp`).
- Staff course list is newest first (`LmsCourseService.java:96`); the store listed oldest first.
- Enrol and favourite on an archived course: the API refuses (`LearnCatalogueService.publishedDraft`); the store allowed it.
- A course the signed-in Instructor does not teach: 403 "Access is denied." (`LmsStaffSupport.java:51`); the store sent
  `courses.errors.forbidden`. The web shows its generic forbidden text.

## Items 2 to 6

- **Item 2 (tests moved):** no test imported the preview store (lms tests mock the hooks). Nothing moved; nothing deleted.
- **Item 3:** `grep -rn "lms/preview\|lmsPreview\|PreviewBar\|usePreviewState" src tests` finds nothing.
- **Item 6 (report only):** all five exist. Cover upload: `components/lms/staff/details-tab.tsx` (`LmsFileDrop`). "Give a course"
  card on `/staff/enrol`: `app/(staff)/staff/enrol/page.tsx` `GiveCourseCard`, shown with the switch on. Courses in staff quick
  search: `components/shell/staff-quick-search.tsx` (lines 85 and 105). Link previews on course pages: `app/(site)/courses/[id]/page.tsx`
  `generateMetadata`. Per-class watch report on the Students tab: `components/lms/staff/students-tab.tsx` (`useWatchReport`, rows
  at lines 61-72).

## Tests

- New file `web/tests/lms/w5-switch-and-shape.test.tsx` (7 tests): Payment records with the switch off (no COURSE option) and on
  (control); Finance entries with the switch off (no "Course payments" or "Course refunds") and on (control); the item dialog with a
  material that has no `pdf` key (save disabled) and with one (enabled); the pricing tab's discount end date locked when
  `discountPercent` is absent.
- `tests/lms/money.test.ts`: two cases added (a DAYS option part without `dueDays`; a discount without a percent). No test removed.
- Full `npx vitest run --maxWorkers=2`: before (phase start, 699704fe) **347 files, 2363 tests, 1 failed**; after commit 2
  **348 files, 2372 tests, 1 failed**. The one failure both times is `tests/ws4/pdf-viewer.test.tsx` "ships a worker that matches the
  installed pdfjs-dist version", the same pre-existing failure W2 and W3 recorded (vendored worker against the installed pdfjs-dist).
- Targeted run after commit 1: `tests/lms`, `tests/finance`, `tests/staff-offline-admission/payment-records.test.tsx`, `tests/stu-lms`:
  27 files, 235 tests, all passed.
- `npx tsc --noEmit -p .`: clean (no output apart from .next).
- `npm run lint`: 3 errors and 8 warnings in the whole web app. None is in a file this slice touched. The errors: `module` assigned in
  `app/(staff)/staff/enrolments/page.tsx` and `components/staff/catalog/roster-tab.tsx` (no-assign-module-variable), and a setState in
  an effect in `components/student/catalog/my-exams-page.tsx`. The warning in `course-page.tsx` (unused `CalendarDays`) was already in
  HEAD and is left alone.
- Build: `npm run build` (Turbopack) fails before compiling: `Symlink [project]/node_modules is invalid, it points out of the
  filesystem root`. The node_modules junction to the main checkout is the cause (environment, not the code). The same code with
  `NEXT_PUBLIC_COURSES=1 NEXT_PUBLIC_LMS_PREVIEW= npx next build --webpack` compiles and finishes (exit 0; the course routes are in the
  route list). Please run the Turbopack build in a checkout with its own node_modules.

## Open questions

1. Shape mismatch 1 (staff payment `student`): which side changes?
2. Shape mismatches 2 to 4: API changes, as listed.
3. Whether the derived differences above should follow the store or the API (the API was taken as correct throughout).
