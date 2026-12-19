# Deployment record — Faculty Consultation Booking System (Group 6, ARF)

## 1. Summary

- Web host: Render (Free web service)
- Host approved by instructor: yes (Render with TiDB Cloud)
- Managed database: TiDB Cloud Starter (MySQL-compatible, free plan, monthly spending limit $0)
- Live URL: https://faculty-consultation-booking.onrender.com
- Health check: https://faculty-consultation-booking.onrender.com/health
- Date and time deployed: first deploy 2026-12-18, 8:08 PM (Philippine time); redeployed to fix the problems in section 3.5; smoke test passed on 2026-12-19.
- Deployed by: Rizza Pabelonia
- Version / commit deployed: branch main, commit 366edba (includes the session-store TLS fix; later commits changed only documents)

## 2. What was deployed

- App: Node.js 22 (package.json engines: node >= 20; Render is set to 22 with NODE_VERSION=22), Express, EJS
- Database: TiDB Cloud Starter, MySQL-compatible, instance "faculty-consultation",
  region Singapore (ap-southeast-1)
- Sessions: stored in the database (express-mysql-session), so logins survive a restart
- Port: Render sets the PORT variable. The app reads process.env.PORT.

## 3. Steps I followed

### 3.1 Database (TiDB Cloud) — done 2026-12-17

1. Signed up at tidbcloud.com and created a TiDB Cloud Starter instance
   (MySQL-compatible, plan cost $0, no credit card, spending limit $0).
2. In Settings > Networking, the public endpoint is enabled and the firewall rule
   "Allow_all_public_connections" (0.0.0.0 to 255.255.255.255) is present, so Render can
   connect. Access is protected by the database password and TLS.
3. Generated the database password and saved it privately (not in the repo, not in files).
4. Created the database in the SQL Editor:
   CREATE DATABASE faculty_consultation_booking;
5. Tested the tables on TiDB from my computer with temporary environment variables
   (cleared afterwards): npm run db:init. Result in the SQL Editor
   (USE faculty_consultation_booking; SHOW TABLES;): 5 tables created —
   audit_logs, availability_slots, bookings, notifications, users.
   The sessions table is created by the app when it first runs.
   Evidence: docs/evidence/tidb-tables.png
   The demo seed (npm run seed) was NOT run on TiDB.

### 3.2 Web service (Render)

1. Signed up at render.com and connected my GitHub account (only the project repository).
2. New > Web Service > repository rizza-p/faculty-consultation-booking, branch main.
3. Build command: npm ci --omit=dev
   Start command: npm start
   Instance type: Free
   Health Check Path: /health
   Auto-Deploy: On Commit (a merge into main redeploys the site)
4. Environment variables added in the Render dashboard (values are not written here):
   - NODE_ENV = production
   - NODE_VERSION = 22
   - DB_HOST, DB_PORT (4000), DB_USER, DB_PASSWORD, DB_NAME (faculty_consultation_booking)
   - DB_SSL = true (TiDB Cloud Starter requires TLS)
   - SESSION_SECRET = a new random value made with:
     node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
5. Deployed from the main branch after the pull requests were merged.
   Deploy result: Live (first deploy 2026-12-18, 8:08 PM).
   Evidence: docs/evidence/render-env-names.png (names only, values hidden)

### 3.3 First administrator

The system has no default admin, and demo accounts are blocked in production. I created the
admin from my own computer, pointed at TiDB with temporary environment variables:
$env:ADMIN_EMAIL="<admin @cspc.edu.ph email>"
$env:ADMIN_PASSWORD="<strong password, typed by me, not saved anywhere>"
(and the TiDB connection variables)
npm run create-admin
Then I cleared all the temporary variables. Result: the admin was created and I could log in
on the live site. The admin uses a different email and password from the local seed accounts.
Using the admin, I made a demo instructor (temporary password shown once) and registered a
demo student with invented data.

### 3.4 Smoke test

Ran docs/deployment/smoke-test.md on the live address.
Result: PASS on 2026-12-19 (2 command checks and 5 browser checks).

### 3.5 Problems found during deployment and how I fixed them

1. Database refused the connection: "Connections using insecure transport are prohibited".
   Cause: the session library (express-mysql-session) ignores the "ssl" option, so the
   session store connected without TLS. Fix: the store now reuses the app's own database
   pool, which already uses TLS (branch fix/session-store-tls). After the fix, the logs
   showed no error and /health returned ok.
2. Render used Node 26 because package.json only says "node >= 20". Fix: set the
   environment variable NODE_VERSION = 22, the version we tested.
3. The first live page was plain (no styling). Cause: the views and public files on main
   were an older simple version. Fix: restored the full v2 views and stylesheet
   (branch fix/public-assets).

## 4. Settings that are different from my local computer

| Setting                         | Local                        | Live                                                 |
| ------------------------------- | ---------------------------- | ---------------------------------------------------- |
| NODE_ENV                        | development                  | production                                           |
| Database                        | XAMPP MySQL (127.0.0.1:3306) | TiDB Cloud Starter (port 4000)                       |
| DB_SSL                          | false                        | true                                                 |
| SESSION_SECRET                  | local random value           | different random value, set only on Render           |
| Cookies                         | normal                       | secure (HTTPS only), set automatically in production |
| Demo data (npm run seed)        | allowed                      | blocked by the script in production                  |
| Schema reset (npm run db:reset) | allowed                      | blocked in production                                |

## 5. Checks after deployment

- GET /health returns 200 and {"status":"ok"}: PASS (curl, 2026-12-19)
- Anonymous visit to /student redirects to /login: PASS (302, location /login)
- A gmail address is refused at registration: PASS (smoke test, browser check 2).
  Login with a wrong email domain is also covered by the automated tests (152 passed).
- A test student can register with a @my.cspc.edu.ph address and book a consultation: PASS
- Instructor made by the admin (@cspc.edu.ph) can log in, see the request and approve it: PASS
  (the temporary password must be changed at the first login)
- Logged-in users stay logged in after the service restarts: PASS (tested on 2026-12-19:
  logged in as a demo student, restarted the service on Render, refreshed, and stayed logged in).

## 6. Limits of the free plans (known)

- Render Free web services spin down after 15 minutes without traffic. The next request
  takes up to about a minute to start. Before the showcase I open the site 5 to 10 minutes
  early so it is awake.
- Render Free gives 750 instance hours per month.
- TiDB Starter has a free storage and request quota. The spending limit is $0, so there are
  no charges; if the quota is used up, the instance is slowed down.
- The firewall allows all addresses; access is protected by the password and TLS.

## 7. Rollback (if the new version breaks)

1. In the Render dashboard, open the service > Events/Deploys and redeploy the previous
   good deploy (rollbacks go back to the most recent previous deploys).
2. Do not run npm run db:reset. It is blocked in production, and a deploy never drops data.
3. If the database is damaged, restore from TiDB (branches/backups if available on the free
   plan) or recreate the tables with npm run db:init and re-add users from the admin page.
4. Run the smoke test again.

## 8. If a secret was exposed

1. Reset the database password in TiDB (Connect > Reset password) and update DB_PASSWORD in
   Render.
2. Make a new SESSION_SECRET and update it in Render. All users are logged out.
3. Remove the secret from the git history and tell the instructor.

## 9. Known issues on the live system

- No email sending: forgotten passwords are reset by the administrator.
- One time zone only (Philippine time).
- First page load after idle can take up to a minute (Render Free).
- See README.md, "Known issues".

## 10. Evidence (docs/evidence/)

- tidb-tables.png (SHOW TABLES result on TiDB, no secrets)
- tidb-networking.png (firewall rule, no secrets)
- render-env-names.png (environment variable NAMES only)
- smoke-01-home-padlock.png (home page over HTTPS with padlock)
- smoke-02-register.png (gmail address refused at registration)
- smoke-03-booking.png (booking made on the live site)
- smoke-04-approve.png (instructor approved the request)
- smoke-05-logout.png (login page after logout and Back)
- smoke-06-health.png (health answer)
- guide-01-register.png, guide-02-book.png, guide-03-availability.png, guide-04-approve.png, guide-05-add-instructor.png (user guide screenshots, invented data)
- Clean-clone test: the signed record (scan or photo) is added to docs/deployment/ after the test.

## 11. Host check (handout step 6)

| Check                                           | Answer                                                                                                                            |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Free use lasts until Week 18                    | Yes. Render Free web services and TiDB Starter have no time limit (only usage limits). Checked on their plan pages on 2026-12-19. |
| Managed MySQL, or a database the host can reach | Yes, TiDB Cloud Starter (MySQL-compatible)                                                                                        |
| Sign-up works without a card                    | Yes, neither Render Free nor TiDB Starter needed a card                                                                           |
| Sleeps when idle?                               | Yes, after 15 minutes; the first load takes about a minute                                                                        |
| Readable logs                                   | Yes, Render Logs                                                                                                                  |
| Automatic HTTPS                                 | Yes                                                                                                                               |

## 12. DEPLOYMENT 1

```text
Date 2026-12-18, 8:08 PM   By Rizza Pabelonia
Commit 366edba (main)
Target Render / faculty-consultation-booking
Changes PR #15 (v2), fix/public-assets, fix/session-store-tls, PR #18
Schema applied with npm run db:init (tables); sessions table made by the app
Smoke /health 200 · login OK · main task OK · privileged action OK · logout redirect OK
Rollback Render, Events/Deploys, redeploy the previous good deploy
```
