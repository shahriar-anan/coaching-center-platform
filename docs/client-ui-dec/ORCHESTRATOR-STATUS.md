# Client UI changes (Dec 2026): orchestrator status

Plan: `docs/client-ui-dec/PLAN.md` (v2, with the round 2 section H). Integration branch: `feat/client-ui-dec`, in `F:\cc-wt\cui-main`. Base: `1d902b0f`. **Updated 18 Dec 2026, evening.**

## State
Wave 1 (agents A, B, C, D, F, W0) is merged. The design items and the later work were done directly on the integration branch by the orchestrator after the design talks with Shahriar. The agent worktrees are no longer in use. Nothing is pushed; no tests have been run; nothing is released.

| Item | State |
|---|---|
| A shell, menus, footer, admin sidebar | merged |
| B homepage sections | merged |
| C prep tracks (API + editor) | merged; editor polish (E-01, E-02) done |
| D blog & case study (V120) | merged |
| F exams (marks removal, colours, Question Paper tab, 80%) | merged |
| W0 PDF zoom analysis | done; D-6 fix built and checked with touch emulation, **needs a real iPhone and Android** |
| D-1 dashboard, D-2 wordmark, D-3 category header, D-4 retake panel (V121), D-5 exam tabs | built and checked in the browser |
| Palette (PDF blue, light and dark) | done; contrast audit clean on 20 admin pages and the student pages |
| Title Case (G) | done for titles, headings, menus and tabs; buttons, toasts, placeholders and dialog titles left in sentence case |
| Wave 2 uploads (E) | done: shared `UploadProgress`, every document upload reports a percentage |

## Open
- N-05 `/my-question-pdf` strictness: needs Shahriar's decision.
- Agent commit trailers (Haiku/Opus): rewrite before the final merge, or keep. Needs a decision.
- D-6 real-device check.
- Wave 4 tests (after the go). Wave 5 release (after the go; needs V121 and the release flags: `OFFLINE_ADMISSION=1`, `COURSES=1`, shop off, empty `NEXT_PUBLIC_API_BASE_URL`).
