const express = require("express");
const pool = require("../config/db");
const { requireRole } = require("../middleware/auth");
const { likeTerm } = require("../lib/bookings");
const { nowDb } = require("../lib/time");

const router = express.Router();
router.use(requireRole("student"));

// Student home: summary, next consultation, latest notifications.
router.get("/", async (req, res, next) => {
  try {
    const uid = req.user.id;
    const [counts] = await pool.execute(
      "SELECT status, COUNT(*) AS c FROM bookings WHERE student_id = ? GROUP BY status", [uid]);
    const stats = { pending: 0, approved: 0, rejected: 0, cancelled: 0, completed: 0 };
    counts.forEach((r) => { stats[r.status] = r.c; });

    const [upcoming] = await pool.execute(
      `SELECT b.id, b.reference_no, b.topic, b.starts_at, b.duration_minutes, b.mode, u.full_name AS faculty_name
       FROM bookings b JOIN users u ON u.id = b.faculty_id
       WHERE b.student_id = ? AND b.status = 'approved' AND b.starts_at > ?
       ORDER BY b.starts_at LIMIT 3`, [uid, nowDb()]);
    const [waiting] = await pool.execute(
      `SELECT b.id, b.reference_no, b.topic, b.starts_at, u.full_name AS faculty_name
       FROM bookings b JOIN users u ON u.id = b.faculty_id
       WHERE b.student_id = ? AND b.status = 'pending' AND b.starts_at > ?
       ORDER BY b.starts_at LIMIT 5`, [uid, nowDb()]);
    const [notes] = await pool.execute(
      "SELECT id, message, link, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 5", [uid]);
    const [[toRate]] = await pool.execute(
      "SELECT COUNT(*) AS c FROM bookings WHERE student_id = ? AND status = 'completed' AND rating IS NULL", [uid]);

    res.render("student/dashboard", { title: "Student dashboard", stats, upcoming, waiting, notes, toRate: toRate.c });
  } catch (err) { next(err); }
});

// Faculty directory: only faculty from the student's own college.
router.get("/faculty", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 60);
    const params = [req.user.department];
    let where = "f.role = 'faculty' AND f.active = 1 AND f.department = ?";
    if (q) { where += " AND f.full_name LIKE ?"; params.push(likeTerm(q)); }

    const [faculty] = await pool.execute(
      `SELECT f.id, f.full_name, f.email, f.office_location,
              (SELECT ROUND(AVG(rating), 1) FROM bookings WHERE faculty_id = f.id AND rating IS NOT NULL) AS avg_rating,
              (SELECT COUNT(*) FROM bookings WHERE faculty_id = f.id AND rating IS NOT NULL) AS rating_count
       FROM users f WHERE ${where} ORDER BY f.full_name`, params);

    if (faculty.length) {
      const ids = faculty.map((f) => f.id);
      const [slots] = await pool.query(
        `SELECT faculty_id, starts_at, ends_at, location FROM availability_slots
         WHERE faculty_id IN (?) AND active = 1 AND ends_at > ? ORDER BY starts_at`, [ids, nowDb()]);
      faculty.forEach((f) => { f.slots = slots.filter((s) => s.faculty_id === f.id).slice(0, 3); });
    }
    res.render("student/faculty", { title: "Find faculty", faculty, q });
  } catch (err) { next(err); }
});

module.exports = router;
