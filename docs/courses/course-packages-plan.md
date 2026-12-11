# Course packages, admin sidebar split, homepage package switch: plan

Written 12 Dec 2026 on `feat/ui-overhaul`. **Go given 12 Dec 2026.** Decisions: the recommendations throughout; sidebar as
section 3; full payment only; a course the student already holds blocks the purchase (3a) with a message naming it; the course
category page shows its packages; dummy exam packages are added during the build.

**Build status (12 Dec 2026, uncommitted):** all eight stages built. Changes from the plan made while building:
- Staff pages sit at `/staff/courses/packages` (not `/staff/course-packages`), beside the other course pages. The editor is one page
  with three sections (Details, Courses, Price) instead of tabs. The course chooser is searchable and narrows by category level by
  level, like the category picker (asked for during the build).
- No separate package checkout page: the package page itself carries the buy button (full payment only, so there is no choice to make).
- Each course in a package gets its own payment row and its own receipt number; the result page lists them.
- A category with a course package cannot be deleted (`categoryInUse` now covers packages).
- Not run: `LmsPackageOrderIT` and `AuditLogIT` (no Docker on this machine), and no payment through SSLCommerz (no gateway in dev).

## 1. What was asked

1. Admin sidebar: courses and exams are both under "Catalog". Give each its own section.
2. A course package system: the Master Admin and the System Admin build a package of courses easily.
3. Students see course packages where they browse, the way exam packages are shown.
4. Homepage "Our packages" gets a switch: Exam packages / Course packages, with "See all".
5. Dummy exam packages and course packages in the sample database to check it all.

## 2. What exists today (checked in the code)

**Sidebar** (`web/src/components/shell/staff-nav.ts`), groups in order:

| Group | Items |
|---|---|
| Overview | Dashboard |
| Catalog | Exam categories, Courses, Course categories, Course instructors, Packages, Exams |
| Exams and marking | Participation, Submissions, Announcements, Notice board, Reviews, Retake requests |
| People, Money, Offline admission, Admin | (unchanged by this work) |

The course items hide themselves while the courses switch is off (`staff-sidebar.tsx`). Announcements and Reviews are about
exams and exam packages (`AnnouncementAudience`: ALL, MODULE, EXAM, SELECTED). The Notice board is site-wide.

**Exam packages** (`live_exam_modules`): category, titles, descriptions, cover, price, discount with end date, popular, WhatsApp
link, status, exams through `live_exam_package_exams`. Buying one is a `live_exam_orders` row with scope MODULE and grants the
exams. Students see exam packages on `/packages` (filter by category, MCQ/Written, search), on each exam page ("in these
packages", `exam-packages.tsx`), and on the homepage.

**Courses** (`lms_*`): one course, one enrolment (`lms_enrolments`, source ORDER / MANUAL / BATCH, plan FULL / INSTALMENT /
CUSTOM / FREE), its instalments, its own order (`lms_orders`, one course per order) and its payments (`lms_payments`, one row
per money movement against one enrolment; receipts, refunds, finance and accounting all read these rows). A paid order makes
the enrolment through `LmsOrderTx.complete`; the Master Admin's grant through `LmsGrantService.grant`. Each course sets its own
access length, grace days and instalment options.

## 3. Admin sidebar: proposal

| Group | Items |
|---|---|
| Overview | Dashboard |
| **Exams** | Exam categories, Exam packages, Exams, Participation, Submissions, Retake requests, Announcements, Reviews |
| **Courses** | Courses, Course categories, **Course packages** (new), Course instructors |
| People, Money, Offline admission | as now |
| Admin | Audit log, System status, Homepage video, **Notice board** (site-wide, moved here), My pay, Account |

- "Packages" is renamed "Exam packages" so the two kinds never read alike.
- The whole Courses group hides while the courses switch is off, as the items do now.
- An instructor keeps "My exams", Participation and Submissions under Exams, and Courses under Courses.
- Only labels, groups and order change: every page keeps its address, so bookmarks and links still work.

## 4. Course packages: proposal

### 4.1 What a course package is

A course package has a course category (like an exam package has an exam category), titles and descriptions in both
languages, a cover, two or more published courses in a set order, a price, an optional discount with an end date, and a
"popular" mark. Status is Draft or Published. A published package shows to students. A draft does not.

The page shows what the courses would cost bought one by one, and what the package saves ("Worth ৳19,500 separately, you save
৳4,500"), computed from the courses' current prices.

### 4.2 Who does what

- Master Admin and System Admin: create, edit, publish and unpublish packages.
- Delete: Master Admin only, and only a package nobody has bought (others are unpublished instead). This matches the rule for
  categories.
- Every change goes into the audit log.

### 4.3 Buying a package (recommended first version)

- **Full payment only, by SSLCommerz.** No instalments for packages at first (see question 2).
- One payment, one package order. When the payment succeeds, the student gets **one enrolment per course**, each with its own
  course's access length starting that day, and each course's exams as the course gives them today.
- The amount paid is split across the courses in proportion to their list prices (the last course takes the rounding), so
  each enrolment has its own agreed total and payment row. Receipts, refunds, Finance and Accounting then keep working with
  no change to them. The package order keeps the total and the student gets one package receipt.
- A course the student already holds: see question 3.
- The Master Admin's grant page gets "Grant a package" too (no money, or a set amount), as a later step if wanted.

### 4.4 Database (one migration, V115)

- `lms_packages`: the package (fields in 4.1, plus status, position, created/updated by and at, deleted_at).
- `lms_package_courses`: package, course, position.
- `lms_package_orders`: student, package, amount, list price, discount, tran id, status, val id, times (as `lms_orders`).
- `lms_enrolments`: new nullable `package_order_id`; source gains `PACKAGE`.
- `lms_payments`: new nullable `package_order_id`, so each split payment points at the package order.

### 4.5 API

- Staff: list, get, create, update, publish, unpublish and delete packages; a course picker that lists published courses.
- Public: list published packages (filter by category, search), get one with its courses and the "worth separately" figure.
- Student: start a package order, the SSLCommerz return and IPN, the result page read. These reuse the course order's
  gateway code and its checks.

### 4.6 Staff pages

- **Courses › Course packages**: a list (search, status, category) with "New package".
- The package page, in the style of the course editor: Details (titles, descriptions, category, cover), Courses (search and
  add published courses, reorder, remove), Price (price, discount and end date, the "worth separately" line beside it),
  then Publish / Unpublish.

### 4.7 Student pages

- **`/packages`** gets the same switch as the homepage: **Exam packages** (the page as it is) / **Course packages**
  (a grid of course package cards, with the course category filter and search). The header's Packages link stays.
- **Course package page** (`/courses/packages/<id>`): cover, title, description, the courses it holds as course cards,
  the price with discount and the saving, and the buy button, which leads to a checkout and result page like a course's.
- **Course page**: "This course is also in these packages", like the exam page's package list.
- **Course category page**: the packages of that category in a row above its courses (see question 4).
- **My courses**: courses bought in a package show as normal courses, with a small "From <package>" note.

### 4.8 Homepage

"Our packages" gets an **Exam packages / Course packages** switch beside "See all". Each side shows up to two rows of four,
with a discounted package highlighted (gold edge and "% off" tag) as now. "See all" opens `/packages` on the chosen side. With
the courses switch off, or no published course package, the switch hides and the section shows exam packages as today.

### 4.9 Dummy data (sample database only)

- **Exam packages**: about seven more published packages in the existing exam categories, built from existing exams, two of
  them on discount, so the homepage shows two full rows.
- **Course packages**: four, made through the new staff page once it works (so it is tested too), from the mock courses:
  "BJS complete bundle" (all BJS courses), "BJS preliminary: civil and criminal", "Bar Council bundle", and one on discount.
- The ids go in the scratchpad file, so they can be removed later.

## 5. Order of work

1. Sidebar split (web only).
2. V115 and the course package API with its tests.
3. Staff package pages.
4. Student package page, checkout and result.
5. `/packages` switch, course page and category page blocks, My courses note.
6. Homepage switch.
7. Dummy data, screenshots in light and dark, desktop and phone.
8. Full web suite, the course API tests and a build with `OFFLINE_ADMISSION=1`, `COURSES=1` and an empty API base.

Nothing is pushed, merged or deployed without a go.

## 6. Risks

- Splitting one payment across enrolments is the part that touches money. It is built so the existing receipt, refund,
  finance and accounting code sees ordinary per-course payments; the tests cover a split that does not divide evenly.
- A course removed or unpublished after a package is sold: the bought enrolments stay; the package cannot be published again
  until every course in it is published.
- The course price changing later does not change what a student already paid; only the "worth separately" line moves.

## 7. Questions for Shahriar

1. **Sidebar:** is section 3 right? In particular: Notice board moves to Admin, Announcements and Reviews stay under Exams.
2. **Payment:** full payment only for course packages at first, or must packages offer instalments from the start?
3. **A course the student already holds:** (a) the package cannot be bought until they ask the office, (b) they still buy the
   whole package and the course they hold is skipped, or (c) the price drops by that course's share. Recommended: (a) for now,
   with a clear message naming the course.
4. **Course category page:** show that category's course packages above its courses? (Exam category pages do not show exam
   packages today.)
5. **Dummy exam packages:** add them now in the sample database, or with the rest after the go?
