// Administrator side: overview, users, all bookings, CSV export, reports, audit log.
const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { requireRole } = require("../middleware/auth");
const { STATUSES, DEPARTMENTS } = require("../lib/constants");
const { paginate } = require("../lib/paginate");
const { likeTerm } = require("../lib/bookings");
const { temporaryPassword } = require("../lib/password");
const { validateNewInstructor } = require("../lib/validation");
const { fmtDateTime, nowDb } = require("../lib/time");
const notify = require("../lib/notify");
const audit = require("../lib/audit");

const router = express.Router();
router.use(requireRole("admin"));

// ---- Overview ----
router.get("/", async (req, res, next) => {
  try {
    const [[counts]] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'student' AND active = 1) AS students,
        (SELECT COUNT(*) FROM users WHERE role = 'faculty' AND active = 1) AS faculty,
        (SELECT COUNT(*) FROM bookings) AS total_bookings,
        (SELECT COUNT(*) FROM bookings WHERE status = 'pending') AS pending_bookings`);
    const [byStatus] = await pool.query("SELECT status, COUNT(*) AS c FROM bookings GROUP BY status");
    const [recent] = await pool.query(
      `SELECT b.id, b.reference_no, b.topic, b.status, b.starts_at, s.full_name AS student_name, f.full_name AS faculty_name
       FROM bookings b JOIN users s ON s.id = b.student_id JOIN users f ON f.id = b.faculty_id
       ORDER BY b.id DESC LIMIT 8`);
    const [events] = await pool.query(
      "SELECT action, actor_email, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 6");
    const stats = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    byStatus.forEach((r) => { stats[r.status] = r.c; });
    res.render("admin/dashboard", { title: "Admin dashboard", counts, stats, recent, events });
  } catch (err) { next(err); }
});

// ---- Users ----
router.get("/users", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 60);
    const role = ["student", "faculty", "admin"].includes(req.query.role) ? req.query.role : "";
    const state = ["active", "inactive"].includes(req.query.state) ? req.query.state : "";
    const params = [];
    let where = "1 = 1";
    if (q) { where += " AND (full_name LIKE ? OR email LIKE ?)"; const t = likeTerm(q); params.push(t, t); }
    if (role) { where += " AND role = ?"; params.push(role); }
    if (state) { where += " AND active = ?"; params.push(state === "active" ? 1 : 0); }
    const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM users WHERE ${where}`, params);
    const pg = paginate(req.query, total);
    const [users] = await pool.query(
      `SELECT id, full_name, email, role, department, active, last_login_at, created_at FROM users
       WHERE ${where} ORDER BY role, full_name LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
    res.render("admin/users", { title: "Users", users, q, role, state, pg, query: req.query, departments: DEPARTMENTS, errors: [], form: {} });
  } catch (err) { next(err); }
});

// Add an instructor. The password is made by the server, shown once, and must be changed at first login.
router.post("/users", async (req, res, next) => {
  try {
    const v = validateNewInstructor(req.body);
    const rerender = async (status, errors) => {
      const [users] = await pool.query(
        "SELECT id, full_name, email, role, department, active, last_login_at, created_at FROM users ORDER BY role, full_name LIMIT 10");
      const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM users");
      return res.status(status).render("admin/users", {
        title: "Users", users, q: "", role: "", state: "", pg: paginate({}, total), query: {},
        departments: DEPARTMENTS, errors, form: req.body
      });
    };
    if (!v.valid) return await rerender(422, v.errors);

    const temp = temporaryPassword();
    const hash = await bcrypt.hash(temp, 12);
    try {
      const [ins] = await pool.execute(
        `INSERT INTO users (full_name, email, password_hash, role, department, must_change_password)
         VALUES (?, ?, ?, 'faculty', ?, 1)`, [v.value.fullName, v.value.email, hash, v.value.department]);
      await audit(req, "instructor_created", "user", ins.insertId, v.value.email);
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") return await rerender(409, ["An account with that email already exists."]);
      throw err;
    }
    req.flash("success", `Instructor account created for ${v.value.email}. Temporary password: ${temp}  (shown once; they must change it at first login).`);
    res.redirect(303, "/admin/users");
  } catch (err) { next(err); }
});

router.post("/users/:id(\\d+)/toggle", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      req.flash("error", "You cannot deactivate your own account.");
      return res.redirect(303, "/admin/users");
    }
    const [rows] = await pool.execute("SELECT id, role, active, email FROM users WHERE id = ?", [id]);
    if (!rows.length) { req.flash("error", "User not found."); return res.redirect(303, "/admin/users"); }
    const u = rows[0];
    const nowActive = u.active ? 0 : 1;
    await pool.execute("UPDATE users SET active = ? WHERE id = ?", [nowActive, id]);

    let cancelled = 0;
    if (!nowActive && u.role === "faculty") {
      // A deactivated instructor cannot hold consultations: cancel the future ones and tell the students.
      const [open] = await pool.execute(
        "SELECT id, student_id, reference_no FROM bookings WHERE faculty_id = ? AND status IN ('pending','approved') AND starts_at > ?",
        [id, nowDb()]);
      for (const b of open) {
        await pool.execute("UPDATE bookings SET status = 'cancelled', faculty_response = ? WHERE id = ?",
          ["The instructor account was deactivated.", b.id]);
        await notify(b.student_id, `Consultation ${b.reference_no} was cancelled because the instructor account was deactivated.`, "/bookings/" + b.id);
        cancelled++;
      }
    }
    await audit(req, nowActive ? "user_activated" : "user_deactivated", "user", id, u.email + (cancelled ? `; ${cancelled} booking(s) cancelled` : ""));
    req.flash("success", `Account ${nowActive ? "activated" : "deactivated"}.` + (cancelled ? ` ${cancelled} upcoming consultation(s) cancelled.` : ""));
    res.redirect(303, "/admin/users");
  } catch (err) { next(err); }
});

router.post("/users/:id(\\d+)/reset-password", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.execute("SELECT id, role, email FROM users WHERE id = ?", [id]);
    if (!rows.length || id === req.user.id || rows[0].role === "admin") {
      req.flash("error", "You can reset passwords for students and instructors only.");
      return res.redirect(303, "/admin/users");
    }
    const temp = temporaryPassword();
    await pool.execute("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?", [await bcrypt.hash(temp, 12), id]);
    await audit(req, "password_reset", "user", id, rows[0].email);
    req.flash("success", `Temporary password for ${rows[0].email}: ${temp}  (shown once; they must change it at next login).`);
    res.redirect(303, "/admin/users");
  } catch (err) { next(err); }
});

// ---- All bookings, with filters ----
async function bookingFilter(query) {
  const status = STATUSES.includes(query.status) ? query.status : "";
  const q = String(query.q || "").trim().slice(0, 60);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from || "") ? query.from : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to || "") ? query.to : "";
  const params = [];
  let where = "1 = 1";
  if (status) { where += " AND b.status = ?"; params.push(status); }
  if (q) {
    where += " AND (b.topic LIKE ? OR s.full_name LIKE ? OR f.full_name LIKE ? OR b.reference_no LIKE ?)";
    const t = likeTerm(q); params.push(t, t, t, t);
  }
  if (from) { where += " AND b.starts_at >= ?"; params.push(from + " 00:00:00"); }
  if (to) { where += " AND b.starts_at <= ?"; params.push(to + " 23:59:59"); }
  return { status, q, from, to, where, params };
}

router.get("/bookings", async (req, res, next) => {
  try {
    const f = await bookingFilter(req.query);
    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM bookings b JOIN users s ON s.id = b.student_id JOIN users f ON f.id = b.faculty_id WHERE ${f.where}`, f.params);
    const pg = paginate(req.query, total);
    const [bookings] = await pool.query(
      `SELECT b.*, s.full_name AS student_name, f.full_name AS faculty_name
       FROM bookings b JOIN users s ON s.id = b.student_id JOIN users f ON f.id = b.faculty_id
       WHERE ${f.where} ORDER BY b.id DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, f.params);
    res.render("admin/bookings", { title: "All bookings", bookings, f, pg, query: req.query });
  } catch (err) { next(err); }
});

// CSV that opens correctly in Excel (UTF-8 with BOM, so ñ is not garbled).
// Cells that start with = + - @ get a leading quote so Excel does not run them as formulas.
const csvCell = (v) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

router.get("/bookings/export.csv", async (req, res, next) => {
  try {
    const f = await bookingFilter(req.query);
    const [rows] = await pool.query(
      `SELECT b.reference_no, b.status, b.topic, b.starts_at, b.duration_minutes, b.mode,
              s.full_name AS student_name, s.email AS student_email, f.full_name AS faculty_name, b.rating, b.created_at
       FROM bookings b JOIN users s ON s.id = b.student_id JOIN users f ON f.id = b.faculty_id
       WHERE ${f.where} ORDER BY b.id DESC LIMIT 5000`, f.params);
    const header = ["Reference", "Status", "Topic", "Starts", "Minutes", "Mode", "Student", "Student email", "Faculty", "Rating", "Created"];
    const lines = [header.map(csvCell).join(",")];
    rows.forEach((r) => lines.push([r.reference_no, r.status, r.topic, r.starts_at, r.duration_minutes, r.mode,
      r.student_name, r.student_email, r.faculty_name, r.rating, r.created_at].map(csvCell).join(",")));
    await audit(req, "export_csv", "booking", null, rows.length + " rows");
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", 'attachment; filename="consultations.csv"');
    res.send("﻿" + lines.join("\r\n"));
  } catch (err) { next(err); }
});

// ---- Reports ----
router.get("/reports", async (req, res, next) => {
  try {
    const [byStatus] = await pool.query("SELECT status, COUNT(*) AS c FROM bookings GROUP BY status");
    const [byDept] = await pool.query(
      `SELECT f.department, COUNT(*) AS total, SUM(b.status = 'completed') AS completed
       FROM bookings b JOIN users f ON f.id = b.faculty_id GROUP BY f.department ORDER BY total DESC`);
    const [topFaculty] = await pool.query(
      `SELECT f.full_name, COUNT(*) AS total, SUM(b.status = 'completed') AS completed, ROUND(AVG(b.rating), 1) AS avg_rating
       FROM bookings b JOIN users f ON f.id = b.faculty_id GROUP BY f.id, f.full_name ORDER BY total DESC LIMIT 10`);
    const [daily] = await pool.query(
      `SELECT DATE(created_at) AS day, COUNT(*) AS c FROM bookings
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) GROUP BY DATE(created_at) ORDER BY day`);
    const [[ratings]] = await pool.query("SELECT ROUND(AVG(rating), 2) AS avg, COUNT(rating) AS n FROM bookings WHERE rating IS NOT NULL");
    const stats = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    byStatus.forEach((r) => { stats[r.status] = r.c; });
    const total = Object.values(stats).reduce((a, b) => a + b, 0);
    res.render("admin/reports", { title: "Reports", stats, total, byDept, topFaculty, daily, ratings });
  } catch (err) { next(err); }
});

// ---- Audit log ----
router.get("/audit", async (req, res, next) => {
  try {
    const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs");
    const pg = paginate(req.query, total, 20);
    const [logs] = await pool.query(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT ${pg.size} OFFSET ${pg.offset}`);
    res.render("admin/audit", { title: "Audit log", logs, pg, query: req.query });
  } catch (err) { next(err); }
});

module.exports = router;
