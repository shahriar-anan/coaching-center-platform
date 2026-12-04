# Release plan: course subcategories (V113) + admin result lists and downloads

Written 5 Dec 2026, 06:00 Dhaka, after the tests in [TEST-PLAN.md](TEST-PLAN.md) and [BROWSER-CHECK-REPORT.md](BROWSER-CHECK-REPORT.md).
Shahriar's go for plan and deploy: 5 Dec 2026. Modelled on [the December release plan](../dec-work/RELEASE-PLAN.md).

## 1. What ships

| Change | API | Website |
|---|---|---|
| Course categories nest at any depth; `/courses` becomes a door with category cards and search; `/courses/c/[id]` with breadcrumbs, subcategory cards, All / Free / Enrolled, "include subcategories"; course page breadcrumbs show the path; staff course categories screen is a tree with a parent picker | yes (V113) | yes |
| Empty course categories show "Coming soon" to students (D3); today they are hidden | yes | yes |
| Staff leaderboard for Master Admin and System Admin: Live board (ranked), Retaken, Passed, Failed; each as CSV or PDF (Bengali font embedded); audited as `LIVE_EXAM_LEADERBOARD_EXPORTED` with view and format; instructors keep the merit list without a download | yes | yes |

- **Migration V113** (first since V112): `ALTER TABLE lms_categories ADD COLUMN parent_id UUID NULL REFERENCES lms_categories (id)` and one
  index. Additive; every existing category stays top level. The old jar runs on the new schema (it never reads the column).
- No env change. No new library (PDFBox was already in the jar); the jar grows by the Bengali font (~460 KB).
- **Order: API first, then website.** The new website calls `results-export` and sends `branch=true`; the old API has neither. The new API with
  the old website is safe (the old website ignores the new fields).

## 2. Live state (read only, 5 Dec 05:57 Dhaka)

Jar `abeca32b…` (= `F:\cc-releases\api-940d25fe.jar`), web build `QcyytCa9puney6u3Q0sxy`, Flyway 112 (0 failed), 4 services active, 82 GB free,
6.3 GB RAM available, 0 sittings in progress, 0 exam orders in 30 minutes, 1 API error in 24 h. **Next live exam: Exam-07, 5 Dec 12:01 Dhaka.**
Course categories: `Dev Course Category` (0 published, 1 unpublished), `20th BJS Foundation Batch` (2), `BAR COUNCIL BATCH-2027` (2).

**Decision before go:** `Dev Course Category` becomes visible to students as "Coming soon" once this ships (D3).

## 3. Gate 1: prepare (no production effect)

1. Commit the test report and this plan on `test/courses-exports`.
2. Main checkout: switch to `demo/client-review` (`c0126a0f`, = origin), `git merge --no-ff test/courses-exports`. Release SHA = the merge.
3. `api\mvnw.cmd -q clean package -DskipTests` → `F:\cc-releases\api-<sha>.jar`, SHA-256; the jar's migrations must end at **V113**.
4. Git Bash: `SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 bash web/scripts/release-build.sh F:/cc-releases/web-<sha>.tgz`.
5. `deploy-web.ps1 -Package … -DryRun`.

## 4. Gate 2: deploy (box `exam-kvm` = 72.62.69.214)

0. Re-check live state as in section 2 (jar, build, Flyway 112, 0 sittings, no recent orders). Differs → stop.
1. Baselines: users by role, exam grants, exam and course orders with sums, offline fee payments, accounting entries, mail by status, course
   categories and courses, audit counts for `LIVE_EXAM_LEADERBOARD_EXPORTED`. Live preflight `MODE=live`.
2. Backups (stamp): `pg_dump -Fc coaching` (checked with `pg_restore --list`), `api.jar` and `/etc/coaching-api.env` copies on the box; dump
   pulled to `F:\cc-releases\backup-pre-v113-<stamp>\` with SHA-256.
3. Upload the jar as `api.jar.new` (SHA-256, `deploy:deploy`, 640), stop, swap, start. Expect "Migrating schema … to version 113", Flyway 113
   success, no ERROR.
4. `deploy-web.ps1 -Package F:\cc-releases\web-<sha>.tgz` (swaps, health-checks, rolls itself back if unhealthy).

## 5. Checks after (agent, no sign-in)

Both hosts 200, new build id; `/courses`, `/courses/c/<id>`, `/exams`, `/admission`, `/mcq`, `/written`, `/login` 200; Flyway 113, 0 failed, every
category `parent_id` null; public category list and course list (also with `branch=true`) answer; `results-export`, `.csv`, `.pdf` answer
**401** without a sign-in, `leaderboard.csv` still 401; baselines identical; preflight 0 failed; 0 new API errors, 0 5xx.

**Shahriar, signed in:** the leaderboard tabs and a CSV and a PDF on a real exam (open the PDF: Bangla names); an instructor sees no buttons;
`/courses` and a category page on desktop and phone, English and Bangla; the staff course categories tree; a refused delete shows readable text.

## 6. Rollback

| Situation | Action |
|---|---|
| Website unhealthy at deploy | `deploy-web.ps1` rolls itself back |
| API fails to start or misbehaves | stop, copy `api.jar.before-v113-<stamp>` over `api.jar`, start (runs fine on V113) |
| Both | API as above; website `deploy-web.ps1 -Package F:\cc-releases\web-940d25fe.tgz` |
| Schema | not needed; if ever: restore the pre-release dump (loses data written after it) |

Left behind by a rollback: the `parent_id` column (unused by old code); subcategories made after the release show as flat categories in the
old website.

## 7. Known open items carried into the release

Not run: OpenAPI type check; Bangla pass of the new pages; failed-to-submit / empty-exam rows in the browser; reorder and publish path in the
browser; Shahriar's real-screen pass (moved to after the release, section 5). Refusals answer 409 with a message key; the staff screen must
show translated text (check in his pass). Lint: 7 errors, all in files this release does not touch.
