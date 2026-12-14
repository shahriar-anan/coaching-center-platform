# UI overhaul: orchestrator status and resume guide

A new orchestrator session reads this first, then README.md (how), PLAN.md (what) and PATTERNS.md (code rules). Last updated 11 Dec 2026.

## Where things stand

| Phase | State |
|---|---|
| Plan, revision 2, with agent briefs | Written and committed 11 Dec. **Go given 11 Dec**: all recommendations, agents on Haiku 5.5 at high effort. |
| Decisions | All answered 11 Dec (recommendations). D6: left out. |
| Wave 0: setup, "before" screenshots | 11 Dec: `node_modules` junction and env files; baseline build of `d519cedf` passed, CSS 109,295 bytes. Screenshots not taken (no browser tool in the session). |
| Wave 1: U1 foundations | Done 11 Dec by the orchestrator (21bd301b..33b7823c). Build passed; CSS 114,924 bytes; `fx:` rules after the card shadow; `data-calm` in the CSS. |
| Wave 2: U2a, U2b, U2c, then Review 1 | Merged 11 Dec, with two follow-ups (disabled star, dialog close animation). Build passed; CSS 126,738 bytes. Review 1 became this build check (Shahriar: no stops). |
| Wave 3: U3, U4a, U5, then U4b, U4c, then Review 2 | All merged 11 Dec, with follow-ups: admin sidebar keeps its own hover and bar; packages phone gap; results score unwrapped; leaderboard podium stripes via a new Table `rowClassName`. Build passed; CSS 132,607 bytes. |
| Wave 4: U6a, U6b, checks, then Review 3 | Merged 11 Dec. Final checks 12 Dec: `tsc` clean; eslint only the 3 older problems; full web suite 362 files / 2,446 tests pass; production build passes, CSS 131,471 bytes (baseline 109,295). **Waiting for Shahriar's UI check (Review 3).** |
| Tests | Run 12 Dec at Shahriar's word (all waves, then the suite). The 19 class-checking files passed unchanged; the paper tests passed unchanged. Updated: landing/site-menu, landing/coming-soon, lms/course-subcategories, student-footer/footer. New: tests/ui-overhaul/overhaul.test.tsx. |
| Merge into `demo/client-review`, release | Needs a separate go |

## Decisions (fill in as answered)

| # | Question | Answer | Date |
|---|---|---|---|
| D7 | Keep the paper on preview and result review unchanged? | **(a) yes** | 11 Dec |
| D1 | Wider list pages with a category list beside the grid? | **(a) yes** | 11 Dec |
| D2 | Coming-soon menu items: hide or mark "Soon"? | **(a) hide** | 11 Dec |
| D3 | Card action: one link with a "details" bar, or two buttons? | **(a) bar** | 11 Dec |
| D4 | Footer: theme navy, same content? | **(a) yes** | 11 Dec |
| D5 | Header panels: homepage only, every page for visitors, or none? | **(b) every page for visitors** | 11 Dec |

When launching U3, U4a, U4b or U4c, copy the answers that agent needs to the top of its `progress/<id>.md` and commit it on its branch before launch.

## On the go: steps in order

1. In `F:\cc-wt\ui-overhaul`, commit `docs/ui-overhaul/` on `feat/ui-overhaul`: "UI overhaul: plan, patterns and agent briefs".
2. Wave 0, per README section 6:
   - the junction and env files for the orchestrator's worktree;
   - the scratch database `coaching_center_ui`;
   - the API and web dev servers;
   - "before" screenshots;
   - a `d519cedf` build for the CSS size.
3. Wave 1: do U1 (`briefs/u1-foundations.md`) in this worktree, then the build check and the CSS-order check in that brief's "Done when".
4. Wave 2: create the worktrees `ui-u2a`, `ui-u2b`, `ui-u2c` (README section 2) and launch the three agents (README section 4). Merge each as it finishes (README section 5), then build, take screenshots, and ask Shahriar for **Review 1**.
5. Wave 3, after Review 1 and D1–D5:
   - launch U3, U4a, U5, and when two have finished, U4b and U4c;
   - merge, build, compare screenshots, then **Review 2**.
6. Wave 4: U6a and U6b, merge, then the Stage 6 checks (PLAN), then **Review 3**.
7. Clean up only on Shahriar's word:
   - remove the agent worktrees (`git worktree remove F:\cc-wt\ui-<x>`);
   - drop `coaching_center_ui`;
   - never touch `AppData\Local\Temp\claude`.

## Worktrees

| Worktree | Branch | Agent | State |
|---|---|---|---|
| `F:\cc-wt\ui-overhaul` | `feat/ui-overhaul` | orchestrator (+U1) | exists, from `d519cedf` |
| `F:\cc-wt\ui-u2a` | `ui/u2a` | U2a | – |
| `F:\cc-wt\ui-u2b` | `ui/u2b` | U2b | – |
| `F:\cc-wt\ui-u2c` | `ui/u2c` | U2c | – |
| `F:\cc-wt\ui-u3` | `ui/u3` | U3 | – |
| `F:\cc-wt\ui-u4a` | `ui/u4a` | U4a | – |
| `F:\cc-wt\ui-u4b` | `ui/u4b` | U4b | – |
| `F:\cc-wt\ui-u4c` | `ui/u4c` | U4c | – |
| `F:\cc-wt\ui-u5` | `ui/u5` | U5 | – |
| `F:\cc-wt\ui-u6a` | `ui/u6a` | U6a | – |
| `F:\cc-wt\ui-u6b` | `ui/u6b` | U6b | – |

## Things to remember

**Shahriar's rules**
- Plan means stop.
- No tests until he says.
- No push, merge into `demo/client-review`, deploy or SSH without his go.
- Never delete under `AppData\Local\Temp\claude`.
- Dev servers run on a scratch copy of the sample database only.

**Machine**
- About 4 GB of RAM is free: at most three agents at once, and builds only with the dev servers off.
- Dev web must be on port 3000 (CORS) with `--webpack` (the `node_modules` junction).

**Code**
- The paper is calm by `data-calm`. Any merged diff that touches `student/sitting/*` is refused.
- `cn()` has no tailwind-merge. If the CSS-order check after wave 1 fails, update PATTERNS section 4 before wave 2.

**Release** (later): `OFFLINE_ADMISSION=1`, `COURSES=1`, an empty API base, and a chunk check.

## Log

- 11 Dec: plan revision 1 written (single agent). Revision 2 the same day: 15 corrections from a code check, and the work split into waves and agent briefs U1–U6b for lower-powered agents. Waiting for the go.
- 11 Dec: go given by Shahriar: commit, all recommendations (D1a, D2a, D3a, D4a, D5b, D7a), start the agents on Haiku 5.5 with high effort.
- 11 Dec: wave 1 done by the orchestrator. The paper on preview and result review is marked with `data-calm` directly on its `<section>` (no extra wrapper). Wave 2 agents launched.
- 11 Dec: Shahriar: do not stop between steps or waves. Reviews 1 and 2 become orchestrator build checks; implement everything, then run the web suite and the needed tests, and report so he can check the UI (Review 3 is his check at the end).
- 11 Dec: wave 2 and U4c merged. U3, U4a and U5 launched.
- 11 Dec: wave 3 merged and built. Known, not ours: eslint error in my-exams-page.tsx:42 (setState in effect) exists at d519cedf.
- 12 Dec: all waves merged, suite green, build green. Not browser-checked by anyone. Agent worktrees `F:\cc-wt\ui-u2a..u6b` still exist (remove only on Shahriar's word).

## To look at it (Shahriar)
1. Stop other dev servers on 3000 and 8092 first (the dev API accepts browser calls from port 3000 only).
2. API on 8092 per memory dev-server-start (sample DB, SEED_DEV=false, COURSES_ENABLED=true).
3. In `F:\cc-wt\ui-overhaul\web`: `$env:NEXT_PUBLIC_COURSES="1"; $env:NEXT_PUBLIC_OFFLINE_ADMISSION="1"; npx next dev --webpack -p 3000`. The worktree already has the env files and the node_modules link. If a route 404s: stop, delete `web\.next\dev`, start again.
4. The pdf worker test needs `node scripts/copy-pdfjs-assets.mjs` first (npm run dev does it).
