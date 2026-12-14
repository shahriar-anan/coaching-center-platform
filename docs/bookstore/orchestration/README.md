# Bookstore: how it is built

Written 13 Dec 2026. What is built is in [../PLAN.md](../PLAN.md); the exact routes, shapes and data are in [contracts.md](contracts.md).
Status and resume steps: [ORCHESTRATOR-STATUS.md](ORCHESTRATOR-STATUS.md). Agent prompts: [prompts.md](prompts.md).

## 1. Decisions that shape the build (Shahriar, 13 Dec)

- **Agents** run on **Haiku 5.5** at **high effort** (`model: "haiku"`, `effort: "high"`), in the background, each in its own git worktree and branch.
- **Tests:**
  - Agents write the tests their brief lists.
  - **Web agents run their own vitest folder** plus typecheck and lint on their files.
  - **No API test suites** (no Maven `test`, no ITs). API agents only compile (`test-compile`, so their ITs compile too).
  - After merging, the orchestrator runs the full web suite, typecheck, lint and a production build, and checks the API by hand with a smoke script against the dev API.
- **Nothing is pushed** and nothing goes to `demo/client-review` or production without Shahriar's go.

## 2. Phases and gates

| Phase | Who | Gate (run by the orchestrator) |
|---|---|---|
| **0 Foundation** | Orchestrator alone ([foundation.md](foundation.md)) | API `test-compile`; web `tsc`, `eslint`, the existing web suite; screenshots of the design kit (cards, covers, prices) in light, dark, phone and Bangla |
| **1 API** | Agents **A, B, C, D** in parallel | Each merge: API `test-compile`. After all four: the dev API on the sample database, `tools/shop-smoke.ps1` covering every route in contracts section 3 |
| **2 Web** | Agents **W1, W2, W3, W4** in parallel | Each merge: `tsc`. After all four: full web suite, `eslint`, `next build` with `NEXT_PUBLIC_SHOP=1 NEXT_PUBLIC_COURSES=1 NEXT_PUBLIC_OFFLINE_ADMISSION=1` and an empty API base; browser screenshots of every page (light, dark, 390 px, Bangla) |
| **3 Finish** | Orchestrator | Fixes from the screenshots, sample books in the sample database, docs, handoff; then Shahriar's check |

Merge order: phase 1 **A, B, D, C**; phase 2 **W1, W2, W4, W3**. Before each merge the orchestrator reads the whole diff, checks that
only owned files changed, and fixes small problems on the integration branch (with a note in the status log).

## 3. Branches and worktrees

| Who | Worktree | Branch | From |
|---|---|---|---|
| Orchestrator | `F:\cc-wt\ui-overhaul` | `feat/ui-overhaul` (the integration branch) | – |
| A catalogue admin API | `F:\cc-wt\shop-a` | `shop/a-catalog` | `feat/ui-overhaul` after gate 0 |
| B storefront and public API | `F:\cc-wt\shop-b` | `shop/b-store` | same |
| C orders and money API | `F:\cc-wt\shop-c` | `shop/c-orders` | same |
| D reviews, wishlist, alerts API | `F:\cc-wt\shop-d` | `shop/d-engage` | same |
| W1 public store web | `F:\cc-wt\shop-w1` | `shop/w1-store` | `feat/ui-overhaul` after gate 1 |
| W2 buying web | `F:\cc-wt\shop-w2` | `shop/w2-buy` | same |
| W3 staff orders web | `F:\cc-wt\shop-w3` | `shop/w3-admin-orders` | same |
| W4 staff catalogue web | `F:\cc-wt\shop-w4` | `shop/w4-admin-catalog` | same |

Setup per agent (PowerShell, by the orchestrator):

```
git -C F:\cc-wt\ui-overhaul worktree add F:\cc-wt\shop-<x> -b shop/<branch> feat/ui-overhaul
Copy-Item F:\cc-wt\ui-overhaul\api\.env F:\cc-wt\shop-<x>\api\.env                      # API agents
cmd /c mklink /J F:\cc-wt\shop-<x>\web\node_modules F:\cc-wt\ui-overhaul\web\node_modules   # web agents
```

The main checkout `F:\coaching-center-platform` (branch `demo/client-review`) is never touched.

## 4. Ownership

An agent creates or changes **only** the files in its brief. Anything else goes under "Needs orchestrator" in its progress file and
its final report.

| Agent | Owns |
|---|---|
| A | `api/.../shop/catalog/**`, `api/src/test/.../shop/catalog/**`, its block in `AuditLogIT` |
| B | `api/.../shop/store/**`, its tests, its `AuditLogIT` block |
| C | `api/.../shop/orders/**`, its tests, its `AuditLogIT` block; in `finance/FinanceService.java` only the `BOOK_SALES` / `BOOK_REFUNDS` sources; in `offline/PaymentRecord*` only the `BOOK` kind |
| D | `api/.../shop/engage/**`, its tests, its `AuditLogIT` block |
| W1 | `web/src/components/shop/store/**`, `web/src/lib/api/shop/store.ts`, `web/src/i18n/messages/{en,bn}/shopStore.ts`, `web/tests/shop-w1/**` |
| W2 | `web/src/components/shop/buy/**`, `web/src/lib/api/shop/buy.ts`, `web/src/i18n/messages/{en,bn}/shopBuy.ts`, the six book kinds in `web/src/i18n/messages/{en,bn}/notices.ts`, `web/tests/shop-w2/**` |
| W3 | `web/src/components/shop/admin/orders/**`, `web/src/lib/api/shop/admin-orders.ts`, `web/src/i18n/messages/{en,bn}/shopAdmin.ts`, `web/src/components/staff/home/admin-home.tsx` (one tile only), `web/tests/shop-w3/**` |
| W4 | `web/src/components/shop/admin/catalog/**`, `web/src/lib/api/shop/admin-catalog.ts`, `web/src/i18n/messages/{en,bn}/shopCatalogAdmin.ts`, `web/tests/shop-w4/**` |

Everything else is the orchestrator's, including:
- the `shop` root package, V118 and `SecurityConfig`;
- `web/src/lib/api/shop/{types,keys,client}.ts`, `web/src/lib/shop/cart.ts` and the kit in `web/src/components/shop/kit/**`;
- the page files under `web/src/app/**/books/**` and `web/src/app/(staff)/staff/bookstore/**`;
- the navs, the message index, `shopCommon.ts` and `shopErrors.ts`.

**Stub files:** phase 0 creates every component a page file renders, with its final props and a placeholder body. The agent that owns the
folder replaces the body and keeps the props (it may add optional props).

## 5. Rules for every agent

1. Work only inside your worktree. Use absolute paths; in Bash start each command with `cd /f/cc-wt/shop-<x> &&`, in PowerShell
   with `Set-Location F:\cc-wt\shop-<x>;`. Never `cd` into `F:\coaching-center-platform`, `F:\cc-wt\ui-overhaul` or another agent's
   worktree. Never switch branch.
2. First commands: `git rev-parse --show-toplevel` and `git branch --show-current` must show your worktree and branch.
3. Read `docs/bookstore/PLAN.md`, `docs/bookstore/orchestration/contracts.md`, this README and your brief before writing code.
4. Change only the files you own (section 4).
5. **API agents:** compile with `powershell -NoProfile -File docs\bookstore\orchestration\tools\shop-mvn.ps1 -Agent <X> -Goal test-compile`
   (timeout 600000 ms). Never call `mvn`/`mvnw` yourself. **Do not run tests.**
6. **Web agents:** in `web\`: `npx tsc --noEmit -p .`, `npx eslint <your changed files>`, `npx vitest run tests/shop-<x>`. Do not run the
   whole suite, `next build` or a dev server.
7. Commit after each step of your brief, with a plain message in the repo's style (`git log --oneline -15`), ending with the attribution line your prompt gives. Never push, merge, rebase, or amend a commit you didn't just make.
8. No dev servers, no databases other than through the runner, no production, no SSH, no SSLCommerz or Brevo settings.
9. Never delete anything under `C:\Users\HP\AppData\Local\Temp\claude`, and never delete files you didn't create.
10. Logs and fixtures: ids only. No real names, phone numbers or emails; sample data uses `example.com`.
11. **Text:** natural English and natural Bangla, in your own message files, using the words the site already uses (look at `courses.ts`, `blog.ts`, `materials.ts`: পেমেন্ট, অর্ডার, ডেলিভারি, স্টক, বই, লেখক, প্রকাশনী). Never a word-for-word translation. Never hard-code user-facing text in components.
12. **Shared API helpers:** `shop/ShopSupport` (signed-in user, `notFound`, `validation`, `text`), `ShopAccess.require`, `ShopErrors.refuse`,
    `ShopFiles` (covers, pictures, PDFs and their answers). Use them; don't copy them.
    **Style:**
    - Copy the patterns of neighbouring code (tabs in Java, the comment style, small methods, `JdbcTemplate` services like `site/content/*`).
    - In web code, use only the UI kit (`web/src/components/ui/*`), the shop kit (`web/src/components/shop/kit/*`) and theme tokens (`bg-card`, `text-muted`, `bg-band`, `text-text-accent`, `rounded-card`…). No new colours, no inline hex.
    - Every tap target is at least 44 px. Every image has alt text. Every page works at 390 px and in dark mode.
13. **Next.js** here is newer than you know. Before using a Next.js API you have not seen in this repo, read the matching guide in `web/node_modules/next/dist/docs/`. Copy patterns from neighbouring pages.
14. **Progress:** keep `docs/bookstore/orchestration/progress/<x>.md` current after each step: what changed, the commit, what isn't done, and "Needs orchestrator". Commit it with the step.
15. **Final message:** commits; files changed; the tests written and what each checks (web: run results); what isn't done; doubts. Don't claim anything works beyond what you ran.

## 6. Smoke check (gate 1)

`tools/shop-smoke.ps1` (written by the orchestrator at gate 1) starts from a running dev API on the sample database. It signs in as
the sample Master Admin, System Admin and student, then walks every route in contracts section 3. It prints status codes and
refusal keys only.

The paid path stops at the SSLCommerz redirect URL (sandbox or live keys are never used to pay). The callback is checked with a
signed test call only if the gateway has a test mode in dev; otherwise it is marked "not checked".
