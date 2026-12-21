# TURNOVER NOTE — Faculty Consultation Booking System
Written 2026-12-19, by Rizza Pabelonia (Group 6, ARF)

## 1. Accounts
Who holds each account, and how to transfer it. (No passwords are written here.)
- **Render (live site):** held by Rizza Pabelonia. To transfer: invite the new owner in Render (Workspace settings, Members), make them owner, then the old owner leaves. Or the new group creates its own service from the same repository.
- **TiDB Cloud (database):** held by Rizza Pabelonia. To transfer: invite the new owner in the TiDB Cloud organization settings and give the Organization Owner role. Or create a new TiDB instance and run `npm run db:init`.
- **GitHub repository `rizza-p/faculty-consultation-booking`:** owner Rizza Pabelonia; team members Axl Rama Doctolero (merges pull requests) and Francis Jay Tagum (reviews). To transfer: Repository Settings, Collaborators, or Transfer ownership.
- **Domain:** none. The site uses the free address `faculty-consultation-booking.onrender.com`.
- **Admin account of the system:** created with `npm run create-admin`. The password is held only by the person who made it. To make another admin, see section 3.

## 2. Secrets
Every secret lives only in the Render environment settings. None is in the repository.
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `SESSION_SECRET`, `NODE_ENV`, `NODE_VERSION`.
- **Rotate the database password:** TiDB Cloud, open the cluster, Connect, Reset password. Copy the new password. In Render, Environment, edit `DB_PASSWORD`, Save and deploy. Open `/health` and run the smoke test.
- **Rotate `SESSION_SECRET`:** run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. In Render, Environment, edit `SESSION_SECRET`, Save and deploy. All users are logged out once.
- **If a secret reached GitHub:** rotate it first (steps above), tell the group, then remove it from the history with `git filter-repo`. Deleting the file in a new commit is not enough.

## 3. When it fails
Check in this order:
1. Render status page and the service status in the dashboard (green "Live"?). After 15 minutes without visitors the free server sleeps, and the first page can take about a minute.
2. App logs (Render, service, Logs). Look at the first red line.
3. `https://faculty-consultation-booking.onrender.com/health` (should show `{"status":"ok"}`).
4. Database connection: TiDB Cloud dashboard (instance Active?), then the `DB_*` names in Render.
Common errors: `insecure transport` means `DB_SSL` is not `true`; `ER_ACCESS_DENIED_ERROR` means a wrong `DB_USER` or `DB_PASSWORD`; `ECONNREFUSED` or `ETIMEDOUT` means a wrong host or port or the database is stopped.
Rollback: Render, Events/Deploys, redeploy the previous good deploy. Never run `db:reset` (it is blocked in production).
To make another admin: from a computer, set the temporary TiDB variables and `ADMIN_EMAIL` / `ADMIN_PASSWORD`, run `npm run create-admin`, then clear the variables.

## 4. Backups
- Command (from a computer with the MySQL client): `mysqldump -h <host> -P 4000 -u <user> -p --ssl-mode=REQUIRED faculty_consultation_booking > backup.sql`. The host and user are in the TiDB Connect dialog.
- Where backups are kept: on the maintainer's own computer, outside the repository. Never commit a backup.
- TiDB Starter may also offer its own backups in the dashboard (check the plan).
- Last restore test: not done yet. Do one before the system is used for real: restore a backup into an empty database and run the smoke test.

## 5. Known issues
See the README, section "Known issues".

## 6. Next steps
1. Add email sending, so forgotten passwords can be reset without the administrator.
2. Send reminders before a consultation starts.
3. Upgrade the test tool (`vitest`) to remove the dev-only audit warnings, then run `npm test` again.
