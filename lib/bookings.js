// Shared booking rules, used by the student routes (new booking, reschedule) and the faculty routes.
const { overlaps } = require("../utils");
const { addMinutes, toDb, nowDb } = require("./time");

// Lock the faculty member's row so two students cannot book the same time at the same moment.
// Call inside a transaction.
async function lockFaculty(conn, facultyId) {
  const [rows] = await conn.execute(
    "SELECT id, full_name, department FROM users WHERE id = ? AND role = 'faculty' AND active = 1 FOR UPDATE",
    [facultyId]
  );
  return rows[0] || null;
}

// Is the whole consultation inside one of the faculty member's active availability slots?
async function findSlot(conn, facultyId, startsAt, durationMinutes) {
  const [rows] = await conn.execute(
    `SELECT id, location FROM availability_slots
     WHERE faculty_id = ? AND active = 1 AND starts_at <= ? AND ends_at >= ? LIMIT 1`,
    [facultyId, toDb(startsAt), addMinutes(startsAt, durationMinutes)]
  );
  return rows[0] || null;
}

// Does the time clash with another pending or approved booking of this faculty member?
async function hasConflict(conn, facultyId, startsAt, durationMinutes, excludeId = 0) {
  const [rows] = await conn.execute(
    `SELECT id, starts_at, duration_minutes FROM bookings
     WHERE faculty_id = ? AND status IN ('pending','approved') AND id <> ?
       AND starts_at < DATE_ADD(?, INTERVAL 1 DAY) AND starts_at > DATE_SUB(?, INTERVAL 1 DAY)`,
    [facultyId, excludeId, toDb(startsAt), toDb(startsAt)]
  );
  return rows.some((b) => overlaps(startsAt, durationMinutes, b.starts_at, b.duration_minutes));
}

// Future active availability slots of one faculty member.
async function upcomingSlots(conn, facultyId, limit = 30) {
  const [rows] = await conn.query(
    `SELECT id, starts_at, ends_at, location FROM availability_slots
     WHERE faculty_id = ? AND active = 1 AND ends_at > ? ORDER BY starts_at LIMIT ${Number(limit) | 0}`,
    [facultyId, nowDb()]
  );
  return rows;
}

// Times that are already taken (no names are shown to other students).
async function takenTimes(conn, facultyId, limit = 30) {
  const [rows] = await conn.query(
    `SELECT starts_at, duration_minutes FROM bookings
     WHERE faculty_id = ? AND status IN ('pending','approved') AND starts_at > ?
     ORDER BY starts_at LIMIT ${Number(limit) | 0}`,
    [facultyId, nowDb()]
  );
  return rows;
}

// Escape % and _ so a search text is treated as plain text in a LIKE query.
function likeTerm(q) {
  return "%" + String(q || "").trim().slice(0, 60).replace(/[\\%_]/g, (m) => "\\" + m) + "%";
}

function referenceFor(id) {
  return "FCB-" + String(id).padStart(6, "0");
}

module.exports = { lockFaculty, findSlot, hasConflict, upcomingSlots, takenTimes, likeTerm, referenceFor };
