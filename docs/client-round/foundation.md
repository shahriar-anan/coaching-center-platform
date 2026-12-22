# Phase 0: foundation (orchestrator only)

Everything here is done by the orchestrator in `F:\cc-wt\cr-main` on `feat/client-round`, before any agent starts.
Tick each step in ORCHESTRATOR-STATUS.md.

## 0.1 Worktree ready

1. `F:\cc-wt\cr-main` exists on `feat/client-round` at `45df9430` (made 22 Dec with the plan).
2. Copy `F:\coaching-center-platform\api\.env` to `F:\cc-wt\cr-main\api\.env`. Copy the web settings the main checkout uses
   (`web\.env.local`, `web\.env.development.local`) the same way. Never print them.
3. `cd F:\cc-wt\cr-main\web; npm ci` (about 3 minutes). Agents link to this `node_modules`.
4. Commit the docs folder: "Client round plan: decisions, contracts, briefs and orchestration".

## 0.2 Runner

Copy `docs/bookstore/orchestration/tools/shop-mvn.ps1` to `docs/client-round/tools/cr-mvn.ps1` and change only:
- `ValidateSet("A1", "A2", "A3", "A4", "INT")`;
- `$database = "cc_test_cr_" + $Agent.ToLower()`;
- the header comment (client round, 22 Dec).
The shared locks (`$base\.heavy.lock`, `.lms-slots`, `.lms-queue`) stay the same, so app-agent and client-round Maven runs queue together.

## 0.3 Database migration and helpers (CONTRACTS sections 1–2)

1. Write `V124__client_round.sql` exactly as CONTRACTS section 1.
2. Write `api/.../shop/ShopReturns.java` and `api/.../shop/ShopDeletes.java` with the signatures in section 2, plus the nested records
   `ReturnInput` and `ReturnLineInput` in `ShopReturns`. Full implementations, with Javadoc in the house style.
   - `copiesOutFor*`: `select m.book_id, b.title, -sum(m.delta) as qty from shop_stock_moves m join shop_books b on b.id = m.book_id and
     b.deleted_at is null where m.<column> = ? group by m.book_id, b.title having -sum(m.delta) > 0` (column fixed in code, never from input).
   - `stockForDelete` loops and calls `ShopStock.move(book, restock ? qty : 0, reason, offline ? null : id, offline ? id : null, note, actor)`.
   - `snapshot` uses the injected `ObjectMapper` (`tools.jackson.databind.ObjectMapper` in this Boot 4 app; copy how `ShopSettings` holds `json`).
3. Add the error keys of section 2.3 to `ShopErrors` only if it keeps a list (it does not today; keys are free strings), and their text to
   `web/src/i18n/messages/{en,bn}/shopErrors.ts`.
4. Gate: `cr-mvn.ps1 -Agent INT -Goal test-compile`.

## 0.4 QA database

Build `cc_client_round_qa` from the sample database **without touching `coaching_center_sample`**:

```
createdb cc_client_round_qa
pg_dump -Fc coaching_center_sample > <scratchpad>\sample.dump          (reads only; works while other servers are connected)
pg_restore --no-owner -d cc_client_round_qa <scratchpad>\sample.dump
psql -d cc_client_round_qa -c "DROP TABLE app_orders; DELETE FROM flyway_schema_history WHERE version = '124';"
psql -d cc_client_round_qa -At -c "select max(installed_rank), string_agg(version, ',' order by installed_rank desc) from (select * from flyway_schema_history order by installed_rank desc limit 3) t;"
                                                                       (expect the newest versions to be 123,122,121)
```
Use the PostgreSQL 17 tools in `C:\Program Files\PostgreSQL\17\bin` with the user and password from `api\.env` (never printed).
The V124 SQL was dry-run on 22 Dec inside a rolled-back transaction on the sample database: it applies cleanly, the seven constraint
names match, and an old-style insert without `subtotal` passes.
Then start the dev API from `F:\cc-wt\cr-main\api` on port 8092 against it (memory "dev server start": `SERVER_PORT=8092`,
`DB_URL=jdbc:postgresql://localhost:5432/cc_client_round_qa`, `SEED_DEV=false`) and check the log for
"Successfully applied 1 migration … v124". Stop it again. **Check first** whether a dev API or web server from another checkout is
running on 8092/3000 (the student-app session may use them); if so, ask Shahriar before stopping anything.

## 0.5 Web foundation

1. Types: CONTRACTS section 4 into `web/src/lib/api/shop/types.ts` and `web/src/lib/api/lms/types.ts`.
2. Message namespaces `shopReturns`, `shopStock`, `shopSlips`, `staffAttention`: create `web/src/i18n/messages/{en,bn}/<name>.ts` with an
   empty tree (copy the shape of `shopOffline.ts`) and register them in `index.ts` (both languages).
3. Finance source `OFFLINE_BOOK_REFUNDS`: add it everywhere the web lists `BOOK_REFUNDS` (`grep -rn BOOK_REFUNDS web/src`): the source
   union and `BOOK_SOURCES` in `lib/api/exam/finance.ts` (and the expense list if there is one), the `books` group in
   `finance-entries-page.tsx`, a colour in `finance-theme.tsx` (reuse the next unused `--fin-src-*` variable; add one in the finance CSS
   only if none is free), the label in `finance.ts` (en "Offline book refunds", bn "অফলাইন বইয়ের রিফান্ড").
4. Stubs with final props (placeholder body `return null` plus a `// stub: <owner>` comment):
   - `components/shop/admin/money/return-refund-dialog.tsx`:
     `export function ReturnRefundDialog(props: { open: boolean; onClose: () => void; title: string; lines: ReturnableLine[];
      paid: number; refunded: number; allowRestock: boolean; onSubmit: (input: ReturnInput) => Promise<void> })`
     with `export type ReturnableLine = { key: string; lineId?: string; bookId?: string | null; setId?: string | null; title: string;
      sold: number; returned: number; unitPaid: number }`.
   - `components/shop/admin/money/delete-record-dialog.tsx`:
     `export function DeleteRecordDialog(props: { open: boolean; onClose: () => void; kind: "sale" | "order";
      preview: DeletePreview | undefined; loading: boolean; onConfirm: (restock: boolean) => Promise<void> })`.
   - `components/shop/admin/print/slips-print-page.tsx`: `export function SlipsPrintPage()` (reads `sale` / `orders` from the address).
   - Page `app/(staff)/staff/bookstore/print/slips/page.tsx` rendering `<SlipsPrintPage />` inside `Suspense` (copy a neighbouring
     bookstore page for the metadata and the staff guard).
5. Gate: `npx tsc --noEmit -p .` in `web\`; `npx vitest run tests/shop-w3 tests/finance` (the areas the foundation touched).
6. Commit "Client round foundation: V124, return and delete helpers, types, message files and stubs". Update ORCHESTRATOR-STATUS.md.

## 0.6 Start wave 1

Create the six worktrees (README section 3), then launch the six agents with the prompts in [prompts.md](prompts.md), all in the
background. Record each agent's id in ORCHESTRATOR-STATUS.md.
