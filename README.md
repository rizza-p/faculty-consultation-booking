# Faculty Consultation Booking System

A web app where CSPC students book consultation time with instructors, instructors publish open hours and answer requests, and the administrator manages accounts and reports.

**Group 6 (ARF):** Axl Rama Doctolero, Rizza Pabelonia, Francis Jay Tagum. BSIT, Camarines Sur Polytechnic Colleges.

Requirements document: [docs/G6_Requirements_Document.pdf](docs/G6_Requirements_Document.pdf)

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

## Tech stack

Node.js 20+ (tested on 22), Express 4, EJS, MySQL/MariaDB (`mysql2`), `express-session` with `express-mysql-session`, `bcrypt`, `helmet`, `vitest` and `supertest`.

## Run it on your computer

1. Install Node 20+ and MySQL or MariaDB (XAMPP: start **MySQL**).
2. Create an empty database, for example `faculty_consultation_booking` (phpMyAdmin → New, collation `utf8mb4_general_ci`). The tables are made in step 5.
3. Clone the repo and install packages:
   ```
   git clone https://github.com/rizza-p/faculty-consultation-booking.git
   cd faculty-consultation-booking
   npm install
   ```
4. Copy `.env.example` to `.env`. Fill in the database values (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) and set `NODE_ENV=development`. Make a secret for `SESSION_SECRET` with:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
5. Create the tables (safe to run again):
   ```
   npm run db:init
   ```
6. Create the first admin. Use your own email ending in `@cspc.edu.ph` and a new password.
   - Windows PowerShell:
     ```
     $env:ADMIN_EMAIL="you@cspc.edu.ph"; $env:ADMIN_PASSWORD="choose-a-long-password"; npm run create-admin
     ```
   - macOS / Linux:
     ```
     ADMIN_EMAIL="you@cspc.edu.ph" ADMIN_PASSWORD="choose-a-long-password" npm run create-admin
     ```
7. Optional demo data, local only: `npm run seed`.
8. Start the app: `npm start`, then open http://localhost:3000

Never commit `.env`.

## Environment variables

See `.env.example`. Names: `NODE_ENV`, `PORT` (the host sets it), `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `SESSION_SECRET` (required in production), optional `DATABASE_URL`.

## Deploy

Build command: `npm ci --omit=dev`. Start command: `npm start`. Health check path: `/health`.
The live site uses Render with TiDB Cloud (`DB_PORT=4000`, `DB_SSL=true`). A `Dockerfile` is also included.

## Tests

`npm test` uses a separate test database (copy `.env.test.example` to `.env.test`; the database name must end in `_test`, and the database must exist). There are 152 automated tests.

## Documents

- [Deployment record](docs/deployment/deployment-record.md): how the live system was set up
- [Smoke test](docs/deployment/smoke-test.md): checks run on the live site
- [Audit](docs/deployment/audit.txt): secret scan, package audit, clean start
- [User guide](docs/deployment/user-guide.md): how to use the system
- [Turnover note](docs/deployment/turnover.md): hand-over notes for the next maintainer

## Known limits

- No email sending: forgotten passwords are reset by the administrator.
- One time zone (Philippine time, UTC+8).
- One consultation per time range per instructor (no group sessions).
- Dev-only packages (`vitest`) have audit warnings; they are not installed in production.
- The free host sleeps when idle, so the first visit is slow.

## AI Assistance Disclosure

The team used AI tools during this project: ChatGPT (initial project scaffolding, example code, documentation drafts, and UI) and Claude (feature upgrades, tests, validation review, README, deployment documents). An AI assistant also helped draft and update the requirements document.

AI assistance does not replace our responsibility. The team reviewed, ran, tested and corrected the code, and every member can explain the parts they worked on. No real student data, passwords or secrets were given to the AI.

## License

Released under the MIT License; see `LICENSE`.
