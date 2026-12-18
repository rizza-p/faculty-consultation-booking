# Smoke test (run against the LIVE https URL after every deploy)
Date/time: ____  Tester: ____  URL: ____

## Command line
1. `curl -i https://<URL>/health` → expect `200` and `{"status":"ok"}`. Result: ____
2. `curl -I https://<URL>/student` → expect `302` and `Location: /login`. Result: ____

## Browser (use invented data only)
| # | Check | Pass? |
|---|---|---|
| 1 | Home page loads over HTTPS (padlock) | |
| 2 | Register with a `@my.cspc.edu.ph` test email works; a gmail address is refused | |
| 3 | Login, book a consultation, see it in the list | |
| 4 | Instructor login (`@cspc.edu.ph`) sees and approves the request | |
| 5 | Log out; the Back button does not show private pages; reload keeps data (database works) | |

Local result (sandbox, before deploy): the same two curl checks were run against a clean `npm ci --omit=dev && npm start` copy: /health 200; /student → 302 /login. Browser checks 1–5 on the live site must be done by the group.
