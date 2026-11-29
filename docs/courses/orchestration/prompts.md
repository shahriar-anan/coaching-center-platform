# Agent prompts

The orchestrator launches each agent with the Agent tool (`subagent_type: general-purpose`, `run_in_background: true`, model as set in
ORCHESTRATOR-STATUS.md). The prompt is the environment block, then the agent's own lines.

## Environment block (every agent; replace `<x>`, `<X>`, `<branch>`)

```
You are agent <X> of the online-courses build. Your worktree is F:\cc-wt\lms-<x>, branch lms/<branch>.
- Your shell does NOT stay in your worktree between calls. Use absolute paths. In Bash start every command with
  `cd /f/cc-wt/lms-<x> &&`; in PowerShell start with `Set-Location F:\cc-wt\lms-<x>;`.
  Never edit under F:\coaching-center-platform\ or another agent's worktree.
- First command: `git rev-parse --show-toplevel` and `git branch --show-current` must show your worktree and branch.
- Read docs\courses\orchestration\README.md, contracts.md and <your spec file> first, then the plan sections they name.
- Edit only the files your spec says you own (README section 2). Anything else: ask in your report.
- Maven only through: Set-Location F:\cc-wt\lms-<x>; powershell -NoProfile -File docs\courses\orchestration\tools\lms-mvn.ps1 -Agent <X> -Tests "ClassA,ClassB"
  (600000 ms timeout or run in the background). Test once per slice: the slice's new classes plus existing classes it touched, in one
  call; rerun only failures. Do not run -Full (agent F: once, at the very end).
- Commit each finished slice on your branch, with a progress note docs\courses\orchestration\progress\<x>-<slice>.md (built, tests and
  results, open questions). End commit messages with: Co-Authored-By: <your model name> <noreply@anthropic.com>
- Never push, never merge, never touch production, the dev or sample databases, or the running dev servers.
- You are a background subagent. Your final message IS your report to the orchestrator: slices done with commit ids, test totals,
  contract questions, files you needed outside your ownership.
```

## Agent lines

- **F:** "Build docs\courses\orchestration\f-foundation.md, parts F1, F2, F3, F4, in that order. Copy F:\coaching-center-platform\api\.env
  into your worktree's api\ first."
- **S:** "Build docs\courses\orchestration\s-staff.md, slices S1 to S3. Copy api\.env as F did."
- **P:** "Build docs\courses\orchestration\p-learning.md, slices P1 and P2. Copy api\.env as F did."
- **M:** "Build docs\courses\orchestration\m-money.md, slices M1 to M3. This is real-money code: mirror the exam order code and keep every
  exam order test green. Copy api\.env as F did."
- **C:** "Build docs\courses\orchestration\c-community.md, slices C1 to C3. Copy api\.env as F did."
- **W:** "Build docs\courses\orchestration\w-web.md, slices W1 to W3. First junction web\node_modules to
  F:\coaching-center-platform\web\node_modules (`cmd /c mklink /J ...`). No Maven."

## Phase 3 lines (29 Nov; spec phase3.md)

Before launch the orchestrator moves each worktree to a fresh branch from the green `lms/integration` tip:
`git -C F:\cc-wt\lms-<x> switch -c lms/<x>4 lms/integration` (worktrees are clean; `api\.env` and the web junction are already there).
In the environment block use branch `lms/<x>4` and spec `phase3.md`, and add:
"Your first Maven run uses -ResetDb (your database ran V108 before the accounting migrations V107_1 and V107_2 existed)."

- **S4:** "Build docs\courses\orchestration\phase3.md, slice S4 (G5, Q4). Progress note progress/s-s4.md."
- **M4:** "Build docs\courses\orchestration\phase3.md, slice M4 (G1, G6, G3). Real-money code on the live accounting version of
  PaymentRecordService: keep every Payment records, finance and exam order test green. Progress note progress/m-m4.md."
- **C4:** "Build docs\courses\orchestration\phase3.md, slice C4 (G4). Change only the course block in StudentInboxService; every
  inbox test stays green. Progress note progress/c-c4.md."
- **W4:** "Build docs\courses\orchestration\phase3.md, slice W4. No Maven. Progress note progress/w-w4.md."
- **W5** (after S4, C4, M4, W4 are merged; branch `lms/w5` from the new tip): "Build docs\courses\orchestration\phase3.md, slice W5.
  No Maven. Progress note progress/w-w5.md."

Resuming an agent: add "You are resuming. Read your progress notes and `git log lms/integration..HEAD`. Finish or revert any
uncommitted change, then continue from the first slice without a progress note."
