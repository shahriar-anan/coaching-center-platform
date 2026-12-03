# December work: how it is run

Written 4 Dec 2026. What to build is in [PLAN.md](PLAN.md). This file says who builds what, where, and how it is merged and tested. Each agent also has its own brief (sections 3 and 4). Nothing starts until Shahriar gives the go.

## 1. Decisions (Shahriar, 3–4 Dec)

- Six parts, all to be built: routine upload (1), stale mail (2), leaderboard download (3), black course video (4), optional phone (5), courses on the landing page (6). Recommendations in PLAN.md are agreed, including: Word files read with Apache POI and redrawn as a PDF (no LibreOffice); expired mail marked SKIPPED (no migration); leaderboard CSV without phone or registration number; phone asked only at payment; phone optional on the email register form; video strip shows name and student code when there is no phone; courses section after "Our packages".
- Agents run on **Haiku 5.5** (`model: haiku`), each in its own git worktree and branch.
- Agents **compile and type-check only**. They write and update tests but do not run them. After every branch is merged into `dec/integration`, the orchestrator runs the **full API suite** and the **full web suite** (section 6).
- No database migration in any part. Prod stays at Flyway 112.
- Nothing is merged into `demo/client-review`, pushed or deployed without Shahriar's go.

## 2. Branches and worktrees

| Who | Worktree | Branch | From |
|---|---|---|---|
| Orchestrator | `F:\cc-wt\dec-int` | `dec/integration` | `demo/client-review` at `7bebda28`, plus a commit with `docs/dec-work/` |
| A: course video (Part 4) | `F:\cc-wt\dec-a` | `dec/a-video` | `dec/integration` |
| B: stale mail (Part 2) | `F:\cc-wt\dec-b` | `dec/b-mail` | `dec/integration` |
| C: routine upload (Part 1) | `F:\cc-wt\dec-c` | `dec/c-routine` | `dec/integration` |
| D: leaderboard download (Part 3) | `F:\cc-wt\dec-d` | `dec/d-leaderboard` | `dec/integration` |
| E: optional phone (Part 5) | `F:\cc-wt\dec-e` | `dec/e-phone` | `dec/integration` |
| F: landing courses (Part 6) | `F:\cc-wt\dec-f` | `dec/f-landing` | `dec/integration` |

The main checkout `F:\coaching-center-platform` stays on `demo/client-review`; agents never touch it.

Setup the orchestrator does for each agent before launching it (PowerShell):

```
git -C F:\coaching-center-platform worktree add F:\cc-wt\dec-<x> -b dec/<branch> dec/integration
Copy-Item F:\coaching-center-platform\api\.env F:\cc-wt\dec-<x>\api\.env          # git-ignored; needed by the Maven runner
cmd /c mklink /J F:\cc-wt\dec-<x>\web\node_modules F:\coaching-center-platform\web\node_modules   # web agents only (A, C, D, E, F)
```

The junction only shares installed packages. Only agent C changes a build file (`api/pom.xml`, a Maven dependency); no agent changes `web/package.json`.

## 3. Rules for every agent (repeat of the owner's standing rules)

1. Work only inside your worktree. Never `cd` into `F:\coaching-center-platform` or another agent's worktree. Never switch branch.
2. Change only the files your brief lists as yours. If you believe another file must change, write it in your progress file under "Needs orchestrator" and carry on without it.
3. **Do not run tests** (no `vitest`, no Maven `test`, no ITs). Do write and update the tests your brief lists.
4. Compile and type-check before each commit:
   - API: from the worktree root, `powershell -NoProfile -File docs\dec-work\tools\dec-mvn.ps1 -Agent <X> -Goal test-compile`. It waits its turn (one Maven run on the PC at a time). Never call `mvn` or `mvnw` directly.
   - Web: in `web\`, `npx tsc --noEmit -p .` and `npx eslint <the files you changed>`.
5. Commit after each step of your brief, on your branch, with a plain message in the repo's style (what changed, in a sentence; see `git log --oneline -15`). End every commit message with the attribution line your harness gives you. Never push, never merge, never rebase, never amend a commit you did not just make.
6. No deploy, no SSH, no production access, no Brevo or SSLCommerz settings.
7. Never delete anything under `C:\Users\HP\AppData\Local\Temp\claude`. Do not delete files you did not create.
8. Logs: ids only. Never log or commit email addresses, phone numbers, names of real students, tokens or secrets.
9. User-facing text: natural English and natural Bangla in the matching `web/src/i18n/messages/en/*.ts` and `bn/*.ts` file, using the terms those files already use (for example মেধাতালিকা, কোর্স, পেমেন্ট). Never a word-for-word translation. Add keys only inside your namespace's object; do not reorder or reformat other keys.
10. Code style: follow the file you are in (tabs in Java, the comment style, small focused methods). Do not reformat code you do not change.
11. Web code: this Next.js version differs from older ones; read the relevant guide in `web/node_modules/next/dist/docs/` before using a Next.js API you have not seen in this repo. Copy patterns from neighbouring files.
12. Progress: keep `docs/dec-work/progress/<x>.md` (in your worktree) up to date after each step: what you changed, which commit, what you could not do, "Needs orchestrator" items. Commit it with the step.
13. When done: your final message lists the commits, every file changed, the tests you added or changed and what each checks, anything not done, and any doubt. Do not claim anything works; you have not run it.

## 4. Agents

| Agent | Brief | Size | API | Web |
|---|---|---|---|---|
| A | [a-video.md](a-video.md) | small | – | yes |
| B | [b-mail.md](b-mail.md) | medium | yes | – |
| C | [c-routine.md](c-routine.md) | large | yes | small |
| D | [d-leaderboard.md](d-leaderboard.md) | medium | yes | yes |
| E | [e-phone.md](e-phone.md) | large | yes | yes |
| F | [f-landing.md](f-landing.md) | small | – | yes |

All six start together. Maven compiles queue through the runner; web type-checks are light.

Launch prompt for each agent (orchestrator, `Agent` tool, `model: haiku`, run in background):
> You are agent <X> of the December work in the coaching platform repo. Your worktree is `F:\cc-wt\dec-<x>` on branch `dec/<branch>`; work only there. Read `docs\dec-work\README.md` sections 3 and 4, then your brief `docs\dec-work\<brief>.md`, then `docs\dec-work\PLAN.md` Part <n> for background. Do every step of the brief in order, committing after each. Do not run tests. Finish with the report described in README section 3 rule 13.

## 5. Merging (orchestrator, in `F:\cc-wt\dec-int`)

Order: **A, F, D, B, C, E** (small and isolated first; the payment change last).

For each branch:
1. Read the agent's report and `progress/<x>.md`.
2. `git diff --stat dec/integration..dec/<branch>`: no files outside the brief's list; no deleted or weakened test assertions (except those the brief says to change); no secrets or addresses.
3. Read the whole diff. Fix small mistakes on the agent's branch (send the agent a message with `SendMessage`, or fix it yourself with a clear commit).
4. `git merge --no-ff dec/<branch>`. Expected conflicts: none in code. If two branches touch the same en/bn message file, keep both sets of keys.
5. Compile: `dec-mvn.ps1 -Agent INT -Goal test-compile`; `npx tsc --noEmit -p .` in `web\` (junction `node_modules` into `dec-int` too).
6. Log the merge in `ORCHESTRATOR-STATUS.md`.

## 6. Testing after the full merge (orchestrator)

Shahriar's word (4 Dec): everything is tested with the full API suite after the full merge.

| Gate | What | Pass |
|---|---|---|
| T1 | **Full API suite** on a fresh database: `powershell -NoProfile -File docs\dec-work\tools\dec-mvn.ps1 -Agent INT -Full -ResetDb` (exclusive lock, about 1,400 tests; dev servers off; needs about 3 GB free RAM) | 0 failures, 0 errors, checked from `api\target\surefire-reports` |
| T2 | **Full web suite**: `npx vitest run`, `npx tsc --noEmit -p .`, `npm run lint`, `npm run build` | Only the failures already known on 28 Nov (the `pdf-viewer` worker test, and the course test that passes alone), and no new lint errors |
| T3 | Fixes: each failure is traced to its part, fixed on `dec/integration` with a commit naming the part, then T1 or T2 again for the classes concerned, and T1 in full once more at the end | All green |
| T4 | Browser check on the dev servers started from `dec-int` against a **scratch copy** of the sample database (never the sample itself): every check in [BROWSER-CHECK.md](BROWSER-CHECK.md) (environment, test data, checks per part, regression sweep), SSLCommerz sandbox for Part 5. Starts only when the round-2 API and web suites are both green | Every line a pass in `BROWSER-CHECK-REPORT.md` |
| T5 | Shahriar's browser check | His word |

Known test risks to look at first when T1 fails:
- Part 2: tests that move the `MutableClock` forward more than 30 minutes between queueing a mail and sending it (`ExamMailIT`, `InstallmentMailDeliveryIT`, `LiveEvaluationIT`, and course mail tests) now see the mail expire. Agent B is asked to adjust these; check them first.
- Part 5: tests that expect `PHONE_REQUIRED` (`PublicAccessIT`, `GoogleSignInIT`, exam sitting and order tests) and web tests for set-phone, home nudges and the purchase sheet.
- Part 3: `AuditLogIT` lists every API route; the new CSV route must be in it.
- Part 1: `OfflineRoutineIT` must still read the November PDF and the exam routine exactly as before.

## 7. After the tests

1. Shahriar's browser check (T5).
2. On his go: merge `dec/integration` into `demo/client-review` in the main checkout, compile again, push on go.
3. Release on a separate go, with the usual build rules: `OFFLINE_ADMISSION=1`, `COURSES=1`, `NEXT_PUBLIC_API_BASE` empty, `clean package`, verify chunks. Then the release record (PLAN.md 2.7) and the live checks (PLAN.md cross-check). Remind Shahriar to add the VPS IP in Brevo; until then every mail is dropped after 30 minutes.
