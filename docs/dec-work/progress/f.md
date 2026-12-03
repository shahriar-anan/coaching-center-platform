# Agent F progress (landing courses, PLAN.md Part 6)

Branch `dec/f-landing`, worktree `F:\cc-wt\dec-f`.

## Step 1: the section (done, committed)

- Added `web/src/components/student/landing/courses.tsx` exporting `LandingCourses`: newest 4 published courses, Skeleton while loading, hidden when `coursesEnabled` is off or there are none, "See all" to `/courses`.
- Added `landing.coursesTitle` and `landing.coursesSubtitle` to `en/landing.ts` and `bn/landing.ts`, next to `packageWritten`.
- Checks: `npx tsc --noEmit -p .` passed; `npx eslint` on the changed files passed. Tests not run (rule 3).

## Step 2: placement (done, committed)

- `landing-page.tsx`: `<LandingCourses />` after `<Featured />`, before `<Upcoming />`. Page doc comment updated (it no longer says exams only).
- Checks: `tsc --noEmit -p .` and eslint on `landing-page.tsx` passed.

## Step 3: test (written, not run; done, committed)

- `web/tests/landing/landing-courses.test.tsx`: mocks `useLmsCourses` and `@/lib/config` (`coursesEnabled` as a getter so one case can switch it off). Cases: six courses give four cards, newest first, with a "See all" link to `/courses`; no courses renders nothing; switch off renders nothing even with courses.
- Checks: `tsc --noEmit -p .` (tsconfig includes tests) and eslint on the test file passed. Test not run (rule 3).

## Needs orchestrator

- none so far
