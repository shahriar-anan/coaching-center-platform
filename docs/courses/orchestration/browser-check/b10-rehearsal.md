# B10: production migration rehearsal (30 Nov 2026)

Run by the orchestrator on a local copy of the nightly production dump of 28 Nov 20:30, database `cc_qa_prod`, port 8093, every
job off, no mail, the gateway pointed at a dead address, a throwaway payout key. The copy and its scratch folder were deleted
afterwards. Counts only; no production data is recorded here.

| Check | Result |
|---|---|
| Starting version | Flyway 107.2 |
| V108, V111, V112 | Applied in 0.2 s; API started; no error lines |
| Counts before and after (users by role, exam grants by source, revoked grants, notices, outbound mail, payment edits, offline fee payments, paid exam orders, accounting entries, reviews, favourites, with money totals) | Identical, courses off and courses on |
| Courses off | Course route 404 |
| Courses on | Course catalogue 200 and empty |
| Existing pages as Master Admin, courses off and on: Finance summary and entries, Payment records and pending corrections, accounting groups, exam categories | All 200, same row counts |
| Finance totals | Same digest with courses off and on; the two course sources count 0 |

Verdict: **pass**. Not covered: existing web pages in a browser against the copy (API only), and the previous production jar
running on the migrated schema (the rollback path of plan section 16).
