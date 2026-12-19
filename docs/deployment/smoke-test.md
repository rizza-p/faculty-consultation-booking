# Smoke test (run against the LIVE https URL after every deploy)

Date/time: 2026-12-19, 07:39 (Philippine time) Tester: Rizza Pabelonia URL: https://faculty-consultation-booking.onrender.com

Only invented test data was used. No real student data.

## Command line

Run in PowerShell with `curl.exe`.

1. `curl.exe -i https://faculty-consultation-booking.onrender.com/health` → expect `200` and `{"status":"ok"}`.
   Result: PASS. `HTTP/1.1 200 OK`, body `{"status":"ok"}`.
2. `curl.exe -I https://faculty-consultation-booking.onrender.com/student` → expect `302` and `Location: /login`.
   Result: PASS. `HTTP/1.1 302 Found`, `location: /login`.

## Browser (use invented data only)

Student in an InPrivate window; instructor in a normal window.

| #   | Check                                                                                                                    | Pass / Fail | Note or evidence                          |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------- |
| 1   | Home page loads over HTTPS (padlock) and is styled                                                                       | Pass        | `docs/evidence/smoke-01-home-padlock.png` |
| 2   | Register with a `@my.cspc.edu.ph` test email works; a gmail address is refused                                           | Pass        |                                           |
| 3   | Student logs in, books a consultation, sees it in the list as Pending                                                    | Pass        | `docs/evidence/smoke-03-booking.png`      |
| 4   | Instructor login (`@cspc.edu.ph`) sees the request and approves it; the student then sees Approved                       | Pass        |                                           |
| 5   | Log out; the Back button does not show private pages; after login again the booking is still there (database keeps data) | Pass        |                                           |

## Extra evidence

- Health answer in the browser: `docs/evidence/smoke-02-health.png`

## Result

Overall: PASS (both command checks and all 5 browser checks passed)

Problems found: none

## Notes

- The free host sleeps when idle. The first request after a pause can take about a minute, so the first try may be slow. That is not a failure.
- Before deploying, the same two command checks were run on a clean copy (`npm ci --omit=dev && npm start`) on a local computer: `/health` returned 200 and `/student` returned 302 to `/login`.
- The live response includes security headers (HSTS, Content-Security-Policy, X-Content-Type-Options, X-Frame-Options).
- Demo logins are not written in this file. They are given privately.
