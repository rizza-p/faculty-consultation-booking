# Triage exercise — 15 given defects, 16-hour window
Total of all estimates: 27.75 h. We can do 16 h, so 12 h of work must wait.
Order rule: security and data exposure first, then things that damage data or many users, then cheap fixes, then the rest.

| Order | ID | Defect | Severity | Priority | Est. (h) | Running total | Decision |
|---|---|---|---|---|---|---|---|
| 1 | H-01 | Any student opens another's request by changing the id | Critical (data exposure) | P1 | 2 | 2 | Fix |
| 2 | H-04 | Failed logins write the typed password to the log | Critical (secret exposure) | P1 | 1 | 3 | Fix |
| 3 | H-05 | Request form has no CSRF token | Critical (security) | P1 | 2 | 5 | Fix |
| 4 | H-11 | Stack trace, paths and DB user shown when DB is down | Major (information leak) | P1 | 1 | 6 | Fix |
| 5 | H-12 | Logout is a GET link | Major (security) | P1 | 1 | 7 | Fix |
| 6 | H-07 | F5 after submit files a duplicate request | Major (bad data) | P2 | 1.5 | 8.5 | Fix |
| 7 | H-14 | Staff queue times 8 hours behind | Major (wrong data shown) | P2 | 2 | 10.5 | Fix |
| 8 | H-10 | Focus outlines removed on every page | Major (accessibility; −5 pts in Lab 1.3) | P2 | 0.5 | 11 | Fix |
| 9 | H-08 | CSV shows ñ garbled in Excel | Minor (workaround: import as UTF-8) | P2 | 2 | 13 | Fix |
| 10 | H-06 | Status shown by colour alone | Minor | P2 | 1.5 | 14.5 | Fix |
| 11 | H-13 | Long purpose breaks the table on phones | Minor | P3 | 1 | 15.5 | Fix |
| 12 | H-02 | Heading typo "Registar Office" | Trivial | P4 | 0.25 | 15.75 | Fix (cheapest, visible at the showcase) |
| — | H-03 | Monthly report 500 on empty month | Major | P2 | 3 | would be 18.75 | **Defer** |
| — | H-09 | Queue takes 9 s with 500 rows (NFR-01 needs 2 s) | Major | P2 | 4 | — | **Defer** |
| — | H-15 | Bulk import fails over 1,000 rows | Minor | P3 | 5 | — | **Defer** |

Fixed: 15.75 h of 16 h. Deferred: 12 h (3 + 4 + 5).

## Why each deferral is acceptable
- **H-03** — One person (the office head) uses the report once a month, and only a month with no requests crashes it. Workaround: do not open the report for an empty month. It is the first item for the next sprint and is documented as a known issue.
- **H-09** — Slow only with about 500 requests; the showcase data is small. Not a data or security risk. Next sprint: add a database index and pagination, then measure.
- **H-15** — Feature is planned for next semester and is not shown at the showcase, so no user can reach it. Documented as a known issue.

## Why not defer something else instead?
H-01, H-04, H-05, H-11 and H-12 expose data or secrets; deferring any of them would break "fix every Critical and P1." H-10 is only 0.5 h and the course marks its absence heavily. H-02 costs 15 minutes.
