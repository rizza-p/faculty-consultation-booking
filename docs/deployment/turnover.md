# Turnover note (for the next maintainer)

- **Where things are:**
  - Code: GitHub, https://github.com/rizza-p/faculty-consultation-booking (branch `main`)
  - Live site: Render (Free web service), https://faculty-consultation-booking.onrender.com
  - Database: TiDB Cloud Starter, instance "faculty-consultation", region Singapore
  - Details of how it was deployed: `docs/deployment/deployment-record.md`
- **Who has access (names and roles only, never passwords):**
  - Rizza Pabelonia: owner of the Render and TiDB Cloud accounts, deployed the system, created the first admin
  - Axl Rama Doctolero: team member, merges pull requests on GitHub
  - Francis Jay Tagum: team member, reviews pull requests on GitHub
  - To give someone access, the owner invites them in Render and TiDB, or shares the settings privately.
- **Daily/rare tasks:**
  - Add instructors: Admin → Users → Add instructor (the temporary password is shown once).
  - Reset passwords: Admin → Users.
  - Export CSV: Admin → Bookings → Export CSV.
  - Read the audit log: Admin → Audit log.
  - Make another admin: from a computer, with the temporary TiDB variables set, run `npm run create-admin`, then clear the variables.
- **Updating the live site:** merge a pull request into `main`. Render redeploys by itself (Auto-Deploy: On Commit). Then run `docs/deployment/smoke-test.md`.
- **If the site is down:**
  1. Open `/health`. Wait up to a minute, because the free server sleeps when idle.
  2. Check the Render logs (service → Logs).
  3. Check the TiDB instance is Active in the TiDB dashboard.
  4. Check the environment variable names in Render (see the deployment record, section 3.2).
  5. Redeploy the last good deploy (Render → Events/Deploys).
- **If a secret leaks:** reset the database password in TiDB and update `DB_PASSWORD` in Render, make a new `SESSION_SECRET` in Render, redeploy, and remove the secret from git history. Tell the instructor.
- **Known limits:** see README ("Known limits"). The free host sleeps after 15 minutes without visits.
- **Next steps:** email sending for password reset, reminders before consultations, upgrading the test tool (`vitest`) to fix dev-only audit warnings.
