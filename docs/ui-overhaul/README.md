# UI overhaul: how it is run

Written 11 Dec 2026.
- What to build is in [PLAN.md](PLAN.md).
- The code rules are in [PATTERNS.md](PATTERNS.md).
- Each agent has its own brief in `briefs/`.

Nothing starts until Shahriar gives the go and answers D7. D1–D5 are needed before wave 3.

## 1. Roles

- **Orchestrator:** a session with the stronger model, working in `F:\cc-wt\ui-overhaul` on `feat/ui-overhaul`. It does:
  - the setup;
  - wave 1 (U1) itself (recommended: everything rests on it);
  - launching agents, reviewing and merging their branches;
  - the builds, browser checks and status updates.
- **Agents:** Haiku 5.5 at high effort (`model: haiku`, `effort: high`), Shahriar's choice of 11 Dec. Each works in its own worktree and branch, owns a fixed list of files, and only type-checks and lints.
- **Shahriar:** decisions D1–D7, Reviews 1–3, and the word for tests, merge and release.

## 2. Branches and worktrees

| Who | Worktree | Branch | Made from |
|---|---|---|---|
| Orchestrator | `F:\cc-wt\ui-overhaul` | `feat/ui-overhaul` | `demo/client-review` at `d519cedf`, plus a commit with `docs/ui-overhaul/` |
| Agent `<x>` | `F:\cc-wt\ui-<x>` | `ui/<x>` | `feat/ui-overhaul` **as it stands when the agent's wave starts** |

`<x>` is one of: `u2a`, `u2b`, `u2c`, `u3`, `u4a`, `u4b`, `u4c`, `u5`, `u6a`, `u6b`. U1 is done in the orchestrator's worktree, or as `ui/u1` if it is given to an agent.

The main checkout `F:\coaching-center-platform` stays on `demo/client-review`; no agent touches it.

### Setup per agent (PowerShell, orchestrator)

```
git -C F:\cc-wt\ui-overhaul worktree add F:\cc-wt\ui-<x> -b ui/<x> feat/ui-overhaul
cmd /c mklink /J F:\cc-wt\ui-<x>\web\node_modules F:\coaching-center-platform\web\node_modules
```

- The junction shares the installed packages. No agent changes `package.json`.
- Agents need no `.env` files, because they never start a server.

## 3. Waves

| Wave | Agents | Starts when | At the end (orchestrator) |
|---|---|---|---|
| 1 | U1 | Setup done, D7 answered | Merge; build check (section 5); confirm nothing visible changed |
| 2 | U2a, U2b, U2c (together) | U1 merged | Merge all three; build check; screenshots; **Review 1** |
| 3 | U3, U4a, U5 first; then U4b, U4c | Review 1 passed, D1–D5 answered | Merge; build check; full screenshot comparison; **Review 2** |
| 4 | U6a, U6b (together) | Wave 3 merged | Merge; build check; Stage 6 checks; **Review 3** |

- **At most three agents run at once.** The PC has about 4 GB of free RAM, and each `tsc` run takes a share.
- An agent of a later wave is always made from the merged `feat/ui-overhaul`, never from another agent's branch.

## 4. Agents

| Agent | Brief | Size | Wave | Model |
|---|---|---|---|---|
| U1 | [briefs/u1-foundations.md](briefs/u1-foundations.md) | small, critical | 1 | orchestrator |
| U2a | [briefs/u2a-buttons-cards.md](briefs/u2a-buttons-cards.md) | medium | 2 | haiku |
| U2b | [briefs/u2b-selection-inputs.md](briefs/u2b-selection-inputs.md) | medium | 2 | haiku |
| U2c | [briefs/u2c-overlays-feedback.md](briefs/u2c-overlays-feedback.md) | large | 2 | haiku |
| U3 | [briefs/u3-student-shell.md](briefs/u3-student-shell.md) | large | 3 | haiku |
| U4a | [briefs/u4a-catalog-cards.md](briefs/u4a-catalog-cards.md) | large | 3 | haiku |
| U4b | [briefs/u4b-student-pages.md](briefs/u4b-student-pages.md) | large | 3 | haiku |
| U4c | [briefs/u4c-sign-in.md](briefs/u4c-sign-in.md) | small | 3 | haiku |
| U5 | [briefs/u5-admin.md](briefs/u5-admin.md) | medium | 3 | haiku |
| U6a | [briefs/u6a-sweep-student.md](briefs/u6a-sweep-student.md) | medium | 4 | haiku |
| U6b | [briefs/u6b-sweep-staff.md](briefs/u6b-sweep-staff.md) | medium | 4 | haiku |

### Launch prompt

Background agent, `model` from the table. Fill in `<x>` and the brief name.

> You are agent `<X>` in the SYMAM LAW website UI overhaul.
> - Your worktree is `F:\cc-wt\ui-<x>`, on branch `ui/<x>`. Work only inside it. Never `cd` anywhere else, and never switch branch.
> - First read, in this order: `docs/ui-overhaul/PATTERNS.md`, `docs/ui-overhaul/briefs/<brief>.md`, `web/AGENTS.md`. Then read every file in your brief's "Read first" list.
> - Do the brief's steps in order.
> - Change only the files listed under "Files you own". After each step: run the checks in PATTERNS section 6, update your progress file, and commit.
> - Do not run tests, builds or dev servers.
> - When finished, reply with the final message described in PATTERNS section 9.

## 5. Merging (orchestrator)

For each finished agent, in `F:\cc-wt\ui-overhaul`:

1. **Read the agent's final message and progress file.**
2. **Check what it touched:**
   ```
   git diff --stat feat/ui-overhaul...ui/<x>
   git diff --name-only feat/ui-overhaul...ui/<x>
   ```
   - Every file must be in the brief's "Files you own" list (plus its progress file).
   - Any file under `student/sitting/`, `pdf/`, `video-player`, `countdown`, `rich-text-*`, `package*.json`, or `globals.css` (except from U1) is refused.
3. **Read the diff.** Look for:
   - a removed or changed old class (not allowed, except the `fx-transition` swap);
   - an effect class without `fx:`;
   - `dark:`, hex colours, classes built from pieces;
   - text in one language only;
   - Bangla that reads like a translation.
4. **Merge:** `git merge --no-ff ui/<x> -m "Merge ui/<x>: <one line>"`. If there is a conflict, settle it by hand: keep both sides' classes and remove duplicates.
5. **Check:** `npx tsc --noEmit -p .` and `npx eslint <changed files>` in `web\`.
6. **Fix or send back:**
   - Small fixes the orchestrator makes itself, in a separate commit naming the agent.
   - Larger ones go back to the agent with SendMessage.
7. **Log** the merge in ORCHESTRATOR-STATUS.md.

### Build check after each wave (dev servers off)

```
cd F:\cc-wt\ui-overhaul\web
$env:NEXT_PUBLIC_COURSES="1"; $env:NEXT_PUBLIC_OFFLINE_ADMISSION="1"; npx next build --webpack
```

- After wave 1 also confirm that the new rules are in the built CSS:
  ```
  Select-String -Path .next\static\css\*.css -Pattern "data-calm" -List
  ```
- Record the total size of `.next\static\css` after each wave. Wave 0 records the size before any change, built from `d519cedf`.

Taking in `demo/client-review` if it moves: `git merge demo/client-review` in the orchestrator's worktree, between waves only. Never rebase.

## 6. Dev environment for checks and screenshots (orchestrator)

From `F:\cc-wt\ui-overhaul`. Start with ports 3000 and 8092 free: stop the main checkout's dev servers first, and only those the orchestrator itself started.

1. **Environment files:** copy `F:\coaching-center-platform\web\.env.local` and `.env.development.local` into `F:\cc-wt\ui-overhaul\web\`. Both are git-ignored; never commit them.
2. **`node_modules`:** junction to the main checkout's, as for agents.
3. **Scratch database:** `CREATE DATABASE coaching_center_ui TEMPLATE coaching_center_sample` (no open connection to the sample needed). The sample itself is never used. Drop the scratch database at the end, with Shahriar's word.
4. **API on 8092** from the main checkout's `api\` (the API does not change), per memory `dev-server-start`:
   - `SERVER_PORT=8092`, `DB_URL=jdbc:postgresql://localhost:5432/coaching_center_ui`, `SEED_DEV=false`, `COURSES_ENABLED=true`;
   - started with `Start-Process … mvnw.cmd -q spring-boot:run -Dspring-boot.run.profiles=dev`.
   - Check: `GET /api/v1/auth/session` with header `X-Client-Type: web` answers 200.
5. **Web on 3000** (the dev API accepts browser calls from port 3000 only): in `web\`, `$env:NEXT_PUBLIC_COURSES="1"; $env:NEXT_PUBLIC_OFFLINE_ADMISSION="1"; npx next dev --webpack -p 3000`.
   - A dev 404 on a route that exists: stop, delete `web\.next\dev`, start again.
6. **Accounts:**
   - `student1@example.com`, `staff1@example.com` and `instructor1@example.com`, password `root1234`;
   - Master Admin from `api\.env`.
   - The admin panel is at `http://localhost:3000/staff` (one host in dev).
7. **Screenshots:** `F:\cc-wt\ui-overhaul-shots\<before|wave2|wave3|wave4>\`, outside the repo. Named `<page>-<light|dark>-<390|1366>.png`.

If no browser tool is connected to the session: the orchestrator prepares the environment, and Shahriar does the clicking for the reviews. The status file records who checked what.

## 7. Standing rules (Shahriar's, for orchestrator and agents)

- Plan means stop; nothing starts without his go.
- No tests (`vitest`, Maven, integration tests) until he says. Agents may update the class-checking tests only if their brief says so; none do now.
- No push, no merge into `demo/client-review`, no deploy, no SSH, no production access.
- Never delete anything under `C:\Users\HP\AppData\Local\Temp\claude`. Never delete files you did not create.
- Bangla text is natural Bangla, never a word-for-word translation.
- Never log or commit email addresses, phone numbers, real names, tokens or secrets.
