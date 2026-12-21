# Database schema

Database: MySQL-compatible (TiDB Cloud Starter in production, MariaDB/MySQL locally).
Create or update the tables: `npm run db:init` (safe: it never drops data).
`npm run db:reset` drops everything and is refused when `NODE_ENV=production`.
The `sessions` table is created by the session store the first time the app runs.

| Table.column | Type | Purpose | Required | Retention |
| --- | --- | --- | --- | --- |
| users.id | INT UNSIGNED, auto | Account number (primary key) | Yes | Until account deletion |
| users.full_name | VARCHAR(120) | Name shown on pages and in notices | Yes | Until account deletion |
| users.email | VARCHAR(120), unique | Login identity. Only `@my.cspc.edu.ph` or `@cspc.edu.ph` (CHECK rule) | Yes | Until account deletion |
| users.password_hash | VARCHAR(255) | bcrypt hash of the password (never the password) | Yes | Until account deletion |
| users.role | ENUM(student, faculty, admin) | Decides which pages the user can open | Yes | Until account deletion |
| users.department | VARCHAR(120) | College; students see instructors of their own college | No | Until account deletion |
| users.office_location | VARCHAR(120) | Instructor office, shown to students | No | Until account deletion |
| users.active | TINYINT(1) | 0 = deactivated, cannot log in | Yes | Until account deletion |
| users.must_change_password | TINYINT(1) | 1 = must set a new password at next login | Yes | Until account deletion |
| users.last_login_at | DATETIME | Last successful login | No | Until account deletion |
| availability_slots.faculty_id | INT UNSIGNED, FK users | Instructor who owns the open hours | Yes | Until the instructor is deleted |
| availability_slots.starts_at / ends_at | DATETIME | Start and end of the open hours (Philippine time) | Yes | Kept for history |
| availability_slots.location | VARCHAR(120) | Place of the consultation | No | Kept for history |
| availability_slots.active | TINYINT(1) | 0 = turned off, students cannot book it | Yes | Kept for history |
| bookings.reference_no | VARCHAR(20), unique | Reference shown to the student | No | Kept for the school year |
| bookings.student_id / faculty_id | INT UNSIGNED, FK users | Who asked and who answers | Yes | Kept for the school year |
| bookings.topic | VARCHAR(120) | What the student wants to discuss (3 to 120 characters) | Yes | Kept for the school year |
| bookings.notes | VARCHAR(1000) | Extra details from the student | No | Kept for the school year |
| bookings.starts_at | DATETIME | Start of the consultation (Philippine time) | Yes | Kept for the school year |
| bookings.duration_minutes | SMALLINT UNSIGNED | Length in minutes | Yes | Kept for the school year |
| bookings.mode | ENUM(face_to_face, online) | How the consultation happens | Yes | Kept for the school year |
| bookings.status | ENUM(pending, approved, rejected, cancelled, completed) | Where the request stands | Yes | Kept for the school year |
| bookings.faculty_response | VARCHAR(500) | Instructor's reason when declining, or a note | No | Kept for the school year |
| bookings.rating / feedback | TINYINT (1 to 5) / VARCHAR(500) | Student's rating after completion | No | Kept for the school year |
| notifications.user_id | INT UNSIGNED, FK users | Who receives the notice | Yes | Until read, then 90 days |
| notifications.message / link / is_read | VARCHAR(255) / VARCHAR(255) / TINYINT(1) | Notice text, page it opens, read flag | Yes / No / Yes | Until read, then 90 days |
| audit_logs.actor_id / actor_email | INT UNSIGNED / VARCHAR(120) | Who did the action | No | Kept for the school year |
| audit_logs.action / target_type / target_id / details | VARCHAR | What was done and to which record | Yes / No / No / No | Kept for the school year |
| audit_logs.ip | VARCHAR(45) | Address the action came from | No | Kept for the school year |
| sessions.session_id / expires / data | VARCHAR / INT / TEXT | Login sessions (made by the session store) | Yes | Until expiry (4 hours) |

Relations: one user (instructor) has many availability slots. One student has many bookings and one instructor has many bookings.
Retention periods are the group's proposal for this course project; change them if the school sets a rule.
