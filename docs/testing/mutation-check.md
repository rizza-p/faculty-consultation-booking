# Mutation check
A "mutation" is a small deliberate bug. If the tests still pass, the tests are not protecting that rule. Each mutation was made, the suite run, then the code restored. After restoring: 152 of 152 pass.

| ID | Change made | File | Expected | Result (real run) | Tests that failed |
|---|---|---|---|---|---|
| M1 | Topic minimum changed from 3 to 1 (`t.length < 3` → `< 1`) | `lib/validation.js` | Boundary tests fail | **Caught** — 3 failed | "topic of 2 characters (below minimum)"; "rejects a too-short topic with 422…"; "a valid request redirects with 303…" |
| M2 | Ownership `AND b.student_id = ?` changed to `OR` in the booking detail query | `routes/bookings.js` | Cross-account test fails | **Caught** — 2 failed | "student s2 cannot read booking 7…"; "a <script> topic is stored but shown as plain text" |
| M3 | `router.use(requireRole("admin"))` removed | `routes/admin.js` | Role tests fail | **Caught** — 4 failed | anonymous `/admin`, anonymous `/admin/users`, "student is refused the admin…", "faculty member is refused…" |

No mutation survived, so no new test was needed.
