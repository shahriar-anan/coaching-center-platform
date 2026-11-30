# Phase 3: integration slices (S4, M4, C4, W4, W5)

Written 29 Nov 2026 after the halt review (ORCHESTRATOR-STATUS.md). Shahriar approved the revised phase 3 and the recommendations
Q1 to Q4 on 29 Nov. Read with README.md (rules, runner), contracts.md (section 9 is new) and your phase 2 spec.

## 1. Order

| Step | Who | What | Check |
|---|---|---|---|
| 3.1 | Orchestrator | Merge `demo/client-review` into `lms/integration` (11 conflicts, keep both sides). | Compiles; web typecheck. |
| 3.2 | Orchestrator | Fix `LmsReminderJobIT` and `LmsFinanceIT`; gate 2 again with `-ResetDb`, web full, lint, typecheck, build. | Gate 2 green. |
| 3.3 | **S4, M4, C4, W4 in parallel** | The gaps G1 to G7 and Q4, each agent in its own area (section 2). | Each agent's slice tests. |
| 3.3m | Orchestrator | Merge S4, C4, M4, W4 in that order; API full (`-ResetDb`) after M4; web full after W4. | Green. |
| 3.4 | **W5**, then orchestrator | W5 removes the preview store and wires everything to the API; orchestrator runs the dev API and web and builds a course by hand, SSLCommerz sandbox. | Gate 3 run. |
| 3.5 | Shahriar | Browser check of every course screen. | His approval. |

Agents start 3.3 only after 3.2 is green, from the new `lms/integration` tip.

## 2. Slices

**Every slice** (lessons from gate 2):

- Test databases are reused and some tests commit rows. Assert only on rows the test made (filter by id) or compare before and after; never expect a whole table, report total or job output to be empty or exact.
- A `@Primary` test bean for an interface that already has a primary bean breaks the context; use `@MockitoBean` on the concrete class.
- Web: a page whose tree uses `useSearchParams` (`RequireStudent` does) needs a `Suspense` boundary in `page.tsx`, or the build fails. Read the guide in `web/node_modules/next/dist/docs/` before writing Next.js code.
- Accounting is merged: Payment records kinds are ONLINE, DIRECT, FEE, COURSE, STAFF (CLASS and OTHER are gone).

### S4 (staff authoring), owns `lms/staff/**` and its tests

1. **G5:** the staff file route lets any `LMS_READ` user read any stored course file by name. An Instructor (no `LMS_EDIT`) may read
   only files of courses whose live version or staged draft names their linked profile; others keep today's rule. 403 otherwise.
2. **Q4:** `GET` exam options takes `q` (contracts 9.2): case-insensitive match on the English or Bangla title, still at most 100
   rows per kind, newest first. Without `q` the answer is unchanged.

Tests: extend the S ITs (Instructor reads own course file, refused on another course; `q` filters both kinds).

### M4 (money and access), owns `lms/money/**`, `offline/PaymentRecord*` (course rows only), their tests

This is real-money code on the accounting version of `PaymentRecordService` (it went live 28 Nov). Every existing Payment records
and finance test stays green.

1. **G1:** Payment records gains kind `COURSE`: office course payments (`lms_payments` with an office method, not refunds) listed,
   filtered and corrected through `payment_edits` as the other kinds are (rows select, `KINDS`, income list, current, apply, person,
   payload). Online SSLCommerz rows are listed but not editable. Applying a correction keeps the enrolment's standing right: call
   `LmsExamGrants.sync` in the same transaction, as every money write does. Permission as the other office kinds (`LMS_PAYMENT_RECORD`
   to propose, Master Admin to approve).
2. **G6:** `recordedBy` on course payments (student and staff views) is the staff name from `admin_profiles.full_name` (as Payment
   records does), empty string when missing, null for online payments.
3. **G3:** `GET /api/v1/staff/lms/students/{id}/enrolments` (contracts 9.1), `LMS_READ`. An Instructor gets 403.

Tests: a Payment records IT for the course kind (list, propose, approve, standing and grants after), names on payments, the new route.

### C4 (community and notices), owns `lms/community/**`, and in `exams/StudentInboxService.java` only the course block, its tests

1. **G4:** `NoticeView` gains `course` (contracts 9.3), filled for every `COURSE_*` notice from the notice's stored course id (and item
   id where the kind has one: `COURSE_NEW_ITEM`, `COURSE_QA_ANSWERED`). Exam notices are unchanged; every inbox test stays green.

Tests: a course notice in the inbox carries the block; an exam notice has `course: null`.

### W4 (web), owns `web/**` except `web/src/lib/api/lms/preview/**`

Bangla copy natural, matching existing terms (কোর্স, ক্লাস, কিস্তি, …), never a literal translation.

1. **G2:** the web still has one source `COURSES` (`lib/api/exam/finance.ts`, the finance page's stream groups, `finance-theme.tsx` colour `--fin-src-9`, en and bn `finance.ts`). Replace it with `COURSE_PAYMENTS` (income) and `COURSE_REFUNDS` (expense, a new colour `--fin-src-10` in all three theme blocks), with labels in en and bn.
2. **G7:** every `courses.errors.*` key in `progress/s-s2.md` note 4 and the refusal keys in `progress/m-m3.md` (decision 5) exists in
   en and bn `courses.ts`.
3. **G1 web:** the merge already lists kind `COURSE` in Payment records; check and complete the label (en, bn), the row, its link and the correction form as the other office kinds.
4. **G6 web:** show `recordedBy` on course payment rows; empty means "Staff".
5. **G3 web:** the Courses section on `/staff/students/[id]` reads the new route (types already in `types.ts`).
6. **G4 web:** course notices link to `/courses/{id}` or, with `itemId`, `/courses/{id}/learn/{itemId}`; add `itemId` to `NoticeCourse`.
7. **Q4 web:** a search box in the course editor's exam picker, sending `q` (debounced).

Tests: `npx tsc --noEmit -p .`, `npx vitest run tests/lms` and the touched test files; lint on touched files.

### W5 (web, after 3.3m), same ownership plus `web/src/lib/api/lms/preview/**`

1. Delete `web/src/lib/api/lms/preview/`, the preview bar and `lmsPreview`; keep the release-build refusal of
   `NEXT_PUBLIC_LMS_PREVIEW`. `lmsRequest` always calls the API. Drop the `?simulate=` parameter of the order result page.
2. Tests that used the sample store move to mocked `fetch` (as the exam tests do) or are deleted when they only tested the store.
3. Grep finds no `preview` import under `web/src`; full vitest, lint, typecheck, `npm run build` with `NEXT_PUBLIC_COURSES=1`.

4. With the courses switch off (`coursesEnabled` false), Payment records offers no `COURSE` kind or filter and Finance lists no course
   source (the API still names them). Add a test for each.
5. **Shape check:** compare every type in `lib/api/lms/types.ts` and every request body the web sends with the API's Java records and
   controllers (field names, nulls: the API **omits** null fields, enum values, query parameters, paging). Fix the web where the web is
   wrong; list in the report each case where the API is wrong or missing, with file and line. The API is not W5's to edit.
6. **Report only, do not build:** for each of these plan items say whether it exists and where: course cover upload; the course section
   or link on `/staff/enrol`; courses in staff quick search; link previews on course pages; the per-class watch report on the Students tab.

## 3. Decisions already made (do not reopen)

- Q1: `downloadable` off hides only the Download button; the server keeps serving the file inline. Nothing to build.
- Q2: staff name on course payments (G6), on staff pages only; students are not shown it (30 Nov).
- Q3: overdue notice once per part. Nothing to build.
- Q4: search box in the exam picker.
- Finance source names are M's: `COURSE_PAYMENTS` (income), `COURSE_REFUNDS` (expense). W2's `COURSES` is dropped.
- Course instructor pay goes through the Accounting section; nothing to build.
