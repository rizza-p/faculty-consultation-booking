# Round 2 critique of Group 8's live system (Faculty Consultation System)

- **System tested:** https://faculty-consultation-system-cobk.onrender.com
- **Tested by:** Rizza Pabelonia, Axl Doctolero, Francis Tagum (Group 6)
- **Date / time spent:** 2026-12-22 / about 30 minutes
- **Test accounts:** invented accounts only (g6_test_faculty, g6_test_studentA, g6_test_studentB, and one more student account). No real student data was used or seen.

We thank Group 8 for the work. This critique is about the system, not the people.

## What works well
- All SQL queries use placeholders; a `' OR 1=1 --` login attempt was blocked before it could even reach the app (confirmed in C5).
- Admin pages are correctly protected: a faculty account could not open `/admin/dashboard` and received a clean 403 Forbidden (confirmed in C6).
- The site is deployed with its own web application firewall in front of it.

## Findings

### C7. Register as faculty yourself — Critical (code ref IN-02)
- **Steps:** registered a new account at `/register`, chose Account Role: Faculty, used an invented Faculty Employee ID, name, department, and institutional email, with no approval step shown.
- **Result:** the account was created immediately and could log in right away as faculty, with no admin approval needed. The new account had a full faculty dashboard, including Manage Schedule, Appointments, and Configure Office Hours.
- **Screenshot:** `round2-C7-register-form.png`, `round2-C7-login-success.png`, `round2-C7-faculty-dashboard.png`, `round2-C7-faculty-pages.png`
- **Violates:** role assignment should be set by an admin, not chosen by the user at sign-up.
- **Severity:** Critical
- **Recommendation:** remove the role choice from the registration form. New accounts should always be created as Student; an admin promotes an account to Faculty afterward.

### C2. Submit a form without a CSRF token — Major (code ref IN-08)
- **Steps:** logged in as the faculty test account, opened "Manage Schedule," and viewed the page source for the "Add New Availability Slot" and "Update Office Details" forms.
- **Result:** neither form contains a hidden CSRF token field. Only the visible data fields are present.
- **Screenshot:** `round2-C2-no-csrf-field.png`
- **Violates:** Cross-Site Request Forgery (CSRF) protection (OWASP A01). A form saved outside the site, or a link from another page, could submit these actions on a logged-in user's behalf without their knowledge.
- **Severity:** Major
- **Recommendation:** add a per-session CSRF token as a hidden field in every POST form, and check it on the server before applying the change.

### C3. Very long input
**a) Number field (Max Student Capacity, limit 1–10)**
- **Steps:** typed `99999` into Max Student Capacity.
- **Result:** the browser blocked submission ("Value must be less than or equal to 10"). This only proves the browser-side limit works; whether the server itself checks the range was not tested, since a request bypassing the browser was not sent.
- **Screenshot:** `round2-C3a-number-blocked.png`
- **Severity:** Low / Informational
- **Recommendation:** confirm the server also checks this range, since browser validation alone can be bypassed.

**b) Text field (Office / Cubicle Location) — Major (code ref IN-07)**
- **Steps:** entered a short repeated phrase (about 60 characters) and saved successfully. Then pasted the same phrase repeated dozens of times (well over a thousand characters) and clicked "Update Office Details."
- **Result:** the short version saved normally. The long version returned a plain, unstyled page reading only "Failed to update office profile.", with no site header or styling, at the direct URL `/faculty/profile/update` — a sign of a raw server error rather than a handled validation message.
- **Screenshot:** `round2-C3b-short-saved.png`, `round2-C3b-long-error.png`
- **Violates:** input validation and error handling. The field has no visible maximum length, and a failure is shown as a raw error page instead of a clear message.
- **Severity:** Major
- **Recommendation:** add a maximum length to this field, check it on the server before saving, and show a normal page with a friendly message if the save fails.

### C4. `<script>` in a text box — tested with a safe marker
- **Steps:** cleared "Office / Cubicle Location" and entered `<b>test</b>` (a harmless marker, not a real script), then saved.
- **Result:** the field displays the literal text `<b>test</b>`, with the angle brackets visible — it was not run as HTML in this box.
- **Screenshot:** `round2-C4-tag-not-run.png`
- **Severity:** none here — Protected, for this specific field and view.
- **Note:** this only tests how the field displays back to the same faculty account that typed it. We could not test whether this value is shown unsafely to a student viewing this faculty's booking page, because our test student accounts could not log in (see C8). Based on the code, this risk may still exist elsewhere (`views/faculty/book.ejs`).

### C5. `' OR 1=1 --` at login — Protected
- **Steps:** entered `' OR 1=1 --` as the username on the login page, with any password, and clicked Sign In.
- **Result:** the request never reached the login page. It was blocked by Render's web application firewall with a 403 Forbidden page before the app's own code could process it.
- **Screenshot:** `round2-C5-waf-block.png`
- **Severity:** none — Protected. (Note: this confirms the hosting platform blocked the attempt; from our code reading, their own queries also use parameter placeholders, which is a separate, genuine positive.)

### C6. Open admin links as a normal user — Protected
- **Steps:** logged in as the faculty test account, then typed `/admin/dashboard` directly into the address bar.
- **Result:** 403 Forbidden: "You do not have permission to view this resource."
- **Screenshot:** `round2-C6-admin-blocked.png`
- **Severity:** none — Protected. Role-based access correctly blocks a faculty account from admin pages.

### C8. New student accounts cannot log in — Critical (additional finding, not in the original six attack types)
- **Steps:** registered two new Student accounts at `/register` with fresh institutional emails, usernames, and passwords (copied, not retyped, to rule out typing errors). Both showed "Account registered successfully." Immediately tried `/login` with the same credentials (pasted, not retyped) for each.
- **Result:** both attempts returned "Invalid username or password." A Faculty test account registered the same way, at the same time, logged in without any problem.
- **Screenshot:** `round2-C8-student-login-fail.png`
- **Violates:** a core requirement — registered users must be able to log in. This blocks every student from using the system at all, and it also prevented us from completing the student-side parts of C1 and C4 (see notes above).
- **Severity:** Critical
- **Recommendation:** check how the password is hashed and compared for the Student role specifically, since Faculty registration works correctly through the same form and the same flow.

## Summary table
| ID | Title | Severity | Result |
| --- | --- | --- | --- |
| C7 | Register as faculty yourself | Critical | Confirmed |
| C2 | Form without CSRF token | Major | Confirmed |
| C3a | Long number input | Low / Informational | Partially tested (browser-only) |
| C3b | Long text input | Major | Confirmed |
| C4 | Script in text box | None | Protected (own view); student view not tested |
| C5 | SQL injection at login | None | Protected |
| C6 | Admin link as normal user | None | Protected |
| C8 | Student accounts cannot log in | Critical | Confirmed |

## Clean-up request
Please delete the test accounts created by Group 6 (faculty and student test accounts with "test" in the username/email) and any consultation or schedule entries made during this testing.
