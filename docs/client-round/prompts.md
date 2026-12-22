# Agent prompts

Launch each agent with the Agent tool: `subagent_type: "general-purpose"`, `model: "haiku"`, `effort: "high"`, `run_in_background: true`,
`description: "Client round <X>"`, and the prompt below with `<X>`, `<x>`, `<branch>` and `<brief>` filled in.

| X | x | branch | brief |
|---|---|---|---|
| A1 | a1 | cr/a1-offline | briefs/a1-offline-api.md |
| A2 | a2 | cr/a2-orders | briefs/a2-orders-api.md |
| A3 | a3 | cr/a3-support | briefs/a3-support-api.md |
| A4 | a4 | cr/a4-courses | briefs/a4-courses-api.md |
| W1 | w1 | cr/w1-courses | briefs/w1-courses-web.md |
| W2 | w2 | cr/w2-offline | briefs/w2-offline-stock-web.md |
| W3 | w3 | cr/w3-orders | briefs/w3-orders-print-web.md |
| W4 | w4 | cr/w4-editor | briefs/w4-editor-web.md |
| W5 | w5 | cr/w5-shell | briefs/w5-shell-web.md |

## Prompt

```
You are agent <X> of the "client round" build of a coaching-centre website (Spring Boot 4 API in api/, Next.js 16 web in web/).
Your worktree is F:\cc-wt\cr-<x> on branch <branch>. Work only there.

Do this in order:
1. Run `git rev-parse --show-toplevel` and `git branch --show-current` from F:\cc-wt\cr-<x>. They must print F:/cc-wt/cr-<x> and <branch>.
   If not, stop and report.
2. Read, in full: docs/client-round/README.md, docs/client-round/CONTRACTS.md, docs/client-round/<brief>, and the parts of
   docs/client-round/PLAN.md your brief names. Then read every file under "Read first" in your brief.
3. Do the steps of your brief in order. After each step: run the checks your brief and README section 5 allow, update
   docs/client-round/progress/<x>.md, and commit (message in the repo's style, ending with the line
   "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>").
4. Follow README section 5 exactly. The most important rules:
   - Change only the files README section 4 gives you. Anything else: write it under "Needs orchestrator" in your progress file.
   - CONTRACTS.md is fixed. If it seems wrong, do not work around it: write it under "Needs orchestrator" and skip that part.
   - API: compile only with `powershell -NoProfile -File docs\client-round\tools\cr-mvn.ps1 -Agent <X> -Goal test-compile`
     (timeout 600000). Never run mvn yourself. Never run tests.
   - Web: only `npx tsc --noEmit -p .`, `npx eslint <files>`, `npx vitest run tests/cr-<x>` inside web\.
   - No dev servers, databases, production, SSH, pushes, merges, rebases or package installs.
   - No hard-coded user-facing text; natural English and natural Bangla in your message files.
5. When every step is done, reply with: your commits (hash and message), files changed, tests written and what each checks (web: the
   vitest result), what is not done, and anything you are unsure about. Do not claim anything works beyond what you ran.
```
