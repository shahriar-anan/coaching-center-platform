# Workstream W: web (phase 2)

Everything under `web/`. The screens of stage U stay; this workstream finishes them for the real API and adds what stage U left out.
The preview store stays on (dev) until phase 3; do not edit `web/src/lib/api/lms/preview/**` except to keep it in step with a contract
change the orchestrator approves.

## Slices

**W1. Contract alignment.**
- New ids with `crypto.randomUUID()` (items, sections, payment options, in the editor and the item dialog).
- Uploads: the staff `FileDrop`s (material, attachments, routine PDF) and a new cover upload (Details tab) and instructor photo upload
  call `POST /api/v1/staff/lms/uploads` (`apiUpload` with progress) and store `storedName` in the draft. In the preview the store
  answers the upload with a made-up stored name (add that one route).
- Receipt link on course payments (`/api/v1/me/lms/payments/{id}/receipt.pdf`).
- Remove the old course helpers from `web/src/lib/api/client.ts` and old course types in `web/src/lib/api/types.ts` that nothing uses
  (books stay).

**W2. The rest of the staff and student screens.**
- `/account/payments`: course payments with receipts, next to exam payments.
- Staff student page (`/staff/students/[id]`): a Courses section (enrolments, status, link to the enrolment page).
- `/staff/enrol`: a "Give a course" link card to `/staff/courses/grant`.
- Staff quick search: courses by title.
- Finance and Payment records pages: the course line and course office payments (as M's API returns them).
- Student notices page and staff notification bell: render the kinds of contracts §7 (Bangla and English text, links).
- Link previews for `/courses/[id]` (`generateMetadata`: title, summary, cover) when the server can reach the API (site URL); none in
  the preview.

**W3. Tests (`web/tests/lms/`).**
- `money.test.ts` (the cases of plan section 7 against `lib/api/lms/money.ts`), `play-token.test.ts` (round trip).
- Screens with the hooks mocked: catalogue, course page in each student state, checkout (full and option), learn page (player
  mocked; Next title; questions dialog), My courses, staff course list, editor tabs (save, staged note, change list, publish only
  for the Master Admin), enrolment page actions per role, grant page, nav per role and per switch.
- Run `npx vitest run tests/lms` per slice; at the end `npm run lint`, `npx tsc --noEmit -p .`, `npx vitest run`.

## Not yours

API code. Preview store removal (phase 3, orchestrator).
