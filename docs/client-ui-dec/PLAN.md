# Client UI changes, December 2026: build plan (v2)

v2 written 18 Dec 2026 for implementing agents (Haiku). Each agent reads **§0 and its own section only**.

---

## 0. Rules for every agent (read all of these)

1. **Work only in your worktree**, named in your task message. Never `cd` into `F:\coaching-center-platform`, and never edit files outside your worktree.
2. **Edit only the files your section lists.** If you think another file must change, stop. Say so in your final report and do not edit it. The one exception: a new file you create inside the folders your section names.
3. **Run no tests.** No `vitest`, `npm test`, `mvnw test`, `mvnw verify` and no IT. Tests come in a later wave.
4. **Checks you must run before you commit:**
   - Web: `cd web` and run `node node_modules/typescript/bin/tsc --noEmit -p .`. It must print nothing.
   - Web: `node node_modules/eslint/bin/eslint.js <the files you changed>`. It must report no errors.
   - API, only if you changed Java or SQL: `cd api` and run `./mvnw -q -DskipTests compile` (Git Bash) or `.\mvnw.cmd -q -DskipTests compile` (PowerShell). It must succeed.
5. **Do not start dev servers and do not open a browser**, unless your section says so.
6. **Do not change feature switches** (`SHOP`, `COURSES`, `OFFLINE_ADMISSION` and `lib/config.ts`). The bookstore stays off.
7. **Messages:**
   - Every new string goes into `web/src/i18n/messages/en/<file>.ts` and `web/src/i18n/messages/bn/<file>.ts`, with the same key in both.
   - The `en` file is typed `typeof bn`, so a key missing from either file fails the typecheck.
   - Write Bangla as natural Bangla using the terms already in the files. Do not translate word for word. Where this plan gives the Bangla, use it exactly.
8. **Capitals:** write new English titles, headings, menu items and tab labels in Title Case. Leave small words (a, an, the, and, or, of, in, on, at, to, for, by, with) lowercase unless they come first. Write sentences in normal case.
9. **Code style:**
   - Copy the style of the file you are in: tabs or spaces, comment style, `cn(...)`, `useLocale()` and `t("ns.key")`.
   - Use the theme tokens (`bg-card`, `text-text`, `text-muted`, `bg-accent`, `text-on-accent`, `bg-ok`, `bg-danger`, `border-border`) and no raw hex colours.
   - Keep 44 px tap targets (`min-h-11`).
10. **Commit** on your branch when your section is done, in small commits. Use a plain-English message, ended with this line:
    `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
    **Do not push. Do not merge.**
11. **Final report**, your last message:
    - the files changed;
    - the commits;
    - the output of every check;
    - anything you could not do, and why.

    Do not claim a check passed unless you ran it and saw it pass.

---

## 1. Decisions (settled; do not reopen)

| # | Decision |
|---|---|
| 1 | English titles, headings, menus and tabs in Title Case. A separate wave (G) converts the existing strings. You only write *new* strings that way. |
| 2 | Menu "Blog" → **"Blog & Case Study"** (bn **"ব্লগ ও কেস স্টাডি"**). "Extra" → **"More"** (bn **"আরও"**). |
| 3 | Optional article writer name, shown only when set. |
| 4 | "What are you preparing for?" can be edited by Master Admin: 1 to 4 choices, English and Bangla, with a live preview. |
| 5 | A video card opens `/blog/[id]`. Play on that page opens YouTube in a new tab. Share and Copy link give the `/blog/[id]` address for videos too. |
| 6 | Likes and views are **shown** as the real number + 100. Only the display adds 100; the stored number does not change. |
| 7 | A view is counted on every post-page open and every Play press. No sign-in is needed and there is no limit. |
| 8 | Homepage order: Tracks, Exam categories, **Courses**, **Packages**. Those three sections have centred titles. |
| 9 | The "Begin your preparation today" band is removed. |
| 10 | The phone bottom tab bar is removed. Notifications stay in the menu, with the unread count. The header bell stays. |
| 11 | Homepage desktop: the top bar stays, made taller, with a bigger logo. Homepage phone: the menu button sits at the left and opens a drawer from the left, styled like the student drawer. |
| 12 | The student menu has more sections and gains Notice Board, Blog & Case Study and Materials. Library and Bookstore appear only when `shopEnabled`. |
| 13 | MCQ review: the correct option is solid green with white text; the student's wrong choice is solid red with white text. |
| 14 | The MCQ paper loses the "[n marks]" label, the Mark / Review Later buttons, the review-later state, the grid markers and the submit line. |
| 15 | The written result page gets a "Question Paper" tab, first, before "Evaluated Paper" and "Submitted Paper". It is view only, with no download. It appears only after the exam ends: `endsAt`, or the student's own deadline when the exam has no `endsAt`. |
| 16 | A PDF in full screen opens at 80%. |
| 17 | Every large upload shows a progress bar with a percentage. |
| 18 | The admin sidebar group headings are bigger and clearly separated. |
| 19 | The footer is light in light mode and navy in dark mode. |

## 2. Design items kept open (no agent builds these yet)
| Code | Item |
|---|---|
| D-1 | Dashboard redesign, including the student menu group heading style |
| D-2 | A stylish SYMAM LAW wordmark |
| D-3 | Category and subcategory headers |
| D-4 | Retake request panel |
| D-5 | All / Free / Live / Archived tabs on phones |
| D-6 | The full-screen PDF zoom fix on phones (W0 analyses it) |

**Nobody touches these files in Wave 1:**
- `retake-request-panel.tsx`
- `exam-view-tabs.tsx`
- `home-page.tsx` (the dashboard), except as agent A's §A says
- the category header components

---

## 3. Waves and branches

- **Integration branch:** `feat/client-ui-dec`, from `demo/client-review` at `1d902b0f`. Only the orchestrator merges into it.
- **Wave 1, five build agents and one analysis agent, in parallel:**

  | Agent | Worktree | Branch |
  |---|---|---|
  | A | `F:\cc-wt\cui-a` | `cui/a-shell` |
  | B | `F:\cc-wt\cui-b` | `cui/b-home` |
  | C | `F:\cc-wt\cui-c` | `cui/c-tracks` |
  | D | `F:\cc-wt\cui-d` | `cui/d-blog` |
  | F | `F:\cc-wt\cui-f` | `cui/f-exams` |
  | W0 (analysis) | read-only, main checkout | none |

- **Wave 2:** E (uploads) and the agreed D-items.
- **Wave 3:** G (Title Case), alone.
- **Wave 4:** tests, after Shahriar's go.
- **Wave 5:** release, after Shahriar's go.

**Migration numbers:** **V120** belongs to D. C needs no migration. Nobody else adds one.

---

## §A. Shell, menus, header, footer, admin sidebar (agent A)

**Your files** (only these):
- `web/src/components/shell/student-shell.tsx`
- `web/src/components/shell/site-menu.tsx`
- `web/src/components/shell/student-sidebar.tsx`
- `web/src/components/shell/logo.tsx`
- `web/src/components/shell/site-footer.tsx`
- `web/src/components/shell/staff-sidebar.tsx`
- `web/src/components/shell/nav-panels.tsx`
- `web/src/i18n/messages/{en,bn}/common.ts` (keys `nav`, `studentNavGroup` only)
- `web/src/i18n/messages/{en,bn}/landing.ts` (keys `navExtra`, `navBlog` only)

### A1. Remove the phone tab bar (`student-shell.tsx`)
- Delete the `TabItem` type, `TABS`, the `TabBar` function, `hidesTabBar`, `tabBarVars` and the `showTabs` variable, with every use of them:
  - `data-tabbar`;
  - `style={showTabs ? tabBarVars : undefined}`;
  - the `showTabs && "pb-[calc(5rem+...)]..."` class;
  - `{showTabs ? <TabBar /> : null}`;
  - `tabBarInset={showTabs}`.
- Remove imports that are no longer used.
- `SiteFooter` is called with no props.
- In `site-footer.tsx`, remove the `tabBarInset` prop and its class.
- Leave `bottom-[var(--tabbar-h,0px)]` in other files alone; it falls back to 0.
- Leave `common.nav.tabs` in the messages; Wave G may remove it.

### A2. Student menu sections (`student-sidebar.tsx`)
1. Change `StudentNavGroup` to `"overview" | "exams" | "courses" | "offline" | "site" | "account"`.
2. Make `GROUPS` exactly this, in this order. Skip a group whose items are all switched off.

   | Group | Items (key, href, icon) | Shown when |
   |---|---|---|
   | overview | `dashboard` `/dashboard` LayoutDashboard; `home` `/` Home | always |
   | exams | `myExams` `/my-modules` ClipboardList; `results` `/results` Trophy; `routine` `/routine` CalendarDays | always |
   | courses | `courses` `/courses` BookOpen (match `/courses`); `myCourses` `/my-courses` GraduationCap | `coursesEnabled` |
   | offline | `myBatches` `/offline-activities?tab=mine` School (match `/offline-activities`) | `offlineAdmissionEnabled` |
   | site | `noticeBoard` `/notice-board` Newspaper; `blog` `/blog` PenLine; `materials` `/materials` FileText; `bookstore` `/books` ShoppingBag (only when `shopEnabled`) | always (bookstore only with the shop) |
   | account | `notices` `/notices` Bell; `favourites` `/wishlist` Star; `account` `/account` CircleUserRound | always |

3. Add these message keys under `common.nav`:

   | Key | en | bn |
   |---|---|---|
   | `noticeBoard` | "Notice Board" | "নোটিশ বোর্ড" |
   | `blog` | "Blog & Case Study" | "ব্লগ ও কেস স্টাডি" |
   | `materials` | "Materials" | "ম্যাটেরিয়ালস" |
   | `bookstore` | "Bookstore" | "বইঘর" |

   `StudentNavKey` must include them.
4. Replace `common.studentNavGroup`:

   | Key | en | bn |
   |---|---|---|
   | `overview` | "Overview" | "এক নজরে" |
   | `exams` | "Exams" | "পরীক্ষা" |
   | `courses` | "Courses" | "কোর্স" |
   | `offline` | "Offline Batch" | "অফলাইন ব্যাচ" |
   | `site` | "Read and Learn" | "পড়ুন ও জানুন" |
   | `account` | "Account" | "অ্যাকাউন্ট" |

   Delete `study` and `personal`, then search the codebase (`grep -rn "studentNavGroup" web/src`) to confirm nothing else uses them.
5. Keep the group heading's look as it is (D-1 restyles it later). Keep the counts: `notices` shows the unread count and `results` shows `byGroup.RESULTS`.

### A3. Homepage and visitor menu on phones (`site-menu.tsx`, `student-shell.tsx`)
1. In `SiteMenu`:
   - Replace the text button with an `IconButton` that has a `Menu` icon (`label={t("common.nav.openMenu")}`), and give it the class `xl:hidden`.
   - The `Drawer` gets `side="start"`.
2. In the drawer:
   - Show the items as sections, styled like `StudentNavList`: a small heading per group and icon rows (`min-h-11`, `gap-3`, rounded, `hover:bg-bg`, the current page with `bg-accent/10 font-semibold`).
   - Sections:
     - **Exams**: MCQ `/mcq` ListChecks; Written `/written` PenLine.
     - **Learn**: Courses (only `coursesEnabled`) BookOpen; Packages Package; Admission Form (only `offlineAdmissionEnabled`) School.
     - **More**: Materials FileText (or, with `shopEnabled`, Bookstore ShoppingBag + Free Materials FileText); Notice Board Newspaper; Blog & Case Study PenLine.
   - Section headings use `landing.navExam`, the new `common.nav.learn` (en "Learn", bn "শিখুন") and `landing.navExtra`.
   - Keep Log In and Sign Up at the top and the language and theme pills in the footer, as now.
3. `useSiteNav()` keeps feeding the desktop bar. Only rename its labels (A5). Keep the item type unchanged, so the desktop bar is unaffected.
4. In `StudentShell`'s header:
   - Where `SiteMenu` renders (`wide || !signedIn`), move it so it comes **before** the `<Logo>`, at the left.
   - On `/` for a signed-in **student**, show the student drawer instead of `SiteMenu`: the same `Drawer side="start"` with `StudentNavList` that `drawerApplies` uses.
   - The simplest way: when `wide && student && !pending`, render the drawer and its `IconButton` the same as the `drawerApplies` branch, with the button class `xl:hidden`.
   - Staff on `/` keep `SiteMenu`.
5. Desktop (xl and up): nothing changes except A4.

### A4. Taller homepage header, bigger logo (`student-shell.tsx`, `logo.tsx`)
1. Header row: `h-16` stays on every page except `/`. On `/` (`wide`) use `h-16 lg:h-20`.
2. `Logo` gets a new prop `size?: "md" | "lg"` (default `"md"`):
   - `lg` makes the mark `h-11 sm:h-14 lg:h-16`.
   - `lg` makes the wordmark `text-lg sm:text-xl lg:text-2xl font-bold tracking-tight`.
   - The shell passes `size="lg"` only when `wide`.
3. Do not change the wordmark's font (D-2).

### A5. Labels (`landing.ts`)

| Key | en | bn |
|---|---|---|
| `navExtra` | "More" | "আরও" |
| `navBlog` | "Blog & Case Study" | "ব্লগ ও কেস স্টাডি" |

Rename the `ExtraPanel` comments if needed; keep its name.

### A6. Footer follows the theme (`site-footer.tsx`)
`data-theme` is always set on `<html>`, so the `dark:` variant works. Change the classes so light mode is light and dark mode stays as it is now:

| Now | Becomes |
|---|---|
| `text-on-band` (on `<footer>`) | `text-text dark:text-on-band` |
| `bg-band` (all three blocks) | `bg-card dark:bg-band` |
| the top block | gets an added `border-t border-border dark:border-transparent` |
| `border-on-band/15` | `border-border dark:border-on-band/15` |
| `text-on-band/70` | `text-muted dark:text-on-band/70` |
| `bg-on-band/10` | `bg-bg dark:bg-on-band/10` |
| `hover:bg-on-band hover:text-band` | `hover:bg-text hover:text-card dark:hover:bg-on-band dark:hover:text-band` |

- Check `HEADING`, `LINK` and `ICON` at the top of the file and convert any `on-band` or `band` uses the same way.
- Logo: render `/brand/logo-light.png` with `dark:hidden` and `/brand/logo-dark.png` with `hidden dark:block`, the way `logo.tsx` does.
- The payment chips stay on `bg-white`.

### A7. Admin sidebar group headings (`staff-sidebar.tsx`, near line 166)
1. Each group `<section>`: add `border-t border-sidebar-line pt-3 first:border-t-0 first:pt-0`.
2. Heading `<h2>` class: `px-3 pb-1 text-[0.8125rem] font-bold tracking-wide text-sidebar-text` instead of `text-pill font-semibold uppercase tracking-wide text-sidebar-muted`. Keep `collapsed && "sr-only"`.
3. Before the heading text, add `<span aria-hidden="true" className="me-2 inline-block h-3.5 w-1 rounded-full bg-accent align-[-2px]" />`.
4. The group labels stay in `common.staffNavGroup`; Wave G sets their capitals.

**Done when:**
- typecheck is clean;
- lint is clean on the changed files;
- `grep -rn "TabBar\|tabBarInset\|hidesTabBar" web/src` finds nothing;
- `grep -rn "studentNavGroup.study\|studentNavGroup.personal" web/src` finds nothing.

---

## §B. Homepage sections (agent B)

**Your files:**
- `web/src/components/student/landing/landing-page.tsx`
- `section.tsx`, `categories.tsx`, `courses.tsx`, `featured.tsx` and `closing.tsx`, in the same folder

1. In `landing-page.tsx`:
   - Move `<LandingCourses />` up so the order is `Tracks, ExamCategories, LandingCourses, Featured, BookstoreHomeRow, OfflineAdmission, Upcoming, Steps, Reviews, Contact`.
   - Remove `<Closing />` and its import.
   - Update the doc comment to match.
2. Delete `closing.tsx`, but only if `grep -rn "landing/closing" web/src` finds nothing else. Leave its message keys; Wave G cleans them.
3. Add `align?: "start" | "center"` (default `"start"`) to `Section` in `section.tsx`. When it is `"center"`, the heading block is:

   ```tsx
   <div className="mb-6 flex flex-col items-center gap-4 text-center md:mb-8">
     <div className="max-w-2xl">
       <h2 ...same classes...>{title}</h2>
       {subtitle ? <p className="mt-2 text-body text-muted">{subtitle}</p> : null}
       <span aria-hidden="true" className="mx-auto mt-3 block h-1 w-14 rounded-full bg-accent" />
     </div>
     {action ? <div className="flex flex-wrap items-center justify-center gap-3">{action}</div> : null}
   </div>
   ```

   The `"start"` branch stays exactly as it is.
4. Pass `align="center"` to every `<Section` in `categories.tsx`, `courses.tsx` and `featured.tsx`, including the loading, empty and error returns.
5. Tones, so the sections still alternate:

   | File | Tone |
   |---|---|
   | `categories.tsx` | stays `surface` |
   | `courses.tsx` | becomes `plain` (remove `tone="surface"`) |
   | `featured.tsx` | becomes `tone="surface"` |

6. An `action` that holds a switch plus "See all": check that it still wraps neatly when centred. If the switch and the link sit in one fragment, wrap them in a `<div className="flex flex-wrap items-center justify-center gap-3">`.

**Done when:**
- typecheck is clean;
- lint is clean;
- `grep -n "<Section" ` on the three files shows `align="center"` on every match.

---

## §C. "What are you preparing for?" from data (agent C)

**Storage:** one row in the existing `site_settings` table (V114: `setting_key VARCHAR(64) PRIMARY KEY, value TEXT`), key `homepage.prep_tracks`, holding JSON. **No migration.** While the row is missing, the API returns `null` and the homepage shows today's built-in text.

**Your files:**
- API, new: `api/src/main/java/com/coachingcenter/api/site/PrepTracksController.java`, `PrepTracksService.java`. Copy `HomepageVideoController.java` / `HomepageVideoService.java` in the same package; they are short and are your template.
- Web:
  - `web/src/components/student/landing/tracks.tsx`
  - new `web/src/lib/api/content/prep-tracks.ts`
  - new `web/src/components/staff/site/prep-tracks-editor.tsx` (check that `components/staff/site/` exists; it holds the homepage-video editor)
  - new `web/src/app/(staff)/staff/prep-tracks/page.tsx` (copy `app/(staff)/staff/homepage-video/page.tsx`)
  - new `web/src/i18n/messages/{en,bn}/prepTracks.ts`
  - `web/src/i18n/messages/en.ts`, `bn.ts` (register the namespace like the others)
  - `web/src/components/shell/staff-nav.ts` (one entry)
  - `web/src/i18n/messages/{en,bn}/common.ts`: **only** add `prepTracks` inside `staffNav`

### C1. JSON shape (Java records and TS types must match)

```json
{
  "titleEn": "What Are You Preparing For?", "titleBn": "আপনি কোন পরীক্ষার প্রস্তুতি নিচ্ছেন?",
  "subtitleEn": "...", "subtitleBn": "...",
  "tracks": [
    {
      "id": "uuid string, made by the editor",
      "icon": "gavel",
      "shortEn": "BJS", "shortBn": "বিজেএস",
      "tagEn": "...", "tagBn": "...",
      "titleEn": "...", "titleBn": "...",
      "leadEn": "...", "leadBn": "...",
      "bulletsEn": ["..."], "bulletsBn": ["..."],
      "examLink": { "show": true, "categoryId": null, "type": null },
      "courseLink": { "show": true, "categoryId": null },
      "packagesLink": { "show": true }
    }
  ]
}
```

- `icon` is one of: `gavel`, `scale`, `landmark`, `book-open`, `graduation-cap`, `briefcase`, `file-text`, `shield-check`. They map to the lucide icons of the same names.
- `examLink.type` is `"MCQ"` or `"WRITTEN"` when `categoryId` is set.
- Link targets:

  | Link | Target |
  |---|---|
  | exam, with a category | `/mcq/c/{id}` or `/written/c/{id}` |
  | exam, without a category | `/exams` |
  | course, with a category | `/courses/c/{id}` |
  | course, without a category | `/courses` |
  | packages | `/packages` |
  | course link while `coursesEnabled` is false | never shown |

### C2. API
- `GET /api/v1/public/homepage/prep-tracks` returns the JSON or `null`. It is already public: `GET /api/v1/public/**` is permitted.
- `GET /api/v1/staff/homepage/prep-tracks` returns the JSON or `null`, and needs `SITE_NOTICE_PUBLISH`.
- `PUT /api/v1/staff/homepage/prep-tracks` replaces the whole document, needs `SITE_NOTICE_PUBLISH` (Master Admin only), and returns the saved JSON.
  - Validate with the project's existing validation exception, the one `HomepageVideoService` or `BlogStaffService` uses:

    | Field | Rule |
    |---|---|
    | tracks | 1 to 4 |
    | each short name | 1 to 40 chars |
    | each tag | at most 80 chars |
    | each title | 1 to 120 chars |
    | each lead | at most 300 chars |
    | bullets | 0 to 8 per language, each 1 to 160 chars |
    | icon | in the list |
    | heading | 1 to 120 chars |
    | subtitle | at most 200 chars |
    | category IDs | when set, the category exists |

    For the existence check, use a `select exists(...)` on the exam and course category tables. Find their names with `grep -rn "CREATE TABLE.*categor" api/src/main/resources/db/migration`.
  - Record an audit entry with `audit.record("HOMEPAGE_PREP_TRACKS_SET", AuditRecorder.SITE_SETTING_ENTITY, null)`.
- `DELETE /api/v1/staff/homepage/prep-tracks` restores the built-in text by deleting the row. It needs `SITE_NOTICE_PUBLISH` and records the audit entry `HOMEPAGE_PREP_TRACKS_RESET`.
- Parse and write the JSON with the Jackson `ObjectMapper` bean (constructor injection).

### C3. Homepage (`tracks.tsx`)
- Load with a React Query hook `usePrepTracks()` from `prep-tracks.ts`, which uses `apiRequest`, as the homepage video's hook does. Find it with `grep -rn "homepage-video" web/src/lib`.
- Pick the `En` or `Bn` fields by `locale`.
- When the data is `null` or still loading, render today's built-in content from `landing.*` exactly as now. Keep the current code path as the fallback, so nothing changes on screen before an admin saves.
- Keep today's layout, tab behaviour, keyboard handling and motion exactly. Only the data source changes.
- Export the presentational part as `PrepTracksView({ data, locale })`, so the editor can use it for its preview.

### C4. Staff editor (`/staff/prep-tracks`)
- Staff nav entry in `staff-nav.ts`: key `prepTracks`, group `website`, href `/staff/prep-tracks`, access `{ MASTER_ADMIN: "full" }`, icon `ListChecks`. Place it after `homepageVideo`. Add the `"prepTracks"` key to the nav key union.
- `common.staffNav.prepTracks`: en "Preparation Tracks", bn "প্রস্তুতির ট্র্যাক".
- The page has a `PageHeader` with breadcrumbs (Dashboard → Preparation Tracks), and two columns from `lg` (stacked on phones).

**Left column, the form:**
- Heading and subtitle, each with English and Bangla fields side by side (stacked on phones).
- A list of track cards, each with:
  - its number, and up/down buttons (`IconButton`, disabled at the ends);
  - Delete, behind a `ConfirmDialog`;
  - the icon picker: a row of 8 toggle buttons with `aria-pressed`;
  - short name, tag, title and lead fields in En and Bn;
  - a bullet editor per language: rows with a text input, up/down and remove, plus an "Add Point" button turned off at 8;
  - an exam link toggle plus a category select. The options come from the existing staff exam category list hook, labelled "MCQ · name" / "Written · name", with the first option "All Exams".
  - a course link toggle plus a course category select from the existing course category hook, with the first option "All Courses". It is hidden while `coursesEnabled` is false.
  - a packages link toggle.
- An "Add Track" button, turned off at 4, with a hint "Up to 4 tracks".

**Right column:**
- A sticky live preview using `PrepTracksView`, with an English / Bangla switch.

**Saving:**
- Save (primary) sends the PUT; Discard resets to the loaded data; "Restore Default" sends the DELETE behind a `ConfirmDialog`.
- Use the project's unsaved-changes guard, the same way another staff editor does (`grep -rn "useUnsavedChanges\|UnsavedChanges" web/src/components/staff | head`).
- When nothing is saved yet, the form starts from today's built-in text in both languages. Read the built-in strings from both message sets: `useLocale` may expose `messages`; if not, import `bn/landing` and `en/landing` directly.
- Client-side checks mirror §C2; show field errors with the project's `Field` component. Show server validation errors on their fields where the API names the field, and in a toast otherwise.

**Messages:**
- All editor strings go in `prepTracks.ts`, in Title Case for labels and headings and natural Bangla.
- **Done when:** typecheck is clean, lint is clean, and the API compiles.

---

## §D. Blog & Case Study (agent D)

**Your files:**
- API:
  - `api/src/main/resources/db/migration/V120__blog_writer_and_views.sql` (new)
  - `api/src/main/java/com/coachingcenter/api/site/content/BlogPublicService.java`, `BlogPublicController.java`, `BlogStaffService.java`, `BlogStaffController.java` if needed, `ContentSupport.java` if the records live there
  - `api/src/main/java/com/coachingcenter/api/auth/config/SecurityConfig.java` (one line)
- Web:
  - `web/src/components/content/blog/*`
  - `web/src/lib/api/content/blog.ts`
  - `web/src/i18n/messages/{en,bn}/blog.ts`

### D1. Migration V120

```sql
-- Optional writer name on articles, and a view count (client UI changes, Dec 2026).
ALTER TABLE blog_posts ADD COLUMN writer_name VARCHAR(120) NULL;
ALTER TABLE blog_posts ADD COLUMN view_count BIGINT NOT NULL DEFAULT 0;
```

### D2. API
- **Staff input:**
  - Add an optional `writerName` to the post input record. Trim it, and store an empty value as null.
  - It is at most 120 chars, and allowed only on an `ARTICLE`; for a `VIDEO`, store null.
  - The staff post view returns `writerName` and `viewCount`.
- **Public card:**
  - Add `String writerName` and `long viewCount` to `BlogPublicService.Card`, and select `p.writer_name` and `p.view_count` in `SELECT`.
  - Keep the record order sensible and update every constructor call.
- **New endpoint:** `POST /api/v1/public/blog/posts/{id}/view`:
  - runs `update blog_posts set view_count = view_count + 1 where id = ? and status = 'PUBLISHED' and deleted_at is null`;
  - returns `{ "viewCount": n }` for that post;
  - returns 404 when nothing was updated, using the same not-found helper the service already uses.
- **`SecurityConfig`:** next to the blog like lines, add `.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/blog/posts/*/view").permitAll()`.
- Likes are unchanged on the server.

### D3. Web types and hooks (`blog.ts`)
- Add `writerName: string | null` and `viewCount: number` to `BlogCard` and `StaffBlogPost`.
- Add `writerName?: string | null` to `BlogPostInput`.
- Add `useCountView()`, a mutation that POSTs `/view`. It fires and forgets: errors are ignored and there is no toast.
- Add `export const SHOWN_COUNT_BASE = 100;` and `export function shownCount(n: number) { return n + SHOWN_COUNT_BASE; }`.

### D4. Display
- **Like button** (`like-button.tsx`): show `shownCount(likeCount)` wherever the number appears, including the aria labels. Like and unlike keep working on the real count.
- **Views:** show `Eye` + `shownCount(viewCount)` on both card kinds, next to the date line, and in the post page meta. Add the key `blog.views`: en "{count} views", bn "{count} বার দেখা হয়েছে". Format numbers with `formatNumber(..., locale)`.
- **Writer name:**
  - Shown on article cards (under the title, `text-meta text-muted`) and on the post page meta.
  - Format: en "By {name}", bn "লেখক: {name}", key `blog.byWriter`.
  - Shown only when `writerName` is set.
  - Staff editor (`blog-staff-editor.tsx`): a "Writer Name (Optional)" field (en) / "লেখকের নাম (ঐচ্ছিক)" (bn), for articles only, with max length 120. Add it to `Form`, its defaults and the save input.

### D5. Video post page
- `VideoCard` in `post-cards.tsx`: both the thumbnail link and the title link go to `/blog/${card.id}` using `next/link`, with no `target`. Update the doc comment.
- `VideoPanel` in `blog-post-page.tsx`:
  - Keep the thumbnail plus Play.
  - Clicking it opens YouTube in a new tab (unchanged), **and** calls `countView.mutate()` before the browser follows the link. Use `onClick`; do not `preventDefault`.
  - The "Watch on YouTube" link counts a view the same way.
- On the post page, count one view on mount, for every kind:
  - Run it in a `useEffect` keyed on `id`, with a `useRef` guard so React Strict Mode's double mount in dev counts once.
  - After a count, update the cached post's `viewCount` with `queryClient.setQueryData`, or just invalidate.

### D6. Share link (`blog-links.ts`, `share-menu.tsx`)
- `shareTarget` returns `${base}/blog/${id}` for every kind. Remove the YouTube branch.
- `ShareMenu` no longer needs `youtubeId`. Remove the prop and update its callers.
- Update the doc comments ("A video shares its YouTube link" is no longer true).

### D7. Names
- Change the public blog page title and heading in `blog.ts` messages from "Blog" to "Blog & Case Study" (bn "ব্লগ ও কেস স্টাডি").
- Leave the staff page title as is, unless it reads "Blog" alone; if so, use the same rename.

**Done when:**
- typecheck is clean, lint is clean, and the API compiles;
- `grep -rn "youtube.com/watch" web/src/components/content/blog/post-cards.tsx` finds nothing.

---

## §F. Exams, student side (agent F)

**Your files:**
- Web:
  - `web/src/components/student/sitting/mcq-paper.tsx`, `paper-question.tsx`, `mcq-question.tsx`, `selection.ts`
  - `web/src/components/student/result/result-page.tsx`
  - `web/src/components/pdf/pdf-viewer-impl.tsx`
  - `web/src/lib/api/exam/sitting.ts`
  - `web/src/lib/api/exam/*` result types, wherever the result view type lives (`grep -rn "evaluatedPdf" web/src/lib/api`)
  - `web/src/i18n/messages/{en,bn}/sitting.ts`, `result.ts`
- API:
  - `api/src/main/java/com/coachingcenter/api/exams/LiveExamSittingService.java`, `LiveExamSittingController.java`
  - the result view record that has `answerPdf` / `evaluatedPdf` (`LiveExamEvaluationService.java` near line 647, and where `LiveExamSittingService.java` near line 344 builds it)

### F1. Remove the review markers from the MCQ paper
- **`paper-question.tsx`:**
  - Delete the `<span className="tabular-nums">[{labels.marks(...)}]</span>` and the whole flag `<button>`.
  - If the right-hand `<div>` is then empty, delete it.
  - Remove the props `flagged` and `onFlag`, and the labels `mark`, `marked` and `marks` from its labels type.
- **`mcq-question.tsx`:**
  - Delete the flag button (lines ~93–100) and the props `flagged` / `onFlag`, and the `flag` label.
  - **Keep** the `reviewing` styles (see F2).
  - If it shows a per-question marks label, delete that as well.
- **`mcq-paper.tsx`:**
  - Delete the `flagged` state, `flaggedRef`, the `flag` callback, `flaggedNumbers` and their uses.
  - In the grid, delete `isFlagged`, `data-flagged` and the thick-border branch; always use `border-[1.5px]`. Remove the flagged part of the aria label and the flagged icon.
  - Delete the `flaggedNumbers` prop and its `<p>` in the submit dialog.
  - Remove `toggleFlag` from the imports, and the `mark`, `marked` and `marks` entries from `paperLabels`.
  - Backups: `writeBackup` gets `{ selection, savedAt }`.
- **`selection.ts`:**
  - Remove `flagged` from the backup type and from `writeBackup`'s input.
  - `readBackup` ignores any old `flagged` field.
  - Delete `toggleFlag`.
- **`result-page.tsx`:** remove the `flagged={false}` and `onFlag={() => undefined}` props.
- **Messages:** delete `sitting.paper.flag`, `mark`, `marked`, `sitting.grid.flagged` and `sitting.submit.flagged` from en and bn, after `grep -rn` shows no other use. Keep `sitting.paper.marks` if anything else still uses it; otherwise delete it too.

### F2. Solid review colours (`mcq-question.tsx`, around lines 105–140)
- When `isCorrect`, the option row gets `border-ok bg-ok text-white`.
- When `isWrongChoice`, it gets `border-danger bg-danger text-white`.
- Inner text, letter, "Correct answer" and "Your answer" labels inside those rows must be white too. Replace `text-ok` / `text-danger` / `text-muted` inside them with `text-white`, and set any letter circle to `border-white text-white`.
- The paper theme's ink colours must not override them: check `paperClass` uses in the row, and skip them when the row is correct or wrong.
- Keep a non-colour cue on both:
  - correct: a `Check` icon (lucide) before the "Correct answer" label;
  - wrong: an `X` icon with the label `result.review.yourAnswer`. If that label is not already shown in the row, add it.
- Contrast check: `--ok` is `#2f9e44` (light) and `#40c057` (dark); white on `#40c057` is too weak. Do the following:
  - In `web/src/app/globals.css`, in the two dark blocks, add `--ok-solid: #2b8a3e;`. Add `--ok-solid: #2f9e44;` in the light `:root` block, and `--danger-solid: #b42318;` in both.
  - Next to the existing `--color-ok` line, add `--color-ok-solid: var(--ok-solid);` and `--color-danger-solid: var(--danger-solid);`.
  - Use `bg-ok-solid` / `border-ok-solid` and `bg-danger-solid` / `border-danger-solid`.
  - Add `web/src/app/globals.css` to your file list for this step only.

### F3. Question Paper tab on the written result page
**API:**
- In `LiveExamSittingService`, add `public Path pastQuestionPdf(UUID examId, UUID studentId)`:
  - The student's latest participant for the exam (`latest(examId, studentId)`); 404 if there is none.
  - `endsAt = exam.getEndsAt()`. When it is not null, the paper is open once `now >= endsAt`. When it is null, use `participant.getDeadlineAt()`. Before that, throw `notOpen()`.
  - The file is `paperFile(exam, participant.getQuestionPaperId())`; 404 when null. Return `storedFile(stored)`.
- In `LiveExamSittingController`, add `GET /api/v1/live-exams/{id}/my-question-pdf`:
  - `requireStudent()`, then `privatePdf(PdfResponses.choose(viewCopies, sittings.pastQuestionPdf(id, actorId()), false))`.
  - Never serve the original, so there is no download.
- In the result view record, add `boolean questionPdf`. It is true when the paper rule above passes and a file exists. Set it where the record is built (`LiveExamSittingService` near line 344), and pass `false` everywhere else the record is built (`grep -rn "new .*Result(" api/src/main/java/com/coachingcenter/api/exams`).

**Web:**
- In `sitting.ts`, add `export function myQuestionPdfPath(examId: string) { return \`/api/v1/live-exams/${examId}/my-question-pdf\`; }`.
- Add `questionPdf: boolean` to the result type.
- In `result-page.tsx`:
  - The tabs block shows when `written && (data.questionPdf || data.answerPdf || data.evaluatedPdf)`.
  - Tabs, in order: `question` ("Question Paper", only when `data.questionPdf`), `evaluated`, `submitted`.
  - `paperTab` type: `"question" | "evaluated" | "submitted"`. The default stays `evaluated`.
  - The question tab renders:

    ```tsx
    <PdfViewer
      load={(o) => apiBlob(myQuestionPdfPath(examId), o)}
      cacheKey={`${myQuestionPdfPath(examId)}#${pdfScope}`}
      fileKind="question"
      studentLine={studentLine}
      label={t("result.written.questionPaper")}
    />
    ```

    with no `allowDownload` and no `download`.
- **Messages:**

  | Key | en | bn |
  |---|---|---|
  | `result.written.tabQuestion` | "Question Paper" | "প্রশ্নপত্র" |
  | `result.written.questionPaper` | "Question paper" | "প্রশ্নপত্র" |

### F4. Full screen at 80% (`pdf-viewer-impl.tsx`, near line 369)
Where full screen sets the zoom to `0.5`, use `0.8`, and update the comment. Do nothing else in this file (D-6 is later).

**Done when:**
- typecheck is clean, lint is clean, and the API compiles;
- `grep -rn "toggleFlag\|onFlag\|flaggedNumbers" web/src` finds nothing.

---

## §W0. Analysis only (agent W0, no code changes)

**Goal:** find why a PDF in full screen cannot be zoomed on a phone (D-6), and take screenshots for the design talks.

1. **Read** `web/src/components/pdf/pdf-viewer-impl.tsx`, especially:
   - full screen (around line 200);
   - the pinch handler (around line 650);
   - the overlay's scroll container;
   - every `touch-action` and `overscroll` class.

   Also read the viewport settings (`web/src/app/layout.tsx`: `viewport`, `maximum-scale`, `user-scalable`) and `web/src/components/ui/dialog.tsx` (a viewer inside a dialog).
2. **Write** `docs/client-ui-dec/W0-PDF-ZOOM.md`:
   - the likely causes, each with file:line, ranked;
   - how each one breaks pinch or the zoom buttons on iOS Safari and Android Chrome;
   - a proposed fix (code described, not applied);
   - what a real-device check must confirm.
3. **Screenshots**, only if a dev server is already answering on `http://localhost:3000` (check with `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000`). Do not start servers.
   - Use the Playwright browser tools at 390×844 and 1440×900, in light and dark.
   - Pages:
     - `/dashboard` (signed in as `student1@example.com` / `root1234`, sample DB);
     - an exam category page under `/mcq`;
     - a course category page under `/courses`;
     - an exam list with the All / Free / Live / Archived tabs.
   - Save them to `docs/client-ui-dec/shots/` and list them in the report.
   - If no server answers, say so and skip this step.

**Do not edit any file except the report and the screenshots.**

---

## §V. Browser verification (Playwright), after all build waves

**When:** after Waves 1, 2 and 3 are merged into `feat/client-ui-dec`, and before the vitest and API tests of Wave 4. The Wave 4 line "a browser check of every item" is replaced by this section. Shahriar asked for it on 18 Dec 2026.

**Who:** one agent at a time (no parallel browsers on the same servers). It reports a pass or fail for every row below, with a screenshot name as evidence. A row is only "pass" if it was seen in the browser. Anything not reached is "not checked", never "pass".

### V0. Setup (from `F:\cc-wt\cui-main`, never the main checkout)
1. API on port 8092, started in its own process (`Start-Process` on `mvnw.cmd`, see the dev-server note): env `SERVER_PORT=8092`, `COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`, **no shop switch**, database `coaching_center_sample`, `FILE_STORAGE_DIR=F:\coaching-center-platform\api\var\files`. Flyway applies **V120** to the sample DB on start; confirm in the log. The worktree needs `api/.env` (git-ignored): copy it from the main checkout, never print or log its contents.
2. Web on port 3000: `node node_modules/next/dist/bin/next dev --webpack -p 3000` in `cui-main\web`, with `web/.env.development.local` holding `NEXT_PUBLIC_COURSES=1` and `NEXT_PUBLIC_OFFLINE_ADMISSION=1` and **no** `NEXT_PUBLIC_SHOP`. If an existing route 404s, delete `web/.next/dev` and restart.
3. Accounts (sample DB): student `student1@example.com` / `root1234`; System Admin `staff1@example.com` / `root1234`; Master Admin `master@example.com` (password from `api/.env`, typed by the agent into the login form only, never written anywhere).
4. Sample content: make sure the DB has at least 2 exam categories, 2 course categories, a published article with and without a writer name, a published video post, a finished MCQ exam the student sat, a finished **written** exam with a question paper, a submitted script and an evaluated script, and one live (not yet ended) written exam. Seed through the API or the staff screens if missing. Note what was seeded in the report.
5. No real payment, no email sending changes, no edits to production-like data. Stop the servers started here when done, by their process IDs only.

### V1. Matrix
Run every row at **1440×900 and 390×844**, in **light and dark**, in **English and Bangla**, unless the row says otherwise. Save screenshots to `docs/client-ui-dec/shots/v/` named `<row>-<viewport>-<theme>-<lang>.png`. After each page load, read the browser console and network: **any console error or failed request (other than expected 401s on signed-out pages) fails the row.**

### V2. Checks, by change

**Visitor (signed out)**

| ID | Page | Expected result |
|---|---|---|
| V-01 | `/` | Section order after the hero: numbers, preparation tracks, exam categories, courses, packages, offline admission, upcoming exams, how to start, reviews, contact. There is no "Begin your preparation today" band at the bottom. |
| V-02 | `/` | The Exam categories, Courses and Packages titles are centred, with the gold underline; subtitle centred; the section's switch or "See all" is centred under it. Check at 390 px that nothing overflows. |
| V-03 | `/` | Packages: the Exam packages / Course packages switch works and keeps its state while the cards change. |
| V-04 | `/` | Tone alternates between sections (no two neighbours with the same background), both themes. |
| V-05 | `/` desktop | Header is taller (about 80 px) and the logo mark and the name are visibly larger. Top bar links still fit at 1280 and 1440 wide, with no wrapping. (Wordmark font is D-2, not checked yet.) |
| V-06 | `/` phone | Menu button is an icon at the **left** of the header. It opens a drawer from the **left** with sections (Exams, Learn, More), icon rows, Log In and Sign Up at the top, language and theme switches at the bottom. Escape and the close button close it; focus returns to the button. |
| V-07 | `/` phone drawer | Items: MCQ, Written, Courses, Packages, Admission Form, Materials, Notice Board, **Blog & Case Study**. **No** Library or Bookstore entry (shop is off). Every link goes to a page that loads. |
| V-08 | `/` desktop bar | The menu reads **More** (not "Extra") and, inside it, Notice Board and **Blog & Case Study**. Bangla reads আরও and ব্লগ ও কেস স্টাডি. |
| V-09 | footer, every public page | Light mode: light footer with dark readable text, visible logo, payment chips legible, social icons visible, link hover works. Dark mode: navy as before. Check contrast by eye on every block. |
| V-10 | `/` | The preparation section shows the built-in BJS and Bar Council text before anything is saved (identical to today), in both languages. |

**Blog & Case Study**

| ID | Page | Expected result |
|---|---|---|
| V-11 | `/blog` | Page title and heading say "Blog & Case Study". Cards show likes and views starting from 100 (a post with 0 real likes shows 100). |
| V-12 | `/blog` | An article **with** a writer name shows "By {name}" on the card and the post page; one **without** shows nothing extra and looks like before. |
| V-13 | `/blog` | Clicking a **video** card (thumbnail or title) opens `/blog/{id}` on the same site, not YouTube. |
| V-14 | `/blog/{video id}` | The page shows the video thumbnail with a Play button. Pressing Play opens YouTube in a **new tab** and the view count goes up by 1 after reload. The "Watch on YouTube" link does the same. |
| V-15 | `/blog/{any id}` | Opening the page adds exactly 1 view (reload twice and see +1 each time; no double count on first load). Works signed out and signed in. |
| V-16 | `/blog` and a post | Like, then unlike: the shown number goes 100 → 101 → 100. A signed-out visitor can like. |
| V-17 | Share menu on a **video** post and card | Copy Link puts `…/blog/{id}` on the clipboard (read it back with the page's clipboard API or by pasting into a field), **not** a YouTube address. Facebook / WhatsApp / X / LinkedIn / Telegram links in the menu contain the `/blog/{id}` address. Opening the copied link lands on the video post page. |
| V-18 | `/blog` article card share | Unchanged: shares the article page. |
| V-19 | `/staff/blog` (System Admin) | Article editor has the optional Writer Name field (max 120); video editor does not. Saving with it empty works. Saving with it filled shows it publicly after publish (Master Admin publishes). |

**Student, signed in (`student1`)**

| ID | Page | Expected result |
|---|---|---|
| V-20 | any student page, phone | **No bottom tab bar.** Page content reaches the bottom with no empty strip; sticky action bars (for example on an exam detail page) still sit at the bottom edge. |
| V-21 | any student page, phone | Header menu button at the left opens the drawer with sections: Overview, Exams, Courses, Offline Batch (only if the student has the offline item switched on), Read and Learn, Account. Notifications is inside it with the unread badge when there are unread notices. The header bell is still there and shows the count. |
| V-22 | drawer and desktop sidebar | **Read and Learn** holds Notice Board, Blog & Case Study, Materials. **No** Library and **no** Bookstore anywhere. Every item opens a page that loads; the current page is highlighted. |
| V-23 | desktop sidebar | Sections are visible with their headings, and collapsing the sidebar still works (headings hidden, dividers shown). |
| V-24 | `/` signed in as student, phone | Same drawer as the dashboard, from the left, same button position. Desktop keeps the top bar. |
| V-25 | footer on student pages | No extra padding gap at the bottom on phones. |

**Exams**

| ID | Page | Expected result |
|---|---|---|
| V-26 | MCQ sitting (start a live or practice MCQ) | Every question shows **no** "[n marks]" label and **no** Mark button. The question-number grid has no flagged style. The submit dialog has no "Marked to review later" line. Selecting options and submitting still work. |
| V-27 | MCQ sitting reload | After picking answers and reloading, the answers are kept (the backup still works without the flags). Also with an old backup in `localStorage` that still has a `flagged` field: no error. |
| V-28 | MCQ result review (after the deadline) | The correct option is a **solid green block with white text** and a check icon; the student's wrong choice is a **solid red block with white text** and a cross icon. A right answer the student picked shows green only. Check the text is readable (contrast) in light and dark, English and Bangla, on a multi-answer question too. |
| V-29 | written result, exam ended | Tabs in order: **Question Paper**, Evaluated Paper, Submitted Paper. The Question Paper tab shows the PDF inline with **no Download button** and no download in the viewer toolbar. Evaluated and Submitted still behave as before (with download). |
| V-30 | written result, exam **not yet ended** | No Question Paper tab, and a direct GET of `/api/v1/live-exams/{id}/my-question-pdf` as that student returns an error (not the PDF). Record the status code. |
| V-31 | `my-question-pdf` as another student / signed out | Refused (401 or 403/404). |
| V-32 | any PDF viewer, **full screen**, 1440 and 390 | Opens at **80%** (the zoom label reads 80%), a whole page width is readable. Zoom in and out still work; leaving full screen does not change the zoom. (The phone pinch problem is D-6 and is only noted here: report what happens, do not fix.) |

**Admin**

| ID | Page | Expected result |
|---|---|---|
| V-33 | `/staff` sidebar (Master Admin), 1440 and a 768 tablet width | Group headings are larger and bold with a gold bar, with a divider line between groups, readable in light and dark. Collapsed sidebar: headings hidden, still no overlap. |
| V-34 | `/staff/prep-tracks` (Master Admin) | The page exists in the Website group. System Admin does not see the entry, and opening the URL as System Admin is refused. |
| V-35 | editor | Initial form shows today's built-in text in English and Bangla. Add Track works up to 4 then is disabled; delete asks for confirmation; up/down ordering works; icon picker has 8 choices; bullets can be added (max 8), reordered, removed; exam, course and packages link toggles and category selects work; the course controls are hidden when courses are off. |
| V-36 | editor validation | Empty short name or title, or a 41-char short name, is refused with a message on the field. A fifth track cannot be added. |
| V-37 | editor preview | The live preview updates as you type and the English / Bangla switch changes it. |
| V-38 | save then `/` | After Save, the homepage shows the edited tracks in the current language, in order, with the chosen icons and bullets and working links: exam link opens the chosen category, course link the chosen category, packages link `/packages`. Unticked links are not shown. Reload keeps it. |
| V-39 | Restore Default | After confirming, the homepage shows the built-in text again. |
| V-40 | unsaved changes | Leaving the editor with edits shows the unsaved-changes dialog. |

**Regression sweep (quick pass on both viewports, signed in and out)**
`/exams`, `/mcq`, `/written`, `/courses`, `/packages`, `/materials`, `/notice-board`, `/results`, `/routine`, `/account`, `/dashboard`, `/login`, `/register`: each loads with no console error, no horizontal scroll, no overlapping header. `/books` must still be unreachable from every menu (shop off).

### V3. Not checked here (named, so nobody assumes they were)
- D-1 to D-6 designs (dashboard, wordmark font, category headers, retake panel, phone tabs, phone PDF pinch) until they are built.
- Real-device iOS/Android behaviour. Playwright emulation only approximates touch; anything about phone pinch needs a real phone.
- Title Case (Wave G) is checked in V4 below once G is merged.
- Payments, email, production data.

### V4. After Wave G
Re-run V-01, V-08, V-11, V-21, V-29, V-33 and V-35 in English, and look at ten more pages for any English title or heading that is not Title Case, or a sentence that was wrongly changed (hints, errors, body text must stay in normal case). Bangla must look unchanged.

### V5. Report
`docs/client-ui-dec/V-REPORT.md`: one table of every ID with pass, fail or not checked, the viewport/theme/language tried, the screenshot name, and for each fail the observed result, the expected result and the likely file. Failures go back to the owner section's agent as a fix task; the whole failing row is re-run afterwards.

---

## §H. Round 2 plan (18 Dec 2026, evening): what is left, re-checked

Status after the design talks and the Title Case sweep. Everything below is on `feat/client-ui-dec` in `F:\cc-wt\cui-main`; nothing is pushed.

### H0. Done since the plan was written
D-1 dashboard (navy doors, button-style titles, sidebars), D-2 wordmark (Montserrat), D-3 category header band and button-style titles, D-4 retake panel (amber, status card, notice `RETAKE_REQUESTED` with Flyway **V121**, My Orders chip), D-5 exam tabs (one horizontal row, only above 4 exams, four equal segments on a phone), PDF-based palette for light and dark, "How to Start" animated section, prep-tracks wide editor with Full Preview and Hide Preview, Title Case on English titles, plural fixes ("1 package"), tighter student sidebar.

### H1. Re-check of what the updates change (read before building)
- **Title Case changed 478 English strings.** Any test, Playwright script or doc that matches an English title is stale. Tests wait for Wave 4.
- **V121 is new.** The release must run it, and the API code needs it (a retake request inserts `RETAKE_REQUESTED`). Rehearse on a production copy.
- **The Retake panel and My Orders chip make one extra request per written exam row.** Fine now; watch it if a student owns many written exams.
- **`SectionHeading` now wraps** (`flex-wrap`), which affects every dashboard section. Checked on the dashboard and category pages only.
- **The exam tabs hide on short lists.** `view=` in a URL keeps them visible (so a student can leave a filtered tab).

### H2. Wave 2, uploads with a progress bar (decision 17)
**Finding.** `apiUpload` already reports progress (XHR, with a stall timeout and one token refresh). `FileDrop` (`ui/file-drop.tsx`) already draws a progress bar. Only three upload paths use them: the LMS file drop, the staff question PDF (`written-paper.tsx`) and the student's written answer PDF (`written-sitting.tsx`). The other uploads either use `apiUpload` without `onProgress`, or use plain `apiRequest` with a `FormData` body, which has no progress at all.

**What "large" means here.** Every document upload (PDF, Word, Excel) and every answer script. Photos and covers (images) keep their busy state; they are small and capped.

**Build.**
1. One shared pair: a `useUploadProgress()` hook (percent or null, `onProgress`, `reset`) and an `UploadProgress` bar (a `role="progressbar"` with the percentage as text, English and Bangla). `FileDrop` keeps using its own bar.
2. Move the document uploads from `apiRequest` to `apiUpload` with `onProgress`: staff routine PDF (`staff-catalog.ts` ~489), offline signed form, batch routine (`offline-admin.ts`), batch-pay routine (`offline-batch-pay.ts`), offline result sheets (`offline-results.ts`), notice PDF (`site-notices.ts`).
3. Add `onProgress` and the bar to the uploads that already use `apiUpload`: materials file, staff evaluation PDF (marking and people), book sample PDF, Word question import, book import.
4. Each form shows the bar from the first byte and removes it when the upload ends or fails. A failure shows the existing error text and a way to retry.

**Check.** Throttled network in Playwright (CDP `Network.emulateNetworkConditions`) with a multi-MB PDF; the percentage rises and ends at 100; a 401 mid-upload still refreshes once.

### H3. D-6, phone full-screen PDF pinch
From `W0-PDF-ZOOM.md`: the scroller's `touch-action: pan-x pan-y` blocks the browser pinch and the app's own handler is cancelled by the browser. Fix in one file (`pdf-viewer-impl.tsx`): the scroller owns the gesture (`touch-none overscroll-contain`), one finger pans, two fingers pinch about their midpoint, scroll is corrected on release. Full screen already opens at 80%. **Verified only with Playwright touch emulation here; it still needs a real iPhone and Android before release.**

### H4. Prep-tracks editor polish
E-01: each link switch gets a visible word, not only an aria-label. E-02: the "Points" inputs get a usable width in the editor.

### H5. Decisions still needed from Shahriar
- **N-05, `/my-question-pdf`.** Strict (serve only the viewing copy; refuse until one exists) or serve the original when no viewing copy exists. Default until answered: leave as is, and say so in the release note.
- **Agent commit trailers.** Rewrite the Haiku/Opus trailers on the agent commits before the final merge, or keep them.
- **Cover and photo uploads.** Leave without a percentage (as in H2), or add the bar there too.

### H6. After the builds
V4 browser pass (dark, Bangla, phone), staff-page sweep, reduced-motion check on "How to Start", admin rail wordmark; then update `V-REPORT.md`, `ORCHESTRATOR-STATUS.md` and the memory file. Wave 4 (tests) and Wave 5 (release) wait for the go.

## I. Homepage hero videos (18 Dec 2026)
Shahriar's request: several videos the visitor can swipe through, and, with no video, the page design's "Next Exam" card (from `হোম পেইজ.pdf`: exam name, days / hours / minutes left, a register button). Decided: videos are YouTube links, as before (no file upload; there never was a hero image upload, only the fixed classroom photo).
- API: `site_settings.homepage_videos` holds a JSON list (no migration); the old single video is read as a list of one until the list is first saved. `GET /api/v1/public/homepage-video` and `GET /api/v1/staff/homepage-video` answer `{videos:[{videoId,title}]}`. `PUT` adds one by link (max 8, `VALIDATION_FAILED` with message `TOO_MANY`), `PUT .../order` sets the order, `DELETE ...?videoId=` removes one.
- Web: `HomepageVideoSettings` lists the videos with move up / down and remove; the hero is a scroll-snap row with arrows (md+), dots, a player that loads on play and stops when the visitor moves on. No video: next exam card; no exam coming either: the classroom photo.
- Tests to update in the test wave: `tests/homepage-video/homepage-video-settings.test.tsx`, `tests/landing/landing.test.tsx`, and an API IT for the list.

## J. Blog categories (18 Dec 2026)
Shahriar's request: optional categories for Blog & Case Study posts; a category picker beside the search, where the search is an icon that opens into a box when tapped; one category per post, no sub-categories; a category choice in the admin editor.
- **Flyway V122** `blog_categories(id, name_en, name_bn NULL)` (unique by lower English name) and `blog_posts.category_id` (nullable, `ON DELETE SET NULL`). No categories are seeded: the Master Admin adds them.
- **API:** `GET /api/v1/public/blog/categories` (only categories with a published post); `GET /api/v1/public/blog/posts?categoryId=`; staff `GET/POST/PUT/DELETE /api/v1/staff/blog/categories` (read: `SITE_NOTICE_EDIT`; write: `SITE_NOTICE_PUBLISH`); `PostInput.categoryId` and `StaffPost.categoryId`. Audit: `BLOG_CATEGORY_CREATED/UPDATED/DELETED`.
- **Web:** `/blog` toolbar = type tabs on the start, search icon + category button on the end (`?category=` in the address; the button is hidden when no category has a post); the staff post editor has an optional Category select; the staff list has a Category column and a "Categories" manager dialog (add, rename, delete; Master Admin only).
- **Tests to write in the test wave:** category CRUD and permissions IT, `categoryId` filter, delete leaves posts, public list hides empty categories; web tests for the picker, the search icon and the editor select. The `PostInput` record gained a field, so existing API tests that construct it need `null` added.

## K. Library home, menu and book card (18 Dec 2026)

Shahriar chose mockup `mockups/library-home-card.html` option 3 (hero with pictures on the right) for the home and the section 6 card
(one badge, discount first). Web only: no API or database change. The release still keeps the shop off.

- **K1 Menu.** With the shop on, the top bar has one "Library" link to `/books` (no dropdown) and the phone menu one "Library" line.
  With the shop off, nothing changes ("Materials" stays).
- **K2 Free books are a filter.** The browse page gets a "Show" choice at the top of its filters: "Books for Sale" or "Free Books"
  (`/books/browse?type=free`). Free Books lists the free PDFs (topic chips, search, read or save), the same list as `/materials`.
  With the shop on, `/materials` sends the visitor to that filter. The home hero has a "Free Books" chip as a shortcut.
- **K3 Home hero.** One navy hero: the "Library" title, one line, the search with "Browse All Books", and the "Useful for" chips.
  On the right, the admin's banner pictures, one at a time with dots and arrows (auto-advance as before). A picture with a link
  opens that book, set or page; a picture without a link is only a picture. With no banners, the right side shows the covers of
  the first three books on the home's first shelf, each opening its book. The four delivery cards become one slim line. Section
  titles use the site's button-style heading; subjects show "5 books".
- **K4 Admin banner.** "Link to": nothing, a book (search), a set (pick), or another address. The picture is now a 4:3 one
  (1200×900 suggested). The lines under the title are no longer shown, so their inputs go; the title stays as the picture's
  description.
- **K5 Book card.** One badge, by priority: discount ("−13%", red), Best Seller, New, SYMAM LAW. No "% off" chip and no "In stock"
  line; low stock and out of stock still show. Prices on cards drop ".00". A save heart sits on the cover. Laptop: full-width
  "Add to Cart" with a cart icon. Phone: the price with a square cart button beside it. Out of stock: dimmed cover and a
  "Notify Me" link to the book's page (where the alert is set).

## L. Library polish round (19 Dec 2026)

Shahriar's notes on the dev preview, with what common book stores do (Rokomari, Amazon, Daraz, Google Play Books, Boi Bazar):
shelves sit in their own panel with the title, "See all" and arrow buttons, and never show a scrollbar; filters are a left
column of fold-out groups with tick boxes (several values in one group widen the list), a price range, and stock and offer switches,
with the chosen ones as chips above the results; categories are a one-line strip or an "All categories" menu, not a block of tiles
above the books; product pages keep the picture, the facts and the buy box together near the top, with the tabs right under them.

- **L1 Scrollbars.** Every sideways row (shelves, the delivery line, the category strip) hides its scrollbar. Shelves get round
  previous and next buttons beside "See All" on a laptop; a phone swipes. A soft fade marks the edge when more is hidden.
- **L2 Shelf panels.** Each shelf is a panel: a rounded card surface with a thin border, the heading and its controls inside, and
  the cards on it. Every other shelf has a faint blue tint, so the page reads in bands. Cards inside lose their own shadow.
- **L3 Filters.** The browse column becomes a real filter: fold-out groups (Category, Useful For, Writer, Publisher, Price, Language,
  Availability and Offers) with tick boxes and counts, a search inside long groups, the count of ticked items on each group, and "Clear"
  per group. Several ticks in one group widen the list (any of them); different groups narrow it. The column stays in view while the
  list scrolls. On a phone it is a bottom sheet that ends with "Show N books". API: `category`, `tag`, `writer` and `publisher` may be
  repeated (one value still works as before); no database change. The home gets a "Filters" button beside "Browse All Books" that
  opens the same panel and shows the results on the browse page.
- **L4 Categories.** The block of subject tiles goes. Under the delivery line, one line: an "All Categories" button, then the categories as
  chips with counts, as many as fit (the rest swipe on a phone). "All Categories" opens a list of every category with a search. The first
  shelf now starts right under it.
- **L5 Cards.** Shorter and wider, matching the site's course cards: the picture area is a wide 4:3 frame with the cover standing in
  it over a blurred copy of itself, and the body is the title, writer and rating, then a footer line with the price and a cart button
  (a bell for sold-out books). Shelves use wider cards (15 rem; 11 rem on a phone); the browse grid stays 3 across on a laptop.
- **L6 Book page.** Two columns: the cover (and its pictures and "Look Inside") on the left, staying in view; on the right the title
  block, then one buy panel (price, stock, copies, Add to Cart and Buy Now in one row), the slim delivery line, the sets, and the tabs
  straight after. The description shows once (in About). The parts rise in gently on load (not under reduced motion).
- **L7 Wording.** "Subject" is "Category" everywhere on the public library (Bangla "ক্যাটাগরি", as the admin pages already say).
