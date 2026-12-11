# Course categories managed like exam categories

Status: **implemented, uncommitted, not released** (11 Dec 2026). Browser check on the sample DB still open. Tests not run (none asked).

## 1. What the client asked for

The staff screens for course categories should work like the exam category screens. The student pages already match
(done with V113 on 5 Dec), so this is about the staff side, plus a few API additions.

## 2. Decisions (11 Dec 2026)

| # | Question | Decision |
| --- | --- | --- |
| C1 | Archive / restore for course categories | **No.** No migration, no `archived_at` column. |
| C2 | Who can delete a course category | **Master Admin only.** The System Admin can create, rename, move and reorder, but not delete. (Deleting a course is already Master Admin only, through `LMS_PUBLISH`.) |
| C3 | Keep the ↑/↓ ordering arrows | **Keep them.** |

## 3. Differences today

### API

| | Exam (`LiveExamCategoryService`) | Course (`LmsCategoryService`) |
| --- | --- | --- |
| Endpoints | `/api/v1/live-exam-categories`: tree, get one, create, PATCH, delete, archive, restore | `/api/v1/staff/lms/categories`: list, create, PUT, order, delete |
| List shape | Nested tree, each node with its packages and exams | Flat list with `parentId` and `courseCount`; the web builds the tree |
| Get one | Yes | No |
| Archive | Yes | No (stays so, C1) |
| Ordering | `position` field, no reorder call, no UI | Reorder call per sibling group, ↑/↓ in the UI |
| Update | PATCH, partial | PUT, both titles required |
| Delete refused when | It has a subcategory or a package | It has a subcategory or any course (staged draft included) |
| Delete permission | `EXAM_DELETE` (Master Admin) | `LMS_EDIT` (Master Admin **and System Admin**) |

### Staff web

| | Exam `/staff/categories` | Course `/staff/courses/categories` |
| --- | --- | --- |
| List | Collapsible tree, search that keeps the path to each match | Indented table, no collapse, no search |
| Row | Package count, status pill, Archive/Restore, Delete with confirm dialog | Position, course count, ↑ ↓, Add subcategory, Edit, Remove (no confirm) |
| Create / edit | Own pages `/new` and `/[id]`, titles side by side, parent picker, unsaved-changes warning, field errors | Popup dialog, errors only as a toast |
| Subcategories | Section under the edit page: list + add form | "Add subcategory" button per row |
| Empty tree | Empty state with a "New category" button | Empty state without a button |

## 4. Plan

### Stage 1: API (no migration)

1. `GET /api/v1/staff/lms/categories/{id}` (`LMS_READ`) for the edit page.
2. Add `publishedCourseCount` to `CategoryView`, for the Published / Draft pill.
3. `DELETE /api/v1/staff/lms/categories/{id}` requires `LMS_PUBLISH` instead of `LMS_EDIT`, so only the Master Admin can delete (C2). Create, update and order keep `LMS_EDIT`.
4. Keep the flat list and the order call.

### Stage 2: staff web

1. `/staff/courses/categories`: collapsible tree with search, course count, status pill (Published when any course
   in it is published, else Draft). Delete shown only to the Master Admin, behind a confirm dialog, still greyed out with
   the reason when the category has courses or subcategories. Keep ↑/↓ unless C3 says otherwise.
2. New pages `/staff/courses/categories/new` and `/staff/courses/categories/[id]`, copying the exam category form:
   titles side by side, parent picker without the category and its own subcategories, unsaved-changes warning, field errors.
3. Subcategories section under the edit page: children as links, and a form to add one.
4. Remove `CategoryDialog`. Empty state gets a "New category" button. Update links and breadcrumbs.
5. English and Bangla strings matching the exam screens' wording (natural Bangla, existing terms).
6. Build course versions of the components; do not turn the live exam components into shared ones, so the exam pages do
   not change.

### Stage 3: checks

Browser check on the sample DB as Master Admin and as System Admin (System Admin sees no Delete; the API refuses it with
403). Tests only when Shahriar asks.

## 5. Outside this plan

Exam category delete does not check for exams whose home category it is, so an exam can point at a deleted category.
Course delete does check. Worth fixing separately.
