# W4: phase 3 web integration (agent W4, 29 Nov 2026)

Branch lms/w4, worktree lms-w (under cc-wt). Spec: phase3.md section 2 (W4), contracts.md section 9. Built on lms/integration at 5cae9bbe.
Owns web/** except web/src/lib/api/lms/preview/**; the preview store was not touched.

## Built (the seven items of phase3.md W4)

1. **G2, finance sources.** `COURSES` is replaced by `COURSE_PAYMENTS` (income) and `COURSE_REFUNDS` (expense) in
   `lib/api/exam/finance.ts` (`FINANCE_SOURCES`, `INCOME_SOURCES`, `EXPENSE_SOURCES`), the finance entries page's "online" stream group
   (refunds listed there too, as they belong to the online course stream), `finance-theme.tsx` (`SOURCE_COLOR`, and a new `--fin-src-10`
   in all three theme blocks), and the en and bn `finance.ts` source labels ("Course payments" / "কোর্স ফি", "Course refunds" /
   "কোর্সের ফেরত").
2. **G7, refusal keys.** Nothing to add. Every key in s-s2.md note 4 and m-m3.md decision 5 exists in en and bn `courses.ts`
   (checked by script). The 40 keys the API passes to `refuse("...")` (grep of `api/src/main/java`) also exist in both files, and every
   `courses.errors.*` key the web or the preview store uses does too.
3. **G1 web, Payment records COURSE.** The kind, its label, the row's link ("Open courses" for an online course row), the edit
   button for an office row and the correction dialog were already there, through the generic path. Added: the `COURSE` item type
   (`ItemType` in `payment-records.ts`) and its item label in en and bn ("Course" / "কোর্স"), so a course row reads "Course: <title>".
   The correction posts to `/api/v1/payment-records/course/{id}/edits`; the API upper-cases the kind (`PaymentRecordService`, propose).
4. **G6 web, recordedBy.** New `components/lms/shared/taken-by.ts` (`takenByLabel`): a name shows as the name; `""` shows as "Staff"
   (`courses.staff.byStaff`); `null` is an online payment. Used on the staff enrolment page's payment rows (null keeps "Online"), the
   staff review list ("Taken by"), and the student's Course payments card (new line "Taken by {name}" / "গ্রহণ করেছেন {name}", office
   payments only).
5. **G3 web, student Courses section.** Already reads `GET /api/v1/staff/lms/students/{id}/enrolments` through
   `useStudentEnrolments` with the `LmsStudentEnrolment` type from types.ts, and links each row to the enrolment page. No source change;
   a test now covers it.
6. **G4 web, course notices.** `NoticeCourse` gains `itemId: string | null`. `noticeHref` in `notice-kind.ts`: a course kind with an item
   opens `/courses/{id}/learn/{itemId}`; other course kinds open `/courses/{id}`; the money and access kinds still open `/my-courses`.
   The fixture `tests/stu-lms/notice-kind-rows.test.tsx` now carries `itemId`, and the two item kinds are asserted with an item.
7. **Q4 web, exam picker search.** The existing search box in the item dialog's exam picker (`item-dialog.tsx`) now sends `q` after a
   300 ms pause (the same pattern as the enrolment student search). An empty box asks for the unchanged list.

## Tests and checks (real results)

- `npx tsc --noEmit -p .`: exit 0, no errors (run three times: after the source changes, after the test edits, and at the end).
- `npx eslint` on every changed and new file: no findings.
- Suites run after the last change (`npx vitest run tests/lms tests/finance tests/staff-offline-admission tests/stu-lms tests/accounting`):
  60 files, 415 tests, all passed. That includes `tests/lms` (all files, including the new `w4-web.test.tsx`, 10 tests) and
  `tests/stu-lms/notice-kind-rows.test.tsx` (45), `tests/staff-offline-admission/payment-records.test.tsx` (11).
- Before the new tests, a wider run (`tests/lms tests/finance tests/staff-offline-admission tests/stu-lms tests/accounting tests/ws-p4
  tests/ws6a tests/ws9-ops`): 74 files, 515 tests, all passed.
- New tests (`tests/lms/w4-web.test.tsx`): `takenByLabel` (name, empty, null), enrolment payment rows (name, Staff, Online), the Course
  payments card line, the exam picker debounce (fake timers: only "" and "ban" are sent), finance labels in both languages and the
  `--fin-src-10` theme (three blocks), the course kind labels, the Courses section link.
- New case in `tests/staff-offline-admission/payment-records.test.tsx`: an office course row is editable and an online course row is
  read-only with a link to `/staff/courses`.
- Not run: `npm run build` (the orchestrator's gate, and not for agents), the full vitest run, `npm run lint`. No browser check.

## Contract assumptions (please confirm with M4 and C4)

- **Payment records course rows:** `kind` = `COURSE`; `itemType` = `COURSE` with `itemNameEn`/`itemNameBn` = the course titles
  (`itemId` = the course id). If M4 sends `OTHER` instead, the row still shows, with the "For" label and the title.
- **Payment records item filter:** a course row is not filtered by package or exam (the item filter applies to ONLINE and DIRECT only, as
  before).
- **`recordedBy` on course payments:** the student's card shows the name as well (the contract says "student and staff views"). If the
  name should stay staff-only, remove the line in `course-payments-card.tsx`; the helper stays.
- **Finance:** `COURSE_REFUNDS` is an expense in the "online" group. The new refund colour `#6b6f7d` (dark `#a3a8b8`) is a tenth hue
  outside the nine-colour palette in the file's comment; change it if the palette is re-validated.
- **Notice `course.itemId`:** always present (null when the kind names no item), as contracts.md 9.3 says.

## Files outside the slice

None. All edits are under web/ (listed below) and this note. No edit to the preview store, no API file.

Changed: `web/src/app/(site)/notices/_components/notice-kind.ts`, `web/src/components/lms/staff/courses-list-page.tsx`,
`web/src/components/lms/staff/enrolment-page.tsx`, `web/src/components/lms/staff/item-dialog.tsx`,
`web/src/components/lms/student/course-payments-card.tsx`, `web/src/components/staff/finance/finance-entries-page.tsx`,
`web/src/components/staff/finance/finance-theme.tsx`, `web/src/i18n/messages/{en,bn}/{courses,finance,paymentRecords}.ts`,
`web/src/lib/api/exam/{finance,notices,payment-records}.ts`, `web/tests/staff-offline-admission/payment-records.test.tsx`,
`web/tests/stu-lms/notice-kind-rows.test.tsx`. New: `web/src/components/lms/shared/taken-by.ts`, `web/tests/lms/w4-web.test.tsx`.

## Open questions

1. Taken-by on the student card (see assumptions): keep or remove.
2. The refund colour and its group (see assumptions).
3. Next.js: I did not write any page or routing code, so I did not need the guide in `web/node_modules/next/dist/docs/`. The new
   code uses no `useSearchParams`, so no Suspense boundary was needed.
4. The student Courses section on `/staff/students/[id]` shows the section's error state if the API answers 403 (an Instructor). I did not
   check whether an Instructor can reach that page at all.
