# Client round: how it is built

Written 22 Dec 2026. What is built: [PLAN.md](PLAN.md). Exact data, routes and words: [CONTRACTS.md](CONTRACTS.md).
Status and resume steps: [ORCHESTRATOR-STATUS.md](ORCHESTRATOR-STATUS.md). Agent prompts: [prompts.md](prompts.md).
Modelled on `docs/bookstore/orchestration/README.md` (13 Dec), which worked.

## 1. Decisions that shape the build

- **Agents:** Haiku 5.5 at **high effort** (`model: "haiku"`, `effort: "high"`), in the background, each in its own worktree and branch.
  The **orchestrator** is the Opus session that reads ORCHESTRATOR-STATUS.md. It writes the foundation, merges, fixes small problems,
  runs every gate and the browser check, and never lets an agent touch shared files.
- **Tests during the build:** agents write the tests their brief lists. **API agents only compile** (`test-compile` through the runner).
  **Web agents run only their own vitest folder**, plus `tsc` and `eslint` on their files. The full suites run once, in phase 5, after the
  browser check (Shahriar's order: build → browser check → full tests → release).
- **Nothing is pushed**, nothing goes to `demo/client-review` or production, without Shahriar's go.
- **The student app's worktrees (`F:\cc-wt\app-*`) and `F:\coaching-center-platform` are never touched.** Maven runs share the
  machine-wide queue in the runner, so they never run at the same time as the app agents' builds.

## 2. Phases and gates

| Phase | Who | What | Gate (run by the orchestrator) |
|---|---|---|---|
| **0 Foundation** | Orchestrator ([foundation.md](foundation.md)) | V124, `ShopReturns`, `ShopDeletes`, error keys, web types, new message namespaces, stub components and pages, runner, QA database | API `test-compile`; web `tsc`; V124 applied to the QA database; commit "Client round foundation" |
| **1 Wave 1** | **A1, A2, A3, A4** (API) and **W4, W5** (web) in parallel | see briefs | Each merge: API `test-compile` / web `tsc`. After all six: dev API on the QA database, `tools/cr-smoke.ps1` on every route in CONTRACTS section 3 |
| **2 Wave 2** | **W1, W2, W3** (web) in parallel | see briefs | Each merge: `tsc`. After all three: `eslint` on changed files, each agent's vitest folder again, `next build` with the release flags |
| **3 Finish** | Orchestrator | F5 wording sweep, small fixes, sample data in the QA database (a material, a course with planned counts, a sale with courier) | `tsc`, the vitest folders of the touched areas |
| **4 Browser check** | Orchestrator with Playwright ([BROWSER-CHECK.md](BROWSER-CHECK.md)) | every acceptance check of PLAN section 2 | all boxes ticked or a written reason; fixes go back through `tsc` |
| **5 Full tests** | Orchestrator ([TESTS-AND-RELEASE.md](TESTS-AND-RELEASE.md)) | full API suite, full web suite, typecheck, lint, OpenAPI check | all green; test fixes committed |
| **6 Release** | Orchestrator, **only after Shahriar's go** | rehearsal on a production copy, then the live release | TESTS-AND-RELEASE.md sections 3–6 |

**Merge order.** Wave 1: **A3, A1, A2, A4, W5, W4**. The API agents share no files (each owns its own package; only A1 touches
`FinanceService`), so the order only fixes a routine: small and low-risk first. W5 and W4 last, after the API gate. Wave 2: **W2, W3, W1**
(W3 imports W2's shared dialogs). Before each merge the orchestrator reads the **whole diff**, checks that only owned files changed (section 4), runs the
gate, and fixes small problems on `feat/client-round` with a note in the status log. A merge conflict is resolved by the orchestrator,
never by an agent.

**Why wave 2 waits:** W1 needs A4's rules to test against the dev API; W2 needs A1 and A3; W3 needs A2, A3 and W2's shared dialogs.
Web agents in wave 2 can test with the real dev API on the QA database during the orchestrator's checks.

## 3. Branches and worktrees

| Who | Worktree | Branch | From |
|---|---|---|---|
| Orchestrator | `F:\cc-wt\cr-main` | `feat/client-round` (integration) | `45df9430` |
| A1 offline sales API | `F:\cc-wt\cr-a1` | `cr/a1-offline` | `feat/client-round` after gate 0 |
| A2 online orders API | `F:\cc-wt\cr-a2` | `cr/a2-orders` | same |
| A3 slips, settings, attention, stock, writers API | `F:\cc-wt\cr-a3` | `cr/a3-support` | same |
| A4 courses API | `F:\cc-wt\cr-a4` | `cr/a4-courses` | same |
| W4 book form, number input, MCQ explanation | `F:\cc-wt\cr-w4` | `cr/w4-editor` | same |
| W5 shell: menus, footer, sidebar numbers | `F:\cc-wt\cr-w5` | `cr/w5-shell` | same |
| W1 course web | `F:\cc-wt\cr-w1` | `cr/w1-courses` | `feat/client-round` after gate 1 |
| W2 offline sales and stock web, shared money dialogs | `F:\cc-wt\cr-w2` | `cr/w2-offline` | same |
| W3 online orders, slips print, settings web | `F:\cc-wt\cr-w3` | `cr/w3-orders` | same |

Setup per agent (PowerShell, by the orchestrator, after the gate of the previous phase):

```
git -C F:\cc-wt\cr-main worktree add F:\cc-wt\cr-<x> -b cr/<branch> feat/client-round
Copy-Item F:\cc-wt\cr-main\api\.env F:\cc-wt\cr-<x>\api\.env                         # API agents (cr-main gets it from the main checkout in phase 0)
cmd /c mklink /J F:\cc-wt\cr-<x>\web\node_modules F:\cc-wt\cr-main\web\node_modules  # web agents (cr-main runs npm ci in phase 0)
```

## 4. Ownership

An agent creates or changes **only** the files listed for it. Anything else goes under "Needs orchestrator" in its progress file and its
final report. Tests: each agent owns `web/tests/cr-<x>/**` (web) or the test classes named in its brief (API).

| Agent | Owns |
|---|---|
| **A1** | `api/.../shop/offline/**`; `api/.../shop/orders/ShopOfflineReceiptPdf.java`; in `api/.../finance/FinanceService.java` only the new `OFFLINE_BOOK_REFUNDS` source; its tests |
| **A2** | `api/.../shop/orders/**` **except** `ShopOfflineReceiptPdf.java`, `ShopOrderPdfs.java`, `ShopPdfPen.java`; its tests |
| **A3** | new `api/.../shop/slips/**`, new `api/.../shop/attention/**`; `api/.../shop/ShopSettings.java`, `ShopSettingsController.java`; `api/.../shop/store/PublicStoreController.java` and the info record it returns (only the two policy fields); `api/.../shop/catalog/ShopStockService.java`, `ShopWriterService.java` (and `ShopBookImportService.java` only for the writer-name rule); `api/.../shop/activity/ShopActivityService.java` (only the label fallback); its tests |
| **A4** | `api/.../lms/**`; the 13 test files that build `LmsCourseDraft` (only those calls); its tests |
| **W1** | `web/src/components/lms/**`; `web/src/lib/api/lms/money.ts`, `web/src/lib/api/lms/staff.ts`; `web/src/i18n/messages/{en,bn}/courses.ts`; `web/src/components/student/catalog/price-view.ts` only if needed for "if paid in full" (prefer a new prop in `components/lms`); `web/tests/cr-w1/**` |
| **W2** | `web/src/components/shop/admin/offline/**`; `web/src/components/shop/admin/catalog/stock-page.tsx`, `stock-adjust-dialog.tsx`; new `web/src/components/shop/admin/money/**` (shared Return/Refund and Delete dialogs); `web/src/lib/api/shop/admin-offline.ts`; in `admin-catalog.ts` only the stock hooks; `web/src/i18n/messages/{en,bn}/{shopOffline,shopReturns,shopStock}.ts`; `web/tests/cr-w2/**` |
| **W3** | `web/src/components/shop/admin/orders/**`; new `web/src/components/shop/admin/print/**`; `web/src/lib/api/shop/admin-orders.ts`, new `web/src/lib/api/shop/slips.ts`; `web/src/components/shop/buy/order-page.tsx` (refund policy only); `web/src/i18n/messages/{en,bn}/{shopAdmin,shopSlips}.ts`, and in `shopBuy.ts` only the policy heading; `web/tests/cr-w3/**` |
| **W4** | `web/src/components/shop/admin/catalog/book-editor.tsx`, `book-editor-parts.tsx`, `book-form.ts`, `writers-page.tsx`, new `book-preview-dialog.tsx`, new `book-action-bar.tsx`; `web/src/components/shop/store/book-page.tsx` (extract a presentational part only); `web/src/components/ui/number-input.tsx`; `web/src/components/student/sitting/mcq-question.tsx`; in `web/src/components/student/result/result-page.tsx` only the labels it passes to `McqQuestion`; `web/src/i18n/messages/{en,bn}/shopCatalogAdmin.ts` (editor and writers blocks only), `{en,bn}/result.ts` (explanation labels only); `web/tests/cr-w4/**` |
| **W5** | `web/src/components/shell/**`; `web/src/app/(site)/materials/page.tsx`; `web/src/components/shop/store/browse-page.tsx` (the Materials label only); `web/src/app/globals.css` (footer tokens only); new `web/src/lib/api/shop/attention.ts`; `web/src/lib/api/exam/staff-attention.ts`; `web/src/i18n/messages/{en,bn}/{staffAttention,landing}.ts`, and in `common.ts` only `nav.materials` and `staffNav.*`; in `shopStore.ts` only the free/materials browse labels; `web/tests/cr-w5/**` |

**The orchestrator owns everything else**, including: V124; `ShopReturns`, `ShopDeletes`, `ShopErrors`; `SecurityConfig`; `web/src/lib/api/shop/types.ts`,
`keys.ts`, `client.ts`; `web/src/lib/api/lms/types.ts`; `web/src/i18n/messages/index.ts`, `shopErrors.ts`, `finance.ts`; the web finance
source lists (`lib/api/exam/finance.ts`, `finance-entries-page.tsx`, `finance-theme.tsx`); every `page.tsx`/`layout.tsx` not named above;
the F5 wording sweep across all message files; the docs.

**Stub components:** phase 0 creates each new component a page or another agent imports (`components/shop/admin/money/return-refund-dialog.tsx`,
`delete-record-dialog.tsx`, `components/shop/admin/print/slips-print-page.tsx`) with its **final props** and a placeholder body. The owner
replaces the body and keeps the props (it may add optional ones).

## 5. Rules for every agent (also in every prompt)

1. Work only inside your worktree. Absolute paths. In Bash start each command with `cd /f/cc-wt/cr-<x> &&`; in PowerShell with
   `Set-Location F:\cc-wt\cr-<x>;`. Never `cd` into `F:\coaching-center-platform`, `F:\cc-wt\cr-main`, `F:\cc-wt\app-*` or another
   agent's worktree. Never switch branch.
2. First commands: `git rev-parse --show-toplevel` and `git branch --show-current` must show your worktree and branch. If not, stop and report.
3. Before writing code read: `docs/client-round/PLAN.md` (your features), `CONTRACTS.md` (whole), this README, your brief, and every file
   your brief names under "Read first".
4. Change only the files you own (section 4). Need another file changed? Write it under "Needs orchestrator" and carry on with the rest.
5. **API agents:** compile only with
   `powershell -NoProfile -File docs\client-round\tools\cr-mvn.ps1 -Agent <A1|A2|A3|A4> -Goal test-compile` (timeout 600000 ms).
   Never call `mvn`/`mvnw` yourself. **Do not run tests.**
6. **Web agents:** in `web\`: `npx tsc --noEmit -p .`, `npx eslint <your changed files>`, `npx vitest run tests/cr-<x>`. Do not run the
   whole suite, `next build`, or a dev server.
7. Commit after each step of your brief, with a plain message in the repo's style (`git log --oneline -15`), ending with the attribution
   line from your prompt. Never push, merge, rebase, or amend a commit you didn't just make.
8. No dev servers, no databases except through the runner, no production, no SSH, no SSLCommerz or Brevo settings, no `npm install`.
9. Never delete anything under `C:\Users\HP\AppData\Local\Temp\claude`, and never delete files you didn't create.
10. Logs and fixtures: ids only. No real names, phone numbers or emails; sample data uses `example.com` and `01700000000`-style phones.
11. **Text:** never hard-code user-facing text in components; use your message files. English in Title Case for titles and buttons, as the
    site does. Bangla natural, never word-for-word, using the words the site already uses (grep the `bn` files first: পেমেন্ট, অর্ডার,
    ডেলিভারি, স্টক, বই, লেখক, রিফান্ড, ফেরত, বাতিল, কুরিয়ার). CONTRACTS section 6 labels exactly.
12. **Style:** copy neighbouring code (tabs in Java, the comment style, small methods, `JdbcTemplate`). In web code use only the UI kit
    (`web/src/components/ui/*`), the shop kit (`web/src/components/shop/kit/*`) and theme tokens (`bg-card`, `text-muted`, `bg-band`,
    `rounded-card`…). No new colours, no inline hex (W5's two footer tokens are the only exception). Every tap target ≥ 44 px, every image
    has alt text, every page works at 390 px and in dark mode.
13. **Next.js 16** here is newer than you know. Before using a Next.js API you have not seen in this repo, read the matching guide in
    `web/node_modules/next/dist/docs/`. Copy patterns from neighbouring pages.
14. **Java records:** when CONTRACTS says a field is added "at the end", add it as the last component and update **every** constructor call
    in your owned files (search with Grep for `new <Record>(`). If a call is in a file you do not own, list it under "Needs orchestrator".
15. **Progress:** keep `docs/client-round/progress/<x>.md` current after each step (what changed, commit, what isn't done, "Needs
    orchestrator"). Commit it with the step.
16. **Final message:** commits; files changed; tests written and what each checks (web: the run results); what isn't done; doubts.
    Never claim anything works beyond what you ran.

## 6. Smoke check (gate 1)

`tools/cr-smoke.ps1` (written by the orchestrator at gate 1, modelled on `docs/bookstore/orchestration/tools/shop-smoke.py`) runs against
the dev API on **`cc_client_round_qa`** (port 8092). It signs in as the sample Master Admin, System Admin and student and walks every route
of CONTRACTS section 3, printing status codes and refusal keys only: create an offline sale with a 10% discount and courier → detail
→ return one copy with a refund → delete-preview → delete with restock; an online order (from the sample orders) → return → reverse
payment (on a sample paid order) → delete; slips for both; attention; settings round trip; LOST adjust; a one-name writer; a course save
with planned counts, a discount amount and a bad instalment order (expects `partOrder`). The System Admin gets 403 on both deletes and on
reverse-payment.
