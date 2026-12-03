# Agent F: courses on the landing page (PLAN.md Part 6)

Worktree `F:\cc-wt\dec-f`, branch `dec/f-landing`. Web only; no Maven. Read README.md section 3 first.

## Files you own

- `web/src/components/student/landing/courses.tsx` (new)
- `web/src/components/student/landing/landing-page.tsx`
- `web/src/i18n/messages/en/landing.ts`, `web/src/i18n/messages/bn/landing.ts` (add keys only)
- `web/tests/landing/landing-courses.test.tsx` (new)
- `docs/dec-work/progress/f.md`

Do not edit `CourseCard`, `Section`, the course hooks or any other shared component.

## What exists

- `landing-page.tsx` renders, in order: `Hero`, `Numbers`, `ExamCategories`, `Featured`, `Upcoming`, `Steps`, `Reviews`, `Contact`, `Closing`.
- `featured.tsx` is the model to copy: `Section` with `id`, `title`, `subtitle`, `action` (a "See all" link) and `center`; a skeleton while loading; `return null` when there is nothing; a `<ul>` with `grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,21rem))] md:justify-center md:gap-5` and one `<li className="min-w-0">` per card.
- Course cards: `CourseCard` from `@/components/lms/student/course-card` (`{ course: LmsCourseCard }`), as used in `web/src/components/lms/student/catalog-page.tsx`.
- Course list: `useLmsCourses(category, q, enabled)` from `@/lib/api/lms/hooks` (public, works signed out). The API returns published courses oldest first (`order by created_at`).
- Feature switch: `coursesEnabled` from `@/lib/config`.

## Step 1: the section

Create `courses.tsx` exporting `LandingCourses`:
- `const { data, isPending } = useLmsCourses(null, "", coursesEnabled);` If `!coursesEnabled`, return `null` before anything else is drawn (call the hook first, unconditionally, to keep hook order).
- Loading: the same `Section` with `<Skeleton variant="card" count={3} />`.
- Cards: the **newest 4**: `[...(data ?? [])].reverse().slice(0, 4)`. If none, `return null`.
- `Section id="landing-courses"`, `title={t("landing.coursesTitle")}`, `subtitle={t("landing.coursesSubtitle")}`, `action` = a `Link` to `/courses` with `t("landing.seeAll")` and the same classes as in `featured.tsx`, `center`.
- The same `<ul>` and `<li>` classes as `featured.tsx`, each `<li>` holding `<CourseCard course={course} />`.
- A one-line doc comment above the component, in the style of `featured.tsx`.

Texts (add to the `landing` object, next to `packagesTitle`):
- en: `coursesTitle: "Our courses"`, `coursesSubtitle: "Recorded classes, notes and exams in one course."`
- bn: `coursesTitle: "আমাদের কোর্স"`, `coursesSubtitle: "রেকর্ড করা ক্লাস, নোট ও পরীক্ষা এক কোর্সে।"`

Type-check and lint. Commit: "Landing page: a courses section after the packages".

## Step 2: place it

In `landing-page.tsx`, render `<LandingCourses />` right after `<Featured />` and before `<Upcoming />`. Update the doc comment: it says the site sells exams only; say instead that the courses follow the packages and every section hides itself when it has no data.

Type-check, lint, commit: "Landing page: courses after packages; comment updated".

## Step 3: a test (written, not run)

`web/tests/landing/landing-courses.test.tsx`, in the style of the existing tests in `web/tests/landing/` (read them first and copy their providers and mocks). Mock `useLmsCourses` and `@/lib/config` (`coursesEnabled`). Cases: six courses → four cards, newest first, and a "See all" link to `/courses`; no courses → nothing rendered; `coursesEnabled` false → nothing rendered.

Commit: "Test: landing courses section".

## Done

Final report per README section 3 rule 13.
