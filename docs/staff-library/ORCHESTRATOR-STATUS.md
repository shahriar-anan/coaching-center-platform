# Orchestrator status: staff library plan

Update this file after every step. Newest note at the bottom of each section.

## State
- Branch `feat/client-ui-dec` in `F:\cc-wt\cui-main`, at `4c510de8` when planned (19 Dec 2026). Nothing pushed.
- The plan files in `docs/staff-library/` were written but **not committed**. W0 commits them together with the scaffold, so that every
  agent worktree (made from `feat/client-ui-dec`) contains its brief.
- Shahriar said go for the plan with all the defaults (19 Dec 2026). The build has not started.

## Steps

| Step | What | State | Commit | Notes |
|---|---|---|---|---|
| W0 | scaffold + commit plan docs | not started | | |
| W1-A | permissions | not started | | |
| W1-B | offline sales API + V123 | not started | | |
| W1 merge | A then B; compile, tsc, eslint; restart API so Flyway applies V123 | not started | | |
| W2-C | notifications | not started | | |
| W2-D | offline sales web | not started | | |
| W2-E | overview, stock, finance | not started | | |
| W2-F | activity page + book facts | not started | | |
| W2 merge | D, E, F, then C; compile, tsc, eslint | not started | | |
| W3 | browser check (PLAN.md section 8) | not started | | |
| Wrap-up | memory note, worktrees removed, report to Shahriar | not started | | |

## Environment notes
- **Dev API:** port 8092, DB `coaching_center_sample`. Env: `SHOP_ENABLED=true`, `COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`,
  `SEED_DEV=false`.
- **Dev web:** port 3000 with `NEXT_PUBLIC_SHOP=1`. See memory `dev-server-start.md`.
- **Left running by the planning session:** the API launcher pid 24480 (plus its java child on 8092) and web node pid 25696. Shahriar
  allows the next session to stop exactly these pids to restart them. Check they still exist first
  (`Get-NetTCPConnection -LocalPort 8092,3000`).
- **Master Admin browser session:** the old session logged in with a script that reads `api/.env` without printing it. Never print
  passwords.
- **Scratchpad leftovers** from the old session (in its own temp folder, not this one): Shahriar may delete them. Also remind him to
  delete `F:\scratchpad-tsc-f1.txt`.
- **Tests:** none until Shahriar says. Wave 4 tests of the earlier client round are still pending too.

## Open questions for Shahriar
- (none yet)
