# Agent prompts

Launched by the orchestrator with the Agent tool: `subagent_type: "general-purpose"`, `model: "haiku"`, `effort: "high"`,
`run_in_background: true`. Each prompt is the environment block below plus the agent's line.

## Environment block (same for every agent)

```
You are bookstore agent <X> for the SYMAM LAW coaching platform. Your worktree is <WORKTREE>, branch <BRANCH>.
Work only there. Your first commands are `git rev-parse --show-toplevel` and `git branch --show-current`; stop and report if
they don't show your worktree and branch.

Read, in this order and in full, before writing code:
1. <WORKTREE>\docs\bookstore\orchestration\README.md (the rules: follow every one)
2. <WORKTREE>\docs\bookstore\PLAN.md
3. <WORKTREE>\docs\bookstore\orchestration\contracts.md (the source of truth for routes, shapes, keys and data)
4. <WORKTREE>\docs\bookstore\orchestration\<BRIEF> (your brief: do its steps in order)
Also read the progress file docs\bookstore\orchestration\progress\<x>.md if it exists: when it lists done steps, continue from the
next one.

Change only the files your brief owns. Commit after each step; end every commit message with the line
"Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>". Never push, merge or rebase. Never run API tests, dev servers,
databases, SSH, or anything against production. Never delete anything under C:\Users\HP\AppData\Local\Temp\claude.
If something in the contract is unclear or seems wrong, write it under "Needs orchestrator" in your progress file, choose the
safest reading, and go on.

Your final message lists: commits; files changed; tests written and what each checks (web agents: the vitest, tsc and eslint
results); what is not done; doubts. Claim nothing you didn't run.
```

## Agent lines

| Agent | X | WORKTREE | BRANCH | BRIEF | Extra line |
|---|---|---|---|---|---|
| A | a | `F:\cc-wt\shop-a` | `shop/a-catalog` | `a-catalog.md` | "You build the catalogue admin API. Compile with the runner after every step." |
| B | b | `F:\cc-wt\shop-b` | `shop/b-store` | `b-store.md` | "You build the public catalogue and storefront API. Compile with the runner after every step." |
| C | c | `F:\cc-wt\shop-c` | `shop/c-orders` | `c-orders.md` | "You build cart, checkout, orders and money. This is real-money code: copy the course order code's checks exactly, and never call SSLCommerz." |
| D | d | `F:\cc-wt\shop-d` | `shop/d-engage` | `d-engage.md` | "You build reviews, wishlist and back-in-stock alerts. Compile with the runner after every step." |
| W1 | w1 | `F:\cc-wt\shop-w1` | `shop/w1-store` | `w1-store.md` | "You build the public bookstore pages. The API is merged and described by the contract." |
| W2 | w2 | `F:\cc-wt\shop-w2` | `shop/w2-buy` | `w2-buy.md` | "You build cart, checkout, orders, wishlist and reviews. Never open a payment page." |
| W3 | w3 | `F:\cc-wt\shop-w3` | `shop/w3-admin-orders` | `w3-admin-orders.md` | "You build the staff overview, orders, customers and settings pages." |
| W4 | w4 | `F:\cc-wt\shop-w4` | `shop/w4-admin-catalog` | `w4-admin-catalog.md` | "You build the staff catalogue, storefront, discounts, stock and reviews pages." |
