# Faculty Consultation Booking System

A web app where CSPC students book consultation time with instructors, instructors publish open hours and answer requests, and the administrator manages accounts and reports.

**Group 6 (ARF):** Axl Rama Doctolero, Rizza Pabelonia, Francis Jay Tagum. BSIT, Camarines Sur Polytechnic Colleges.

Requirements document (Round 1, midterm): [docs/G6_Requirements_Document.pdf](docs/G6_Requirements_Document.pdf). Version 2 changed some rules (for example, who can register and which emails are accepted); this README describes the current rules.

## What it does and who uses it

- **Students** (`@my.cspc.edu.ph`) find faculty, book, reschedule, cancel and rate consultations.
- **Instructors** (`@cspc.edu.ph`) publish open hours, approve or decline requests, and mark them completed.
- **The administrator** (`@cspc.edu.ph`) adds instructors, manages accounts, and reads bookings, reports and the audit log.

## Live demo

- Live site: https://faculty-consultation-booking.onrender.com
- Health check: https://faculty-consultation-booking.onrender.com/health
- Hosting: Render (free web service) with TiDB Cloud Starter (MySQL-compatible database).
- The free server sleeps after 15 minutes without visits. The first page load can take about a minute.
- Demo logins are given privately to the panel and testers. They are never stored in this repository.

## Who can sign in

Only two kinds of email work, at both login and registration:

| Role               | Email must end with | How the account is made                                                      |
| ------------------ | ------------------- | ---------------------------------------------------------------------------- |
| Student            | `@my.cspc.edu.ph`   | The student registers on the site                                            |
| Instructor / Admin | `@cspc.edu.ph`      | Created by the administrator (instructors) or `npm run create-admin` (admin) |

Any other email (gmail, yahoo, look-alike sub-domains) is refused with a clear message.

## Features

- **Students:** faculty directory, book a consultation (topic, mode, duration, time inside the instructor's open hours), search/filter/page the list, reschedule, cancel, rate after completion, notifications.
- **Instructors:** weekly open hours, turn hours on or off, approve, decline (reason required) or complete requests, notifications.
- **Admin:** dashboard, add instructors (temporary password shown once, forced change at first login), activate/deactivate accounts, reset password, all bookings with filters, CSV export, reports, audit log.
- **Everyone:** role-based navigation with breadcrumb, notification bell, profile, change password.
- **Safety:** no double booking (database lock), CSRF tokens, bcrypt passwords, sessions stored in the database, login rate limit, security headers, escaped output, ownership checks (other people's records return 404), audit log.

## Technology

Node.js 20+ (tested on 22), Express 4, EJS, MySQL/MariaDB (`mysql2`), `express-session` with `express-mysql-session`, `bcrypt`, `helmet`, `vitest` and `supertest`.

## Setup from a clean clone

1. Install Node 20+ and MySQL or MariaDB (XAMPP: start **MySQL**).
2. Create an empty database, for example `faculty_consultation_booking` (phpMyAdmin: New). The tables are made in step 6.
3. Clone the repo:
   ```
   git clone https://github.com/rizza-p/faculty-consultation-booking.git
   cd faculty-consultation-booking
   ```
4. Install packages: `npm install`
5. Copy `.env.example` to `.env`. Fill in `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` and set `NODE_ENV=development`. Make a secret for `SESSION_SECRET`:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
6. Create the tables (safe to run again): `npm run db:init`
7. Create the first admin. Use your own email ending in `@cspc.edu.ph` and a new password.
   - Windows PowerShell: `$env:ADMIN_EMAIL="you@cspc.edu.ph"; $env:ADMIN_PASSWORD="choose-a-long-password"; npm run create-admin`
   - macOS / Linux: `ADMIN_EMAIL="you@cspc.edu.ph" ADMIN_PASSWORD="choose-a-long-password" npm run create-admin`
8. Optional demo data, local only: `npm run seed`
9. Start: `npm start`, then open http://localhost:3000

Never commit `.env`.

## Environment variables

| Name | Meaning |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | Port to listen on (the host sets it; 3000 is only the local fallback) |
| `DB_HOST`, `DB_PORT` | Database address (TiDB uses port 4000) |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Database login and name |
| `DB_SSL` | `true` when the database needs TLS (TiDB Cloud does) |
| `SESSION_SECRET` | Long random text for sessions (required in production) |
| `DATABASE_URL` | Optional single connection string instead of the `DB_*` names |

See `.env.example`. Secrets stay blank there.

## Database

Tables: `users`, `availability_slots`, `bookings`, `notifications`, `audit_logs`, and `sessions` (made by the session store). `npm run db:init` creates or updates them and never drops data. `npm run db:reset` drops everything and is refused in production. Details: [docs/schema.md](docs/schema.md).

## Routes

| Area | Routes (all need login unless noted) |
| --- | --- |
| Public | `GET /` home, `GET /health`, `GET/POST /login`, `GET/POST /register` (students only) |
| Everyone | `POST /logout`, `GET/POST /profile`, `GET/POST /profile/password`, `GET /notifications`, `POST /notifications/:id/open`, `POST /notifications/read-all` |
| Student | `GET /student`, `GET /student/faculty`, `GET /bookings`, `GET /bookings/new`, `POST /bookings`, `GET /bookings/:id`, `POST /bookings/:id/cancel`, `/reschedule`, `/feedback` |
| Instructor | `GET /faculty`, `GET/POST /faculty/availability`, `POST /faculty/availability/:id/toggle`, `/delete`, `GET /faculty/requests`, `GET /faculty/requests/:id`, `POST /faculty/requests/:id/status` |
| Admin | `GET /admin`, `GET/POST /admin/users`, `POST /admin/users/:id/toggle`, `/reset-password`, `GET /admin/bookings`, `GET /admin/bookings/export.csv`, `GET /admin/reports`, `GET /admin/audit` |

A user who opens a page of another role gets a 403. A record that belongs to someone else returns 404.

## Testing

`npm test` uses a separate test database. Copy `.env.test.example` to `.env.test`; the database name must end in `_test`, and the database must exist. There are 152 automated tests (checks, time rules, routes, access control, CSRF, double booking).

## Deployment

- Host: Render (free web service). Database: TiDB Cloud Starter.
- Build command: `npm ci --omit=dev`. Start command: `npm start`. Health check path: `/health`.
- Environment variables are set in the Render dashboard (names in the table above, `DB_PORT=4000`, `DB_SSL=true`).
- **Applying a schema change:** run `npm run db:init` once from a computer with the temporary database variables set, then clear them. It adds missing tables and never drops data.
- **Reading logs:** Render dashboard, open the service, then Logs.
- **Rolling back:** Render dashboard, Events/Deploys, redeploy the previous good deploy.
- A `Dockerfile` is also included.
- Full record: [docs/deployment/deployment-record.md](docs/deployment/deployment-record.md).

## Documents

- [Architecture](docs/architecture.md) and [Schema](docs/schema.md)
- [Deployment record](docs/deployment/deployment-record.md), [Smoke test](docs/deployment/smoke-test.md), [Audit](docs/deployment/audit.txt)
- [User guide](docs/deployment/user-guide.md), [Turnover note](docs/deployment/turnover.md), [Clean-clone test](docs/deployment/clean-clone-test.md)

## Known issues

These are deferred on purpose:
- No email sending: forgotten passwords are reset by the administrator.
- One time zone (Philippine time, UTC+8).
- One consultation per time range per instructor (no group sessions).
- Dev-only packages (`vitest`) have audit warnings; they are not installed in production. Upgrade planned after the term.
- The free host sleeps when idle, so the first visit is slow.
- The database firewall allows all addresses; access is protected by the password and TLS.

## AI Assistance Disclosure

The team used AI tools during this project: ChatGPT (initial project scaffolding, example code, documentation drafts, and UI) and Claude (feature upgrades, tests, validation review, README, deployment documents). An AI assistant also helped draft and update the requirements document.

AI assistance does not replace our responsibility. The team reviewed, ran, tested and corrected the code, and every member can explain the parts they worked on. No real student data, passwords or secrets were given to the AI.

## License

Released under the MIT License; see `LICENSE`.
