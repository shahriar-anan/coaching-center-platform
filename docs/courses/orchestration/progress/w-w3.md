# W3: tests for the course web (web/tests/lms)

Branch lms/w-web, worktree lms-w (under cc-wt). Built 25 Nov 2026, on top of W2 (4b5bd00f).

## Built (tests only; no source change in this slice)

- `money.test.ts` (18): dates and Dhaka days, discount windows, prices and remainders, folded past dates (rule 2), options not offered,
  access ends and the option check (rule 3), the standing of an enrolment (locked, overdue, due soon, active, completed, ended,
  revoked), paid-item states.
- `play-token.test.ts` (5): round trip, the id is not shown in the token.
- `enrolment-panel.test.tsx` (5): next instalment and balance payments, locked and overdue alerts, no payment when completed or
  revoked.
- `catalogue-checkout.test.tsx` (5): the catalogue lists the course under its category; checkout buys the full course, an
  instalment option (first part now), and a signed-out visitor is asked to sign in.
- `my-courses-staff.test.tsx`: My courses shows the standing; course editor (Master Admin publishes, System Admin does not; saving
  sends the whole draft; a staged revision waits for the Master Admin; a System Admin may only discard it); enrolment page per role
  (System Admin records but not refund or void; Master Admin also refunds and voids); the grant page is Master Admin only.
- `nav-switch-off.test.tsx`, `nav-switch-on.test.tsx` (7): the public menu and the staff menu per role, with the courses switch on
  and off.
- `learn-page.test.tsx` (3): the Next button names the next class; Mark as done; the Questions dialog.
- `courses-list.test.tsx` (3): the staff course list, create and grant buttons per role.
- `support.ts`: shared course, draft, enrolment fixtures. People come from `tests/helpers/fixtures.ts`.

Not covered by these tests (left for a browser check at gate 3): the course page itself in each state (only the enrolment panel and
the signed-out checkout are tested), the change list tab, the grant form's submit, and the link preview (`generateMetadata`).

## Results

- `npx vitest run tests/lms`: 10 files, 58 tests, all passed.
- `npx tsc --noEmit -p .`: clean.
- `npx eslint tests/lms`: clean.
- `npm run lint`: 3 errors and 11 warnings, all in files this build does not touch (`staff/enrolments/page.tsx`, `staff/roster-tab.tsx`,
  `student/catalog/my-exams-page.tsx`, `preview/store.ts` warnings, `stu-lms/written-states.test.tsx` warning). The orchestrator's
  count of 7 pre-existing errors may differ by scope; none is from W1 to W3.
- Full `npx vitest run`: 331 files, 2277 tests; 2276 passed, 1 failed.
  - The failure is `tests/ws4/pdf-viewer.test.tsx` "ships a worker that matches the installed pdfjs-dist version". The assertion is
    `worker.endsWith(legacy)` on `public/pdf.worker.min.mjs` against `node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs`. The
    vendored file is unchanged since 95705ada, and no W1 to W3 change touches `public/` or the pdf code, so the failure does not come from
    this build. I did not run the suite at the start of the build, so I cannot confirm it passed then. The node_modules junction points at
    the main checkout's packages; if the installed pdfjs-dist changed there, this is the cause. Needs a check at gate 1 or 2.
  - Test count: 2197 at the start, 2277 now, so 80 new tests; the failure is the only red test.

## Open questions

1. The pdf-viewer test above: is it red at gate 1 on `lms/integration` too? If so it is an environment issue, not a W-slice regression.
2. Contract questions from W2 still stand (new route for a student's enrolments; finance source `COURSES`; payment-record kind
   `COURSE`; notice `course` block; staff bell payload).
