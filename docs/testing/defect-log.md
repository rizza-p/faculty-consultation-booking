# Defect log
Severity = how bad for the user. Priority = how soon we fix it.

| ID | Found in | Title | Steps to reproduce | Expected | Actual | Severity | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| DEF-01 | TC-16 | A POST with a missing/wrong CSRF token showed a 500 error instead of the 403 "form expired" page | 1. Log in as s1. 2. POST `/bookings` without `_csrf`. | 403 friendly page | 500; log said `appName is not defined` (the CSRF check ran before the page values were set) | Major | P1 | **Closed** — moved the shared page values before the CSRF check in `app.js`; re-test: TC-16 passes; full suite 152/152 |
| DEF-02 | Audit (`npm audit --omit=dev`) | Production packages had high-severity warnings (mysql2 credential leak / decompression DoS; tar via bcrypt) | Run `npm audit --omit=dev --audit-level=high` | 0 high | 3 high, 1 critical | Critical (supply chain) | P1 | **Closed** — bcrypt 6, one patched mysql2 through `overrides`; audit shows 0; suite re-run green |
| DEF-03 | Audit (`npm audit`) | Dev-only tools (vitest/esbuild) have warnings | `npm audit` | 0 | 8 moderate/high/critical in dev tools | Minor (not installed in production) | P3 | Open — accepted; recorded in `docs/deployment/audit.txt` |

Rule: Critical or P1 defects are fixed through a pull request with the failing test written first.
