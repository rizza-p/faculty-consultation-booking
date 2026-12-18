// Faculty (instructor) side: dashboard, availability, and answering requests.
const express = require("express");
const pool = require("../config/db");
const { requireRole } = require("../middleware/auth");
const { STATUSES } = require("../lib/constants");
const { paginate } = require("../lib/paginate");
const notify = require("../lib/notify");
const audit = require("../lib/audit");
const { likeTerm } = require("../lib/bookings");
const { toDb, parseLocal, formatDb, nowDb } = require("../lib/time");
const { validateAvailability, validateResponse } = require("../lib/validation");

const router = express.Router();
router.use(requireRole("faculty"));

const notFound = (res) => res.status(404).render("error", {
  title: "Not found", message: "We could not find that request."
});

// ---- Dashboard ----
router.get("/", async (req, res, next) => {
  try {
    const uid = req.user.id;
    const [counts] = await pool.execute(
      "SELECT status, COUNT(*) AS c FROM bookings WHERE faculty_id = ? GROUP BY status", [uid]);
    const stats = { pending: 0, approved: 0, rejected: 0, cancelled: 0, completed: 0 };
    counts.forEach((r) => { stats[r.status] = r.c; });

    const [pending] = await pool.execute(
      `SELECT b.id, b.reference_no, b.topic, b.starts_at, b.duration_minutes, s.full_name AS student_name
       FROM bookings b JOIN users s ON s.id = b.student_id
       WHERE b.faculty_id = ? AND b.status = 'pending' AND b.starts_at > ? ORDER BY b.starts_at LIMIT 5`,
      [uid, nowDb()]);
    const [upcoming] = await pool.execute(
      `SELECT b.id, b.reference_no, b.topic, b.starts_at, b.duration_minutes, b.mode, s.full_name AS student_name
       FROM bookings b JOIN users s ON s.id = b.student_id
       WHERE b.faculty_id = ? AND b.status = 'approved' AND b.starts_at > ? ORDER BY b.starts_at LIMIT 5`,
      [uid, nowDb()]);
    const [[rating]] = await pool.execute(
      "SELECT ROUND(AVG(rating), 1) AS avg, COUNT(rating) AS n FROM bookings WHERE faculty_id = ? AND rating IS NOT NULL", [uid]);
    const [[slots]] = await pool.execute(
      "SELECT COUNT(*) AS c FROM availability_slots WHERE faculty_id = ? AND active = 1 AND ends_at > ?", [uid, nowDb()]);
    const [[overdue]] = await pool.execute(
      "SELECT COUNT(*) AS c FROM bookings WHERE faculty_id = ? AND status = 'approved' AND starts_at < ?", [uid, nowDb()]);

    res.render("faculty/dashboard", {
      title: "Faculty dashboard", stats, pending, upcoming, rating, openSlots: slots.c, overdue: overdue.c
    });
  } catch (err) { next(err); }
});

// ---- Availability ----
async function loadSlots(facultyId) {
  const [rows] = await pool.execute(
    `SELECT a.*,
       (SELECT COUNT(*) FROM bookings b WHERE b.faculty_id = a.faculty_id AND b.status IN ('pending','approved')
          AND b.starts_at >= a.starts_at AND b.starts_at < a.ends_at) AS booked
     FROM availability_slots a WHERE a.faculty_id = ? ORDER BY a.starts_at DESC LIMIT 100`, [facultyId]);
  return rows;
}

router.get("/availability", async (req, res, next) => {
  try {
    res.render("faculty/availability", { title: "My availability", slots: await loadSlots(req.user.id), errors: [], form: {} });
  } catch (err) { next(err); }
});

router.post("/availability", async (req, res, next) => {
  try {
    const v = validateAvailability(req.body);
    if (!v.valid) {
      return res.status(422).render("faculty/availability", {
        title: "My availability", slots: await loadSlots(req.user.id), errors: v.errors, form: req.body
      });
    }
    const { starts_at, ends_at, location, repeat_weeks } = v.value;
    const loc = location || req.user.officeLocation || null;
    const startMs = parseLocal(starts_at);
    const endMs = parseLocal(ends_at);
    let created = 0, skipped = 0;

    for (let week = 0; week < repeat_weeks; week++) {
      const s = formatDb(startMs + week * 7 * 86400000);
      const e = formatDb(endMs + week * 7 * 86400000);
      const [clash] = await pool.execute(
        `SELECT id FROM availability_slots WHERE faculty_id = ? AND active = 1 AND starts_at < ? AND ends_at > ? LIMIT 1`,
        [req.user.id, e, s]);
      if (clash.length) { skipped++; continue; }
      await pool.execute(
        "INSERT INTO availability_slots (faculty_id, starts_at, ends_at, location, active) VALUES (?, ?, ?, ?, 1)",
        [req.user.id, s, e, loc]);
      created++;
    }
    if (!created) {
      return res.status(409).render("faculty/availability", {
        title: "My availability", slots: await loadSlots(req.user.id),
        errors: ["That time overlaps a slot you already published."], form: req.body
      });
    }
    await audit(req, "availability_added", "slot", null, `${created} slot(s)`);
    req.flash("success", `${created} availability slot${created > 1 ? "s" : ""} published.` +
      (skipped ? ` ${skipped} week${skipped > 1 ? "s were" : " was"} skipped because of an overlap.` : ""));
    res.redirect(303, "/faculty/availability");
  } catch (err) { next(err); }
});

router.post("/availability/:id(\\d+)/toggle", async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      "UPDATE availability_slots SET active = IF(active = 1, 0, 1) WHERE id = ? AND faculty_id = ?",
      [Number(req.params.id), req.user.id]);
    req.flash(result.affectedRows ? "success" : "error",
      result.affectedRows ? "Availability updated." : "Availability slot not found.");
    res.redirect(303, "/faculty/availability");
  } catch (err) { next(err); }
});

router.post("/availability/:id(\\d+)/delete", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.execute("SELECT * FROM availability_slots WHERE id = ? AND faculty_id = ?", [id, req.user.id]);
    if (!rows.length) { req.flash("error", "Availability slot not found."); return res.redirect(303, "/faculty/availability"); }
    const [[busy]] = await pool.execute(
      `SELECT COUNT(*) AS c FROM bookings WHERE faculty_id = ? AND status IN ('pending','approved')
       AND starts_at >= ? AND starts_at < ?`, [req.user.id, rows[0].starts_at, rows[0].ends_at]);
    if (busy.c) {
      req.flash("error", "This slot still has pending or approved consultations. Answer or cancel them first, or turn the slot off.");
    } else {
      await pool.execute("DELETE FROM availability_slots WHERE id = ? AND faculty_id = ?", [id, req.user.id]);
      req.flash("success", "Availability slot deleted.");
    }
    res.redirect(303, "/faculty/availability");
  } catch (err) { next(err); }
});

// ---- Requests (list, view, answer) ----
router.get("/requests", async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : "";
    const q = String(req.query.q || "").trim().slice(0, 60);
    const params = [req.user.id];
    let where = "b.faculty_id = ?";
    if (status) { where += " AND b.status = ?"; params.push(status); }
    if (q) {
      where += " AND (b.topic LIKE ? OR s.full_name LIKE ? OR b.reference_no LIKE ?)";
      const t = likeTerm(q); params.push(t, t, t);
    }
    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM bookings b JOIN users s ON s.id = b.student_id WHERE ${where}`, params);
    const pg = paginate(req.query, total);
    const [bookings] = await pool.query(
      `SELECT b.*, s.full_name AS student_name FROM bookings b JOIN users s ON s.id = b.student_id
       WHERE ${where} ORDER BY b.status = 'pending' DESC, b.starts_at DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
    res.render("faculty/requests", { title: "Consultation requests", bookings, status, q, pg, query: req.query });
  } catch (err) { next(err); }
});

router.get("/requests/:id(\\d+)", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT b.*, s.full_name AS student_name, s.email AS student_email, s.department AS student_department
       FROM bookings b JOIN users s ON s.id = b.student_id WHERE b.id = ? AND b.faculty_id = ?`,
      [Number(req.params.id), req.user.id]);
    if (!rows.length) return notFound(res);
    res.render("faculty/request-detail", { title: "Request " + (rows[0].reference_no || ""), booking: rows[0] });
  } catch (err) { next(err); }
});

router.post("/requests/:id(\\d+)/status", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const v = validateResponse(req.body);
    const [rows] = await pool.execute(
      "SELECT id, student_id, reference_no FROM bookings WHERE id = ? AND faculty_id = ?", [id, req.user.id]);
    if (!rows.length) return notFound(res);
    if (!v.valid) {
      req.flash("error", v.errors.join(" "));
      return res.redirect(303, "/faculty/requests/" + id);
    }
    const { status, note } = v.value;
    // The SQL itself enforces the allowed moves and that the booking belongs to this faculty member:
    //   pending -> approved or rejected (an approval needs a future start time)
    //   approved -> completed (only after the start time)
    const now = nowDb();
    const [result] = await pool.execute(
      `UPDATE bookings SET status = ?, faculty_response = ?, responded_at = ?
       WHERE id = ? AND faculty_id = ? AND (
         (status = 'pending' AND ? IN ('approved','rejected') AND (? <> 'approved' OR starts_at > ?)) OR
         (status = 'approved' AND ? = 'completed' AND starts_at < ?))`,
      [status, note || null, now, id, req.user.id, status, status, now, status, now]);
    if (result.affectedRows) {
      const words = { approved: "approved", rejected: "declined", completed: "marked completed" }[status];
      await notify(rows[0].student_id, `Your consultation ${rows[0].reference_no} was ${words} by ${req.user.fullName}.`, "/bookings/" + id);
      req.flash("success", `Request ${rows[0].reference_no} ${words}.`);
    } else {
      req.flash("error", "This request cannot be changed to that status.");
    }
    res.redirect(303, "/faculty/requests/" + id);
  } catch (err) { next(err); }
});

module.exports = router;
