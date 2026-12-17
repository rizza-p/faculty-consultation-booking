// Runs once before `npm test`. Rebuilds the TEST database from db/schema.sql and inserts
// the accounts and records the tests expect. Invented data only.
const bcrypt = require("bcrypt");
const mysql = require("mysql2/promise");

module.exports = async function setup() {
  const name = process.env.DB_NAME || "";
  if (!name.endsWith("_test")) {
    throw new Error("Refusing to reset '" + name + "'. Tests must use a database whose name ends with _test.");
  }
  const { applySchema } = require("../../scripts/init-db");
  await applySchema({ reset: true, quiet: true });

  const { formatDb, nowMs } = require("../../lib/time");
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: name
  });
  const hash = await bcrypt.hash("test-password-1", 10);
  const CCS = "College of Computer Studies";
  const CEA = "College of Engineering and Architecture";

  await conn.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, department, active) VALUES
      (1, 's1@my.cspc.edu.ph',       ?, 'Ana Reyes',        'student', ?, 1),
      (2, 's2@my.cspc.edu.ph',       ?, 'Marco Villanueva', 'student', ?, 1),
      (3, 'prof1@cspc.edu.ph',       ?, 'Liza Bautista',    'faculty', ?, 1),
      (4, 's3@my.cspc.edu.ph',       ?, 'Jun Ocampo',       'student', ?, 1),
      (5, 'admin1@cspc.edu.ph',      ?, 'Admin One',        'admin',   NULL, 1),
      (6, 'prof2@cspc.edu.ph',       ?, 'Carlo Mendoza',    'faculty', ?, 1),
      (7, 'inactive@my.cspc.edu.ph', ?, 'Inactive Student', 'student', ?, 0)`,
    [hash, CCS, hash, CCS, hash, CCS, hash, CCS, hash, hash, CEA, hash, CCS]);

  // Philippine-time helper: midnight today + n days + h hours
  const dayStart = (() => { const d = new Date(nowMs() + 8 * 3600000); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 8 * 3600000; })();
  const at = (days, hours) => formatDb(dayStart + days * 86400000 + hours * 3600000);

  // Prof 1 is open tomorrow 13:00-17:00 and the day after 13:00-17:00.
  await conn.query(
    `INSERT INTO availability_slots (id, faculty_id, starts_at, ends_at, location, active) VALUES
      (1, 3, ?, ?, 'CCS Faculty Room', 1),
      (2, 3, ?, ?, 'CCS Faculty Room', 1)`,
    [at(1, 13), at(1, 17), at(2, 13), at(2, 17)]);

  // id 7 belongs to student 1, id 12 to student 2 (the cross-account test uses these).
  await conn.query(
    `INSERT INTO bookings (id, reference_no, student_id, faculty_id, topic, starts_at, duration_minutes, mode, status) VALUES
      (7,  'FCB-000007', 1, 3, 'scholarship application', ?, 30, 'face_to_face', 'pending'),
      (12, 'FCB-000012', 2, 3, 'transfer advice',         ?, 30, 'online',       'approved'),
      (20, 'FCB-000020', 1, 3, 'old grade question',      ?, 30, 'face_to_face', 'completed'),
      (21, 'FCB-000021', 2, 3, 'past approved visit',     ?, 30, 'face_to_face', 'approved')`,
    [at(2, 14), at(2, 15), at(-3, 14), at(-1, 14)]);

  await conn.end();
};
