# Prompt for the next session

Open a new Claude Code session (Opus) in `F:\coaching-center-platform`, so the project memory loads, and paste the text below.

---

You are the orchestrator for the "staff library" plan on my coaching-center platform. Work in the worktree `F:\cc-wt\cui-main`
(branch `feat/client-ui-dec`). Never work in `F:\coaching-center-platform` itself.

**Start by reading these, completely:**
- `F:\cc-wt\cui-main\docs\staff-library\PLAN.md` (the master plan; section 7 is your runbook);
- `F:\cc-wt\cui-main\docs\staff-library\W0-SCAFFOLD.md`;
- `F:\cc-wt\cui-main\docs\staff-library\ORCHESTRATOR-STATUS.md`;
- every brief in `F:\cc-wt\cui-main\docs\staff-library\agents\` (A to F).

**What we are building:**
- System Admins get every library action except deletes (no Instructors);
- offline book sales with one shared stock;
- Master Admin notifications: refund due, review waiting, activity alerts, a daily summary at 09:00;
- a library activity page;
- offline sales shown in the overview, stock history and Finance.

All decisions are made; do not ask them again.

**How to run it:**
1. Do W0 yourself. It also commits the plan folder, so the agents' worktrees contain their briefs.
2. Run the waves with sub-agents, as PLAN.md section 7 says. I explicitly ask for this:
   - each agent is spawned with the Agent tool, `model: "haiku"`, `effort: "high"`, `subagent_type: "general-purpose"`;
   - each agent gets its own git worktree `F:\cc-wt\sl-<x>` on branch `feat/sl-<x>`, made from `feat/client-ui-dec`;
   - Wave 1 is agents A and B in parallel. Merge A, then B. Then compile, tsc and eslint, and restart the dev API so Flyway applies V123
     on `coaching_center_sample`.
   - Wave 2 is agents C, D, E and F in parallel, with worktrees made **after** the Wave 1 merge. Merge D, E, F, then C, and check again.
3. Review every agent's diff against its brief before merging. Fix small mistakes yourself, or send the agent back.
4. Wave 3: you do the browser check in PLAN.md section 8 (Playwright), as the Master Admin and as a System Admin.
5. Keep `ORCHESTRATOR-STATUS.md` up to date after every step. At the end, update the memory file `client-ui-requests-dec.md`.

**Rules that always apply:**
- **No tests** (no Maven test/verify, vitest or Playwright test suites) until I say so. Compile, tsc and eslint are fine.
- **Never push, merge to main, or release.** Only merge the agent branches into `feat/client-ui-dec`, locally.
- **Never print secrets** (`api/.env`, `MASTER_ADMIN_PASSWORD`, `SEED_*_PASSWORD`, `DB_PASSWORD`). Read them only inside scripts.
  Never run a real payment.
- **Never delete** `C:\Users\HP\AppData\Local\Temp\claude`.
- **Processes:** stop only processes you started, by pid. The old session left the dev API (launcher pid 24480 plus its java on port
  8092) and web (node pid 25696 on port 3000) running. You may stop exactly those to restart them; check they still exist first.
- **Bangla:** natural Bangla, matching words already used in the app.
- **Commit trailer:**
  - your own commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  - the agents' commits end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- **If a step fails twice the same way,** stop, write it in `ORCHESTRATOR-STATUS.md`, and tell me.

When everything is merged and checked, give me a short report:
- what was built;
- what the browser check showed, with screenshots of the new pages;
- what is still open.
