# Course browsing like the exam doors, with subcategories

Status: **implemented on `feat/course-subcategories`, not committed, not merged** (5 Dec 2026). Decisions D1 to D10 were confirmed as recommended. See section 8 for what was run.

## 1. What the client asked for

On the student site, browsing courses should work the way browsing an exam door (`/mcq`, `/written`) does, without the
MCQ/Written split. Shahriar chose **option B, a full match**: course categories get subcategories at any depth, like exam
categories.

Target flow:

```
Home ─ Courses door ─► /courses                 search + root category cards (counts / "Coming soon")
                       └► /courses/c/{id}       breadcrumbs, subcategory cards, then this category's courses
                            └► /courses/c/{id}  (deeper subcategory, same page)
                                 └► /courses/{courseId}   course page (unchanged, breadcrumbs gain the category path)
```

## 2. Where things stand

| Part | Exams (the model) | Courses today |
| --- | --- | --- |
| Table | `live_exam_categories.parent_id`, any depth | `lms_categories` has **no** parent (V108) |
| Staff API | create/update take `parentId`; cycle refused; delete refused while it has a child or module | `LmsCategoryService`: title + position only; one global order |
| Staff screen | subcategory section, parent in the form | `CategoriesPage` flat table, ↑/↓, dialog with two titles |
| Course editor | n/a | `details-tab.tsx` and `CreateCourse` show a flat `<Select>` |
| Public API | category tree with counts | `GET /api/v1/lms/categories` flat, **only categories with published courses**; `GET /api/v1/lms/courses?category=&q=` exact category match |
| Student page | `DoorPage` + `DoorDiscovery` + `CategoryExams` | `CourseCatalogPage`: search + category pills + course grid |

Other readers of course categories that must keep working: `LmsChangeList.categoryName` (publish diff),
`LmsDraftChecks.requireCategory`, staff `courses-list-page.tsx` category column, landing `courses.tsx` (reads all courses,
unaffected).

## 3. Decisions (recommended answers; confirm or change before Stage 1)

| # | Question | Recommendation |
| --- | --- | --- |
| D1 | How deep can subcategories go? | Any depth, as exams. Cycle refused. |
| D2 | Can a course sit in a category that has subcategories? | Yes, as exams allow exams at any level. |
| D3 | Empty categories on the student site | Show them with "Coming soon", as the exam door does. **Change from today**, where empty course categories are hidden. Staff should check for leftover test categories before release. |
| D4 | Category page: show own courses or the whole branch? | Same as exams: a switch "Include subcategories", default **off** (own courses), shown only when there are subcategories. |
| D5 | Tabs inside a category (exams have All / Free / Live / Archived) | **All / Free / Enrolled**: the course card already carries `free`-style pricing and `enrolled`. Alternative: no tabs. |
| D6 | Upcoming tab on the door | None: courses have no live time. |
| D7 | Search on `/courses` | Results show course cards (as today), across all categories, above the category cards, as the exam door does. |
| D8 | Deleting a category | Refused while it has a live subcategory (new refusal `categoryHasChildren`) or any course uses it (existing `categoryInUse`). |
| D9 | Moving a category under another | Allowed in the edit dialog; it goes to the end of its new siblings. |
| D10 | Exam code | Not refactored. The course pages copy the exam look using the shared UI pieces (`PageHeader`, `Card`, `SearchInput`, `Tabs`, `ComingSoonCard`). The exam doors are live and stay untouched. |

## 4. Stages and gates

Each stage ends at a gate: it compiles, its tests are written, and Shahriar says go before the tests are run (standing rule:
no vitest/maven runs until asked).

### Stage 1: database (V113)

`api/src/main/resources/db/migration/V113__lms_category_parent.sql`

```sql
ALTER TABLE lms_categories ADD COLUMN parent_id UUID NULL REFERENCES lms_categories(id);
CREATE INDEX lms_categories_parent_idx ON lms_categories (parent_id, position) WHERE deleted_at IS NULL;
```

- Every existing category becomes a root, with no data change and no behaviour change for the live site.
- Positions are counted per parent from now on. The existing global positions are already distinct among roots, so they need no rewrite.
- Prod is at Flyway 112. This is the only migration.

### Stage 2: staff API (`lms/staff`)

`LmsCategoryService` / `LmsCategoryController`:

1. `CategoryView` gains `parentId` (nullable). The list stays flat, in `parent, position` order, and the web builds the tree.
   `courseCount` stays as the category's own count (all statuses).
2. `CategoryInput` gains `parentId`. On create: an unknown or deleted parent refuses with `validation("parentId")`.
   Position = end of its siblings.
3. Update: if the body has `parentId`, check it exists, refuse a cycle (new `LmsErrors.refuse("categoryCycle")`, which includes
   itself as a parent), and on a parent change put it last among the new siblings. A body without `parentId` keeps the old
   parent. The update has to tell "absent" from "null", so `CategoryInput` needs a presence flag or a JsonNode body as the exam
   service uses. **Watch:** the current web always sends the full object. Make the web send `parentId` every time, so absent only
   happens with older clients.
4. Reorder: `CategoryOrder` gains `parentId`. Ids that are not children of that parent are skipped. Positions are set
   0..n within that sibling group only.
5. Delete: add the `categoryHasChildren` refusal before the existing `categoryInUse` check.
6. Audit: reuse `CATEGORY_UPDATED` for a parent change (no new audit kind).
7. `LmsChangeList.categoryName`: show the path `Parent › Child`, so the publish diff stays clear.
8. `LmsDraftChecks.requireCategory`: unchanged (any live category, any level, per D2).
9. Error text: add `categoryCycle` and `categoryHasChildren` to the web error map (en + bn).

### Stage 3: public API (`lms/learn`)

`LearnCatalogueService` / `LearnCatalogueController` / `LearnViews`:

1. `GET /api/v1/lms/categories` returns **every live category** (per D3) with `parentId`, `position`,
   `courseCount` (own published courses) and new `branchCourseCount` (published courses in it and every descendant).
   Old web builds read only `id/titles/position/courseCount`, so adding fields is safe. Return all categories, not only
   non-empty ones; the old pill page would then show empty pills until the new web is live, so ship API and web together
   (section 6).
2. `GET /api/v1/lms/courses` gains `branch=true|false` (default false). With `category` and `branch=true`, a course matches when
   its live draft's `categoryId` is that category or any descendant. Compute the descendant set once per request, using a recursive
   CTE or a loop as `LiveExamCategoryTree` does.
3. Optional `free=true` / `enrolled=true` filters for D5, or filter on the web, since the list is small and unpaginated.
   **Recommend the web filter**, so the API change stays smaller.
4. `SecurityConfig` already permits both GETs publicly; no change.
5. Course detail view: `categoryId` is already there. The web builds the breadcrumb path from the categories list, so the
   API does not change.

### Stage 4: student web

New files under `web/src/components/lms/student/`:

| File | What it does |
| --- | --- |
| `category-tree.ts` | Pure helpers: `buildCategoryTree(flat)`, `findCategoryPath(roots, id)`, `descendantIds`, `categoryCountText`. Unit-tested. |
| `courses-door-page.tsx` | `/courses`: `PageHeader` + `SearchInput` (`?q=` via `useListParams`) + search results (course cards) + root `CategoryCard`s with "N subcategories · N courses", or "Coming soon". |
| `course-category-page.tsx` | `/courses/c/[categoryId]`: breadcrumbs Home › Courses › …path, subcategory cards (2 per row from sm), then `CategoryCourses`. Unknown id → `NotFoundState` with "Back to Courses". |
| `category-courses.tsx` | Same layout as `CategoryExams`: from lg, tabs (D5) + "Include subcategories" switch in a sticky left column, with the course grid beside them. Empty → `ComingSoonCard` (nothing at all) or `EmptyState` (empty tab). Tab kept in the URL (`?view=`). |

Changes:

- `app/(site)/courses/page.tsx` renders `CoursesDoorPage`. Add `app/(site)/courses/c/[categoryId]/page.tsx`. The static
  segment `c` and the UUID `[id]` don't clash. Both sit under the existing `courses/layout.tsx`, so the switch-off 404 still applies.
- `catalog-page.tsx` (the pill page) is removed once nothing imports it.
- `lib/api/lms/types.ts`: `LmsCategory` gains `parentId: string | null`, and the public view adds `branchCourseCount`.
  `hooks.ts`: `useLmsCourses(category, q, enabled, branch?)`, with `branch` added to the query key.
- `course-page.tsx`: breadcrumbs Home › Courses › category path › course.
- i18n `en` + `bn`: door title/lead, count line ("N subcategories · N courses"), subcategories heading, switch label, tabs,
  empty texts, back link. Bangla written naturally with the existing course terms (কোর্স, ক্যাটাগরি as the exam door uses), not
  translated word for word.
- `CourseCard` unchanged.

### Stage 5: staff web

- `lib/api/lms/staff.ts`: `useSaveCategory` sends `parentId`; `useOrderCategories` sends `{ parentId, ids }`.
- `catalogue-admin-pages.tsx` `CategoriesPage`: show the tree as indented rows (children under their parent, a `›` or indent
  per level). ↑/↓ move within siblings only. Delete is disabled when `courseCount > 0` **or** the category has children, with a
  tooltip saying why.
- `CategoryDialog`: new **Parent** select ("None (top level)" + every category as an indented path). It leaves out the
  category itself and its descendants when editing. A "New subcategory" row action opens the dialog with the parent filled in.
- Course pickers (`details-tab.tsx`, `CreateCourse` in `courses-list-page.tsx`): options show the full path
  (`Law › Bar exam`), in tree order. The staff courses list column shows the path too.

## 5. Tests (written in each stage; run only on Shahriar's go)

### API (Maven, Testcontainers ITs)

| Test | Cases |
| --- | --- |
| `LmsSchemaIT` | `parent_id` column exists, nullable, FK to `lms_categories`; existing rows have null parent. |
| `LmsCategoryIT` (extend) | create root; create child under root; unknown/deleted parent → 400 `parentId`; move to new parent (goes last); set parent to itself → `categoryCycle`; set parent to own grandchild → `categoryCycle`; update without `parentId` keeps parent; reorder within one parent leaves other groups alone; ids from another parent skipped; delete with live child → `categoryHasChildren`; delete leaf with no course → 204; delete with course → `categoryInUse` (still); list carries `parentId`; non-editor → 403 on each change. |
| `LmsCatalogueIT` (extend) | public categories include empty ones with `courseCount 0`; `branchCourseCount` sums descendants and counts published only; deleted subcategory not listed and not counted; `courses?category=root` own only; `&branch=true` includes child + grandchild; draft-only (unpublished) courses never listed; search `q` still works with category + branch. |
| `LmsDraftValidationIT` (extend) | a course can take a subcategory; deleted subcategory refused. |
| `LmsPublishIT` or a new small test | change list shows the category path `Parent › Child`. |

### Web (vitest, new folder `web/tests/course-subcats/`)

| Test | Cases |
| --- | --- |
| `category-tree.test.ts` | build tree from a flat list (orphan parent → root, sorted by position); path lookup; descendants; count text incl. "Coming soon". |
| `courses-door.test.tsx` | root cards with counts; empty category says Coming soon; search term shows course cards and hides nothing else; no categories → coming-soon card; switch off → 404 (existing `nav-switch-off` kept green). |
| `course-category-page.test.tsx` | breadcrumbs show the full path; subcategory cards link to `/courses/c/{id}`; switch only with children, toggling sends `branch=true`; tabs All/Free/Enrolled filter; unknown id → not-found with back link; bn locale texts render. |
| `staff-categories-tree.test.tsx` | rows indented by level; ↑/↓ sends `{parentId, ids}` for that group only; parent select leaves out self + descendants; delete disabled with children; "New subcategory" fills the parent. |
| `course-pickers.test.tsx` | details tab and create dialog show path labels in tree order. |
| Existing | update `tests/lms/catalogue-checkout.test.tsx`, `w4-web.test.tsx`, `w1-contract.test.ts` wherever they assert the pill page or the old `LmsCategory` shape. |

Also: `tsc --noEmit` and `eslint` on the changed files.

### Browser check (dev servers on `coaching_center_sample`, no DB reload without go)

1. Staff: make Law › Bar exam › Written, move one under another, try a cycle (refused), try deleting a parent (refused).
2. Put a course in a third-level category and publish.
3. Student, en + bn, phone + desktop widths: door → category → subcategory → course, breadcrumbs back up, the switch, the tabs,
   search, an empty category.
4. Sign out: the same pages work anonymously.

## 6. Release

- One release: jar (V113) + web together. API first, then web straight after, so the old pill page never shows empty pills
  for long (section 3, Stage 3.1).
- Web build env as in recent releases: **`OFFLINE_ADMISSION=1`**, courses switch on, **empty API base** (verify chunks before
  the swap).
- Before release: staff look at the live category list for empty or test categories (D3 makes them visible).
- After release, Master Admin live check: open `/courses` signed out and signed in, one category page, one course page, and
  the staff categories screen.
- Rollback: web rollback alone is safe (the old page ignores the new fields). V113 only adds a nullable column, so the old jar runs
  on it unchanged.

## 7. Size

| Stage | Size |
| --- | --- |
| 1 DB | tiny |
| 2 staff API | small–medium |
| 3 public API | small |
| 4 student web | medium (most of the work) |
| 5 staff web | medium |
| Tests | medium |

## 8. What was built and checked (5 Dec 2026)

Built as section 4 says, with the decisions of section 3 as recommended: D3 empty categories show as "Coming soon", D5 tabs
All / Free / Enrolled, D4 switch off by default, D1 unlimited depth.

| Check | Result |
| --- | --- |
| API main and test compile (`mvnw -o test-compile`) | passed |
| API integration tests, whole LMS package (40 classes, `**/lms/**`) against a private Postgres 17 on port 55432, database `coaching_it` | 297 passed, 0 failed |
| Web `tsc --noEmit` | passed |
| Web vitest, `tests/lms` (16 files) | 106 passed |
| Web vitest, full suite | 2435 run; one failure from a fresh worktree (PDF worker copy not run); passed after `copy-pdfjs-assets` |
| Web eslint on changed folders | 0 errors; one warning already in the base branch (`CalendarDays`) |
| OpenAPI contract check (`check:openapi`) | not run: needs `api/target/openapi.json` from the API |

Fixed during the run: the staff category list now always sends `parentId` (null at the top), so the new field is never left out.

Not done: the browser check on the sample database (section 5, last part). It needs the dev servers and the staff
sign-in, and the sample database is not to be reloaded without Shahriar's go.
