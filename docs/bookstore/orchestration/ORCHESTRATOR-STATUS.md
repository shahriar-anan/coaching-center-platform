# Bookstore: orchestrator status

Integration branch `feat/ui-overhaul` in `F:\cc-wt\ui-overhaul`. Nothing is pushed. Go to execute given by Shahriar on 13 Dec 2026.

## Resume steps
1. Read this file, README.md, and the progress files in `progress/`.
2. `git -C F:\cc-wt\ui-overhaul log --oneline -20` and `git worktree list` show where things are.
3. Pick up at the first phase below that isn't done.

## Phases

| Phase | State | Notes |
|---|---|---|
| 0.1 Commits (blog comments, docs) | done | 32867c41, 2f22d732 |
| 0.2 API foundation | done | e0194b72; test-compile passes |
| 0.3 Web foundation | done | fb6e9fc2 |
| 0.4 Gate 0 | done | tsc ok; web suite 2478/2479, the one failure is CRLF checkout of pdf.worker (passes with a fresh copy); kit screenshots ok after two fixes |
| 1 API agents A, B, C, D | running | worktrees F:\cc-wt\shop-a..d; launched 13 Dec |
| Gate 1 (merges, compile, smoke) | not started | |
| 2 Web agents W1–W4 | not started | |
| Gate 2 (suite, lint, build, screenshots) | not started | |
| 3 Finish | not started | |

## Log
- 13 Dec: plan, contracts, briefs, prompts and runner written.
- 13 Dec: API foundation committed. Deviations from the briefs: shared helpers in `shop/ShopSupport`; `ShopNotices.lowStock(bookId, left)`; student price excludes FREE enrolments; `ShopRestockDefault` is the no-op bean.
- 13 Dec: web foundation also added the book notice labels in `notices.ts` (W2 refines them), the staff notification texts, the Wish List "Books" tab and the homepage row slot, so agents don't need those files.
