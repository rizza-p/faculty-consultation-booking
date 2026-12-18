# Turnover note (for the next maintainer)
- **Where things are:** code on GitHub; live site on the host; database on the managed DB service.
- **Who has access:** list names/roles here (never passwords).
- **Daily/rare tasks:** add instructors (Admin → Users); reset passwords (Admin → Users); export CSV (Admin → Bookings); read the audit log.
- **If the site is down:** check `/health`; check host logs; check the database is up; check env vars; redeploy last good commit.
- **If a secret leaks:** change DB password and SESSION_SECRET at the host, redeploy, and remove the secret from git history.
- **Known limits:** see README. **Next steps:** email sending for password reset, reminders before consultations.
