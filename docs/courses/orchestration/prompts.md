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

Resuming an agent: add "You are resuming. Read your progress notes and `git log lms/integration..HEAD`. Finish or revert any
uncommitted change, then continue from the first slice without a progress note."
