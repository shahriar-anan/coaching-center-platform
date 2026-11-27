# W2: the rest of the staff and student screens (web)

Branch lms/w-web, worktree lms-w (under cc-wt). Built 25 Nov 2026, on top of W1 (29532c41).

## Built

- `/account/payments`: a course payments card above the exam orders (`components/lms/student/course-payments-card.tsx`): title,
  date, receipt number, amount, voided or refunded tag, and the receipt link. Shows nothing with the switch off or no course payments.
- Staff student page: a Courses section (`components/lms/staff/student-courses-section.tsx`): each enrolment with its standing, paid
  and still due, and a link to the enrolment page. Gated by the course switch.
- `/staff/enrol`: a "Give a course" card linking to `/staff/courses/grant` (switch on only).
- Staff quick search: course matches by title (from the staff course list, client-side filter, five at most), a Courses group.
- Finance: a `COURSES` income source (labels in both languages, colour, the "online" stream group, income list). Shown only when the
  API counts it (the page already hides absent sources).
- Payment records: a `COURSE` kind (course office payments, `payment_edits` kind COURSE). Income; visible to the Master Admin and
  the System Admin. Its open link goes to `/staff/courses`.
- Student notices: the eleven course kinds from contracts section 7 (labels in both languages). Money and access kinds open
  `/my-courses`; new item, question answered and announcement open `/courses/{id}` when the notice carries a course. The row title is
  the course title.
- Staff bell: `COURSE_CHANGES_WAITING`, `COURSE_QUESTION`, `COURSE_PAYMENT_TO_REVIEW` text (the link comes from the API, as now).
- Course link preview: `courses/[id]/page.tsx` `generateMetadata` reads the public course on the server (title, summary, cover),
  3 s timeout, cached 5 min. No preview in the preview mode or without an API or site address.
- Preview store: `GET /api/v1/staff/lms/students/{id}/enrolments` (see question 1).
- Test fixture `tests/stu-lms/notice-kind-rows.test.tsx`: one row for each new course kind (the fixture must list every kind).

## Tests and checks

- `npx tsc --noEmit -p .`: clean.
- `npx eslint` on the changed files: no new findings (the notices page warning on the unused `tab` parameter was already there).
- Existing suites near the changed screens (announcements, batch-pay, finance, instructor-pay, notices, notices-all, rich-text-look,
  s1-a, s1-b, staff-admin, staff-notifications, staff-results, stu-lms, student-buy, student-nav, ws0, ws2, ws4, ws5, ws6a, ws6b,
  ws9, ws9-aut, ws9-ops, ws-p4, s1-int): see the result line in the report.

## Open questions for the orchestrator (contract)

1. **New route** `GET /api/v1/staff/lms/students/{id}/enrolments` returns `LmsStudentEnrolment[]` (`LmsStaffEnrolmentRow` plus
   `courseId`, `courseTitleEn`, `courseTitleBn`). contracts.md has no per-student route; S or M must serve it, or we add the
   course list to the student record instead.
2. **Finance source name**: `COURSES` (income). M's spec says "its own line" without a name. Confirm with M.
3. **Payment records kind**: `COURSE` (M's spec: `payment_edits` kind `COURSE`). Its row needs no link of its own.
4. **Notice shape**: course notices carry `course: { id, titleEn, titleBn }` (the link and the row title). Money kinds use the
   existing `installment` block, but the row shows only the kind and the course title, not the figures. C to confirm.
5. **Staff bell payload**: `courseTitleEn`, `courseTitleBn`, `personName`, `amount`. C to confirm.
6. Contract ids and routes otherwise as contracts.md.

## Test result of the related run

- 193 files, 1481 tests: 1480 passed, 1 failed. The failure is `tests/ws4/pdf-viewer.test.tsx` ("ships a worker that matches the
  installed pdfjs-dist version"): the vendored `public/pdf.worker.min.mjs` does not end with the legacy worker in node_modules. The
  file has not changed since 95705ada and W2 does not touch it, so it predates this build. Flagged for the orchestrator; the full
  run shows whether it was already failing at gate 1.
