# Phase 4: browser check

Run by the orchestrator with Playwright (`mcp__playwright__*`) after phase 3, against the dev servers started from `F:\cc-wt\cr-main`:
API on **8092** with `DB_URL=jdbc:postgresql://localhost:5432/cc_client_round_qa`, `SEED_DEV=false`, `SHOP_ENABLED=true`,
`COURSES_ENABLED=true`, `OFFLINE_ADMISSION_ENABLED=true`; web `npx next dev -p 3000` with `NEXT_PUBLIC_SHOP=1 NEXT_PUBLIC_COURSES=1
NEXT_PUBLIC_OFFLINE_ADMISSION=1`. (Before starting, check whether 8092/3000 are taken by the student-app session; if so ask Shahriar.)

Accounts: sample Master Admin (password from `api/.env`), `staff1@example.com` (System Admin), `student1@example.com`, password `root1234`.

**For every page:** light and dark, 1280 px and 390 px, English and Bangla; no console errors; no text overflow. Save screenshots to the
scratchpad (`…\scratchpad\cr-browser\<feature>-<n>.png`), not to the repo. Tick each box in a copy of this list in ORCHESTRATOR-STATUS.md.
A failed box: fix on `feat/client-round`, `tsc`, recheck, note it.

## Setup data (phase 3 puts these in `cc_client_round_qa`)

- One material under Staff → Materials (published, with a PDF).
- One course with planned counts 15 / 5, price 12,000, discount ৳2,000, option 3 × 4,000 at default days.
- Bookstore settings: sender name/phone/address and a short refund policy in both languages.
- A counted book at stock 2 with low level 3, an uncounted book, a writer with only a Bangla name.

## Checks

Copy the acceptance boxes of PLAN section 2, F1 to F14, in order, plus:

- [ ] Login as the System Admin: no Delete on offline sales or orders, no Mark payment reversed; Return / Refund present.
- [ ] Finance (Master Admin) for today: offline refund line, reversed payment gone from book sales, deleted sale gone.
- [ ] Bookstore Activity shows "deleted" and "returned" lines with the codes of deleted records.
- [ ] Courier slip: print preview (Ctrl+P in Playwright via `page.pdf` or screenshot of the print media) shows exactly one A4 page per
      slip; the Bangla address joins correctly (compare with the screen).
- [ ] `NumberInput` spot check on four screens: course pricing, offline sale price, book year, accounting entry amount.
- [ ] Every new dialog: Escape closes it, focus returns to the button, keyboard can reach every control.
- [ ] Old flows still work: place an online COD order as the student, confirm, pack, ship, deliver; create and cancel an offline sale;
      buy a course with full payment and with an instalment (stop at the SSLCommerz redirect).

Report to Shahriar: a table of features with pass / fixed / open, and the screenshots folder path.
