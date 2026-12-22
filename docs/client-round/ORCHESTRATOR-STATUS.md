# Client round: orchestrator status

**Start here** in a new session: read this file, then README.md, PLAN.md, CONTRACTS.md.

## State (22 Dec 2026)

- Plan written and self-checked; **waiting for Shahriar's go**. Nothing built, nothing committed.
- Worktree `F:\cc-wt\cr-main` on new branch `feat/client-round` at `45df9430` (live code + release record). The docs are untracked there.
- Not touched: `F:\coaching-center-platform` (feat/student-app, with its own uncommitted changes) and every `F:\cc-wt\app-*` worktree.
- **Flyway clash to remember:** `feat/student-app` has `V124__app_orders.sql`, already applied to `coaching_center_sample`. This round
  takes V124 for production; the student app must renumber before its release. QA uses `cc_client_round_qa` (foundation 0.4).

## Phase checklist

- [ ] 0 Foundation (foundation.md 0.1–0.6)
- [ ] 1 Wave 1: A3 · A1 · A2 · A4 · W5 · W4 merged; smoke check
- [ ] 2 Wave 2: W2 · W3 · W1 merged; eslint, vitest folders, next build
- [ ] 3 Finish: F5 wording sweep, QA data, fixes
- [ ] 4 Browser check (BROWSER-CHECK.md)
- [ ] 5 Full tests (TESTS-AND-RELEASE.md section 1) → report → stop
- [ ] 6 Release, only on Shahriar's go

## Agents

| Agent | Worktree | Agent id | Status | Merged as |
|---|---|---|---|---|
| A1 | cr-a1 | – | not started | – |
| A2 | cr-a2 | – | not started | – |
| A3 | cr-a3 | – | not started | – |
| A4 | cr-a4 | – | not started | – |
| W4 | cr-w4 | – | not started | – |
| W5 | cr-w5 | – | not started | – |
| W1 | cr-w1 | – | not started | – |
| W2 | cr-w2 | – | not started | – |
| W3 | cr-w3 | – | not started | – |

## Merge review checklist (each agent)

1. `git -C F:\cc-wt\cr-main diff --stat feat/client-round...cr/<branch>`: only owned files (README section 4).
2. Read the whole diff. Look for: hard-coded text, new colours, `any`, unhandled promise, missing permission check, SQL built from input,
   records changed without updating all constructor calls, contract drift (field names, order, error keys).
3. Read the agent's progress file "Needs orchestrator" and do those edits on `feat/client-round` first.
4. `git merge --no-ff cr/<branch>`; gate (API `test-compile` with `-Agent INT`, or web `tsc` + that agent's vitest folder).
5. Log below.

## Log

- 22 Dec 2026: plan written (PLAN, README, CONTRACTS, foundation, briefs ×9, prompts, BROWSER-CHECK, TESTS-AND-RELEASE).
- 22 Dec 2026, self-check: V124 dry-run in a rolled-back transaction on the sample DB (applies; constraint names match). Fixed:
  `subtotal` nullable so the rollback jar can still insert sales; written-off returns recorded as return + unlinked DAMAGED so delete/cancel
  never restock them; online item returns only on SHIPPED/DELIVERED (old RETURN already gave stock back); instalment order check skips
  the 1st part so old courses with past dates still save; MCQ labels only in result-page; refund cap = `paid` (includes cash);
  W4 sends "" for a missing writer name; A1 test setup source; all named paths verified to exist.

- 23 Dec 2026: phase 0 done. Commits 21504cde (docs) and e5a34ff4 (V124, ShopReturns/ShopDeletes, runner cr-mvn.ps1, types, namespaces, finance
  OFFLINE_BOOK_REFUNDS, stubs, error texts). Gates: INT test-compile OK; tsc clean; vitest tests/shop-w3 + tests/finance 44/44.
  QA DB cc_client_round_qa built from the sample DB; dev API started once on 8092: "now at version v124"; stopped again.
  Extra foundation edits beyond the plan: stock-page reason map + shopCatalogAdmin texts for LOST/OFFLINE_RETURN/SALE_DELETED/ORDER_DELETED
  (compile needed them; W2 may reword), test fixtures (tests/lms/support.ts, tests/shop-w3/fixtures.ts) with the new fields.
- 23 Dec 2026: wave 1 launched (Haiku, high, background) in F:\cc-wt\cr-a1..a4, cr-w4, cr-w5 from e5a34ff4.
  Agent ids: A1 a926a71cfeb0b143c, A2 afdc8883bd9caf398, A3 a221312c9a37448a4, A4 a4f9da3283c766187, W4 a00699d25bdb3d3f9, W5 ac2cd377db4058658.
- 23 Dec 2026: wave 1 done and merged in order A3, A1, A2, A4, W5, W4 (no conflicts). Gates: INT test-compile OK, tsc clean.
  Orchestrator fixes: A4 lenient live recheck (a77fb712, old courses lack planned counts); home.freeBooks -> Materials; tests/student-nav top-bar (+Materials),
  tests/ws4/results (explanation heading). tests/ws4/pdf-viewer "worker matches pdfjs" fails: tracked public/pdf.worker.min.mjs vs node_modules, not from this round (check on baseline in phase 5).
  Decisions: cash summary stays a bare sales-only array (contract 3.5 "refunds" key dropped: it would change the shape the web reads; offline refunds show in Finance);
  StaffDailySummaryJob offline refunds: not added (record for later). A2: refund-only on any status allowed as the contract says; web hides it where wrong.
  Known test churn for phase 5: LmsDraftValidationIT/LmsCourseDraftIT/LmsPublishIT/LmsUploadIT fixtures need plannedClasses/plannedExams numbers.
- 23 Dec 2026: wave 2 launched from 83e93db5 in F:\cc-wt\cr-w1..w3. Agent ids: W1 a2ff5c6068c7455ef, W2 a4769240e4f8d5ad6, W3 a48a2c33c18b88e05.
- 23 Dec 2026: wave 2 merged (W2, W3, W1, no conflicts). Orchestrator fixes: OrderActionKind (+RETURN_REFUND/DELETE/REVERSE_PAYMENT), stock reasonDamaged wording,
  offlineAlreadyVoid wording, tests nav-badge / shop-w4 stock-adjust / shop-w3 settings updated for the new UI. Phase 3 wording sweep done (Library->Bookstore, লাইব্রেরি/বইঘর->বুকস্টোর in messages).
  Full vitest: 2729/2730 (only ws4/pdf-viewer worker-copy test fails, not from this round). tsc clean. eslint: 3 errors in untouched files (module assign, setState in effect).
  NEXT: phase 4 browser check (BROWSER-CHECK.md), then phase 5 (API full suite incl. fixture counts for 4 course ITs), then release (needs go).
- 23 Dec 2026: phase 4 browser check done on cc_client_round_qa (API 8092 + web 3000, both stopped afterwards). Verified: site menu order (Bookstore, Materials); staff strip + sidebar;
  offline sale form (discount, courier toggle); courier slip print page (OFS code, barcode, Bangla address joins, one A4 page via page.pdf); order Return/Refund dialog (Escape closes, focus returns);
  stock page (list, -/+, history shows deleted/returned lines); footer navy in light mode; book form (action bar above, writer list collapsed, Bangla-only writer saved with Enter, form not submitted);
  course editor on an OLD published course: Bangla digits typed into planned counts became 15/5, Save -> Publish appears with no reload, publish OK, public page shows 15 classes / 5 exams.
  API (scripted, bearer): order return with written-off copy (stock net 0, +1 RETURN, -1 DAMAGED unlinked), delete preview excludes written-off copy, System Admin 403 on delete; offline sale TOTAL discount,
  courier, partial return, cancel gave back only the rest (56 end), delete w/o restock 204, Finance shows OFFLINE_BOOK_REFUNDS, activity shows the new actions.
  Not looked at in the browser: dark mode / 390 px / Bangla-English toggles for every page, MCQ explanation, Materials staff page, instalment pricing UI. Orchestrator fix: activity labels for RETURNED / PAYMENT_REVERSED.
  Note: sample course "Bar written and viva guide" is free with options -> existing rule blocks saving it (sample data, not this round).
  NEXT: phase 5 full API suite (-Agent INT -Full -ResetDb) in background.
