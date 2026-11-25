# P1: catalogue and course page (agent P, 25 Nov 2026)

## Built

Package `com.coachingcenter.api.lms.learn`:
- `LearnCatalogueController`: `GET /api/v1/lms/categories`, `GET /api/v1/lms/courses?category=&q=`, `GET /api/v1/lms/courses/{id}`,
  `GET /api/v1/lms/courses/{id}/reviews`, `POST /api/v1/lms/courses/{id}/enrol` (204), `PUT`/`DELETE /api/v1/me/favourites/courses/{id}` (204).
- `LearnCatalogueService`: categories with published counts, cards, course page, reviews (approved plus own), free enrolment
  (plan FREE, access end from the rule, `LmsExamGrants.grantForEnrolment`, `LmsNotices.enrolled`), favourites.
- `LearnCourseReader`: shared reads: status, readable draft (draft 404, archived 404 unless enrolled), card and `PriceView`, options,
  instructors, sections with each item's state (`LmsAccess.itemState`), watched percent, routine rows, progress rows, enrolment view.
- `LearnExamRefs`: refreshes an exam item from `live_exams` / `live_exam_modules` (titles, type, window, package count).
- `LearnViews`: JSON records in the TS field names. Records are annotated `@JsonInclude(ALWAYS)` so nullable contract fields are sent as `null`
  (the app default is `non_null`, which would omit them).
- `LearnViewer`: signed-in student from the security context (a staff token reads as a visitor; student routes 401/403).
- `LearnPlayToken`: port of `play-token.ts` (XOR key `symam-lms`, base64, reverse). Used by P2.

## Tests

Run through `lms-mvn.ps1 -Agent P`:
- `LmsCatalogueIT` 5 of 5 (categories count, draft and archived hidden, filters on titles and summaries in both languages, discount
  on and off, free course counts).
- `LmsCourseDetailIT` 9 of 9 (visitor state, full payment, instalment ACTIVE, DUE_SOON, LOCKED, ENDED, announcements and
  review rights for enrolled only, draft and archived 404, routine order).
- `LmsFreeEnrolIT` 6 of 6 (once only with access end, paid refuses `courses.errors.notFree`, draft 404, staff 403, favourites).
- First run had 3 failures, all from test code (null fields omitted, and `%20` not decoded in MockMvc URLs). Fixed in the tests, and
  the `@JsonInclude` change. Rerun of the failing classes: green.

## Decisions and open questions

1. Anonymous routes need `permitAll` for `GET /api/v1/lms/**` in `auth/config/SecurityConfig.java`. That file is not in P's ownership.
   Without it, visitors get 401 on the public catalogue. Tests use a signed-in student, so they do not depend on it. Needs the
   orchestrator's decision (one line: `.requestMatchers(HttpMethod.GET, "/api/v1/lms/**").permitAll()`).
2. Instructor photos: `lms_instructors.photo_stored_name` has no public image route in the contract, so `photoUrl` is null. Need the
   URL convention from S's upload (and an image route if the photo is served from `lms_files`).
3. The codebase uses no `@PreAuthorize`. P follows the real style (`PermissionChecker`, as `FavouriteController`), with the student
   check through `LearnViewer` (role STUDENT).
4. Free enrolment and favourites refuse an archived course (404), which the preview allowed. Intended.
5. Ratings are rounded to one decimal, as the preview.
