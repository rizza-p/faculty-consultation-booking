# Deployment record — Faculty Consultation Booking System (Group 6, ARF)

## 1. Summary

- Web host: Render (Free web service)
- Managed database: TiDB Cloud Starter (MySQL-compatible, free plan, monthly spending limit $0)
- Host approved by instructor: yes, <date and how it was approved, e.g. "approved in class on 2026-12-17">
- Live URL: https://<your-service-name>.onrender.com
- Health check: https://<your-service-name>.onrender.com/health
- Date and time deployed: <date, time (Philippine time)>
- Deployed by: <name>
- Version / commit deployed: <tag v2.0.0 and first 7 letters of the commit, from: git log --oneline -1>

## 2. What was deployed

- App: Node.js 22 (package.json engines: node >= 20), Express, EJS
- Database: TiDB Cloud Starter, MySQL-compatible, instance "faculty-consultation",
  region <Tokyo (ap-northeast-1) / confirm the region in the TiDB dashboard>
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
4. Environment variables added in the Render dashboard (values are not written here):
   - NODE_ENV = production
   - DB_HOST, DB_PORT (4000), DB_USER, DB_PASSWORD, DB_NAME (faculty_consultation_booking)
   - DB_SSL = true (TiDB Cloud Starter requires TLS)
   - SESSION_SECRET = a new random value made with:
     node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
5. Deployed after the main pull request was merged. Deploy result: <Live / Failed, and the date>
   Evidence: docs/evidence/render-env-names.png (names only, values hidden)

### 3.3 First administrator

The system has no default admin, and demo accounts are blocked in production. I created the
admin from my own computer, pointed at TiDB with temporary environment variables:
$env:ADMIN_EMAIL="<admin @cspc.edu.ph email>"
$env:ADMIN_PASSWORD="<strong password, typed by me, not saved anywhere>"
(and the TiDB connection variables)
npm run create-admin
Then I cleared all the temporary variables. Result: <what the command printed>

### 3.4 Smoke test

Ran docs/deployment/smoke-test.md on the live address.
Result: <PASS or FAIL, and the date>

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

- GET /health returns 200 and {"status":"ok"}: <result>
- Anonymous visit to /student redirects to /login: <result>
- A gmail address is refused at login and at registration: <result>
- A test student can register with a @my.cspc.edu.ph address and book a consultation: <result>
- Instructor made by the admin (@cspc.edu.ph) can log in and must change the temporary
  password at the first login: <result>
- Logged-in users stay logged in after the service restarts: <result>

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
   good deploy (rollbacks go back to the most recent previous deploys), or deploy the tag
   <previous tag>.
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
- See README.md, "Known limits".

## 10. Evidence (docs/evidence/)

- tidb-tables.png (SHOW TABLES result on TiDB, no secrets)
- tidb-networking.png (firewall rule, no secrets)
- render-env-names.png (environment variable NAMES only)
- <live-home.png, health-ok.png, smoke-test-1.png ... add after you deploy>
