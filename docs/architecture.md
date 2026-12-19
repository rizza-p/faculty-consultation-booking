# Architecture

```
Browser --HTTPS--> Host proxy --> Node/Express app (server.js -> app.js)
                                    |  helmet (CSP) -> session (DB store) -> flash -> attachUser -> csrf
                                    |
                                    +--> routes (auth, student, bookings, faculty, admin, profile, notifications)
                                    |        |            |
                                    |        |            +--> lib (validation, time, bookings, audit, notify)  --> MySQL
                                    |        +--> views (EJS pages) --> HTML back to the browser
                                    +--> /health (answers 200 even for a quick check)
MySQL tables: users, availability_slots, bookings, notifications, audit_logs, sessions
```

What belongs in each folder:
- `routes/` has one file per area. A route reads the request, calls the checks in `lib/`, runs the SQL, then redirects or renders a view.
- `lib/` holds shared logic that has no web code: input checks, Philippine time helpers, booking rules, audit log and notice helpers, flash messages, the CSRF token.
- `middleware/` holds the login and role checks that run before a route.
- `views/` holds the EJS pages. `views/partials/` holds the header, footer and small shared parts.
- `public/` holds files the browser downloads as they are: `styles.css`, `app.js`, `favicon.svg`.
- `config/` reads the database settings from environment variables.
- `db/` holds `schema.sql`. `scripts/` holds the command-line tools: `init-db`, `create-admin`, `seed-demo`.
- `tests/` holds the automated tests (they use a separate `_test` database).
- `docs/` holds the documents.

How a request moves:
- The session cookie identifies the user. `attachUser` reads the user from the database on every request, so a deactivated account is cut off at once.
- Every POST needs a CSRF token. The route checks the input, then runs SQL with the owner in the WHERE part, so another person's record returns 404.
- A booking uses a transaction and `SELECT ... FOR UPDATE` on the instructor row, so two students cannot take the same time.
- All times are Philippine time (UTC+8). The database connection and `lib/time.js` set it, so the server time zone does not matter.
- `app.js` builds the app without listening, so tests can import it. `server.js` listens on `process.env.PORT`.
