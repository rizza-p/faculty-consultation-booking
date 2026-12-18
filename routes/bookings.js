// Student side: request, list, view, cancel, reschedule and rate consultations.
const express = require("express");
const pool = require("../config/db");
const { requireRole } = require("../middleware/auth");
const { STATUSES } = require("../lib/constants");
const { paginate } = require("../lib/paginate");
const notify = require("../lib/notify");
const audit = require("../lib/audit");
const { toDb, nowDb } = require("../lib/time");
const {
  validateBooking, validateReschedule, validateFeedback
} = require("../lib/validation");
const {
  lockFaculty, findSlot, hasConflict, upcomingSlots, takenTimes, likeTerm, referenceFor
} = require("../lib/bookings");

const router = express.Router();
router.use(requireRole("student"));

const notFound = (res) => res.status(404).render("error", {
  title: "Not found", message: "We could not find that consultation."
});

// Faculty the student may book: active, same college.
async function bookableFaculty(conn, department) {
  const [rows] = await conn.execute(
    `SELECT id, full_name, office_location FROM users
     WHERE role = 'faculty' AND active = 1 AND department = ? ORDER BY full_name`, [department]);
  return rows;
}

async function renderNew(req, res, status, errors, form) {
  const faculty = await bookableFaculty(pool, req.user.department);
  const selected = faculty.find((f) => f.id === Number(form.faculty_id)) || null;
  const slots = selected ? await upcomingSlots(pool, selected.id) : [];
  const taken = selected ? await takenTimes(pool, selected.id) : [];
  res.status(status).render("bookings/new", { title: "Book a consultation", faculty, selected, slots, taken, errors, form });
}

// ---- My consultations (list with filter, search and pages) ----
router.get("/", async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : "";
    const q = String(req.query.q || "").trim().slice(0, 60);
    const params = [req.user.id];
    let where = "b.student_id = ?";
    if (status) { where += " AND b.status = ?"; params.push(status); }
    if (q) {
      where += " AND (b.topic LIKE ? OR f.full_name LIKE ? OR b.reference_no LIKE ?)";
      const t = likeTerm(q); params.push(t, t, t);
    }
    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM bookings b JOIN users f ON f.id = b.faculty_id WHERE ${where}`, params);
    const pg = paginate(req.query, total);
    const [bookings] = await pool.query(
      `SELECT b.*, f.full_name AS faculty_name FROM bookings b JOIN users f ON f.id = b.faculty_id
       WHERE ${where} ORDER BY b.starts_at DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, params);
    res.render("bookings/list", { title: "My consultations", bookings, status, q, pg, query: req.query });
  } catch (err) { next(err); }
});

// ---- Booking form ----
router.get("/new", async (req, res, next) => {
  try {
    await renderNew(req, res, 200, [], { faculty_id: req.query.faculty || "", mode: "face_to_face", duration_minutes: 30 });
  } catch (err) { next(err); }
});

// JSON list of a faculty member's open times (same college only).
router.get("/faculty/:id/availability", async (req, res, next) => {
  try {
    const facultyId = Number(req.params.id);
    if (!Number.isInteger(facultyId) || facultyId < 1) return res.status(400).json({ error: "Invalid faculty member." });
    const [ok] = await pool.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'faculty' AND active = 1 AND department = ?",
      [facultyId, req.user.department]);
    if (!ok.length) return res.status(404).json({ error: "Faculty member not found." });
    res.json({ availability: await upcomingSlots(pool, facultyId), taken: await takenTimes(pool, facultyId) });
  } catch (err) { next(err); }
});

// ---- Create a request ----
router.post("/", async (req, res, next) => {
  const v = validateBooking(req.body);
  if (!v.valid) {
    try { return await renderNew(req, res, 422, v.errors, req.body); } catch (err) { return next(err); }
  }
  const b = v.value;
  const conn = await pool.getConnection();
  let problem = null, problemStatus = 422, createdId = null, facultyName = "";
  try {
    await conn.beginTransaction();
    const faculty = await lockFaculty(conn, b.faculty_id);
    if (!faculty || faculty.department !== req.user.department) {
      problem = "You can only book faculty members from your own college.";
    } else if (!(await findSlot(conn, faculty.id, b.starts_at, b.duration_minutes))) {
      problem = "The selected time is outside the faculty member's published availability.";
    } else if (await hasConflict(conn, faculty.id, b.starts_at, b.duration_minutes)) {
      problem = "That time conflicts with another pending or approved consultation.";
      problemStatus = 409;
    } else {
      facultyName = faculty.full_name;
      const [ins] = await conn.execute(
        `INSERT INTO bookings (student_id, faculty_id, topic, notes, starts_at, duration_minutes, mode, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [req.user.id, faculty.id, b.topic, b.notes || null, toDb(b.starts_at), b.duration_minutes, b.mode]);
      createdId = ins.insertId;
      await conn.execute("UPDATE bookings SET reference_no = ? WHERE id = ?", [referenceFor(createdId), createdId]);
    }
    if (problem) await conn.rollback(); else await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    conn.release();
    return next(err);
  }
  conn.release();

  try {
    if (problem) return await renderNew(req, res, problemStatus, [problem], req.body);
    await notify(b.faculty_id, `New consultation request ${referenceFor(createdId)} from ${req.user.fullName}.`, "/faculty/requests/" + createdId);
    req.flash("success", `Request ${referenceFor(createdId)} sent to ${facultyName}. It is pending approval.`);
    res.redirect(303, "/bookings/" + createdId);
  } catch (err) { next(err); }
});

// ---- One consultation (only the owner can open it; anyone else gets 404) ----
router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT b.*, f.full_name AS faculty_name, f.email AS faculty_email, f.office_location
       FROM bookings b JOIN users f ON f.id = b.faculty_id WHERE b.id = ? AND b.student_id = ?`,
      [Number(req.params.id), req.user.id]);
    if (!rows.length) return notFound(res);
    res.render("bookings/detail", { title: "Consultation " + (rows[0].reference_no || ""), booking: rows[0], errors: [] });
  } catch (err) { next(err); }
});

// ---- Cancel (owner only, before it starts) ----
router.post("/:id(\\d+)/cancel", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.execute(
      "SELECT id, faculty_id, reference_no FROM bookings WHERE id = ? AND student_id = ?", [id, req.user.id]);
    if (!rows.length) return notFound(res);
    const [result] = await pool.execute(
      `UPDATE bookings SET status = 'cancelled'
       WHERE id = ? AND student_id = ? AND status IN ('pending','approved') AND starts_at > ?`,
      [id, req.user.id, nowDb()]);
    if (result.affectedRows) {
      await notify(rows[0].faculty_id, `${req.user.fullName} cancelled consultation ${rows[0].reference_no}.`, "/faculty/requests/" + id);
      req.flash("success", "Consultation cancelled.");
    } else {
      req.flash("error", "This consultation cannot be cancelled.");
    }
    res.redirect(303, "/bookings/" + id);
  } catch (err) { next(err); }
});

// ---- Reschedule (goes back to pending so the faculty member answers again) ----
router.post("/:id(\\d+)/reschedule", async (req, res, next) => {
  const id = Number(req.params.id);
  const conn = await pool.getConnection();
  let message = null, ok = false, facultyId = null, ref = "";
  try {
    const v = validateReschedule(req.body);
    const [owned] = await conn.execute(
      `SELECT * FROM bookings WHERE id = ? AND student_id = ? AND status IN ('pending','approved') AND starts_at > ?`,
      [id, req.user.id, nowDb()]);
    if (!owned.length) {
      message = "Cannot reschedule this consultation. Check its status.";
    } else if (!v.valid) {
      message = v.errors.join(" ");
    } else {
      facultyId = owned[0].faculty_id; ref = owned[0].reference_no;
      await conn.beginTransaction();
      const faculty = await lockFaculty(conn, facultyId);
      const { starts_at, duration_minutes } = v.value;
      if (!faculty) message = "This faculty member is no longer available.";
      else if (!(await findSlot(conn, facultyId, starts_at, duration_minutes))) message = "The new time is outside the faculty member's published availability.";
      else if (await hasConflict(conn, facultyId, starts_at, duration_minutes, id)) message = "The new time conflicts with another consultation.";
      else {
        await conn.execute(
          `UPDATE bookings SET starts_at = ?, duration_minutes = ?, status = 'pending', faculty_response = NULL, responded_at = NULL
           WHERE id = ? AND student_id = ?`,
          [toDb(starts_at), duration_minutes, id, req.user.id]);
        ok = true;
      }
      if (ok) await conn.commit(); else await conn.rollback();
    }
  } catch (err) {
    await conn.rollback().catch(() => {});
    conn.release();
    return next(err);
  }
  conn.release();
  try {
    if (ok) {
      await notify(facultyId, `${req.user.fullName} asked to reschedule consultation ${ref}. Please review.`, "/faculty/requests/" + id);
      req.flash("success", "New time sent. The consultation is pending approval again.");
    } else {
      req.flash("error", message);
    }
    res.redirect(303, "/bookings/" + id);
  } catch (err) { next(err); }
});

// ---- Rate a completed consultation (once) ----
router.post("/:id(\\d+)/feedback", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const v = validateFeedback(req.body);
    if (!v.valid) {
      req.flash("error", v.errors.join(" "));
      return res.redirect(303, "/bookings/" + id);
    }
    const [result] = await pool.execute(
      `UPDATE bookings SET rating = ?, feedback = ?
       WHERE id = ? AND student_id = ? AND status = 'completed' AND rating IS NULL`,
      [v.value.rating, v.value.feedback || null, id, req.user.id]);
    if (result.affectedRows) {
      await audit(req, "feedback", "booking", id, "rating=" + v.value.rating);
      req.flash("success", "Thank you for your feedback.");
    } else {
      req.flash("error", "You can only rate a completed consultation once.");
    }
    res.redirect(303, "/bookings/" + id);
  } catch (err) { next(err); }
});

module.exports = router;
