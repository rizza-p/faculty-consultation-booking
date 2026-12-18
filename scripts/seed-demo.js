// Adds DEMO accounts and sample consultations, so every page has something to show.
// For your laptop and for the showcase only. It refuses to run on a live server
// (NODE_ENV=production) unless ALLOW_DEMO_SEED=true. Invented data only.
//   npm run seed
require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { applySchema } = require("./init-db");
const { formatDb, nowMs } = require("../lib/time");
const { referenceFor } = require("../lib/bookings");

const DEPT = "College of Computer Studies";
const DAY = 86400000;

const ACCOUNTS = [
  ["System Administrator", "admin@cspc.edu.ph",     "Admin123!",   "admin",   null],
  ["Prof. Elena Navarro",  "faculty1@cspc.edu.ph",  "Faculty123!", "faculty", DEPT],
  ["Prof. Ramon Dizon",    "faculty2@cspc.edu.ph",  "Faculty123!", "faculty", DEPT],
  ["Ana Reyes",            "student1@my.cspc.edu.ph", "Student123!", "student", DEPT],
  ["Marco Villanueva",     "student2@my.cspc.edu.ph", "Student123!", "student", DEPT],
  ["Jun Ocampo",           "student3@my.cspc.edu.ph", "Student123!", "student", DEPT]
];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("Demo accounts are not created when NODE_ENV=production. Use npm run create-admin instead.");
  }
  await applySchema({ quiet: true });

  const ids = {};
  for (const [name, email, password, role, dept] of ACCOUNTS) {
    const [found] = await pool.execute("SELECT id FROM users WHERE email = ?", [email]);
    if (found.length) { ids[email] = found[0].id; continue; }
    const [ins] = await pool.execute(
      "INSERT INTO users (full_name, email, password_hash, role, department, office_location) VALUES (?, ?, ?, ?, ?, ?)",
      [name, email, await bcrypt.hash(password, 12), role, dept, role === "faculty" ? "CCS Faculty Room" : null]);
    ids[email] = ins.insertId;
  }

  const [[have]] = await pool.execute("SELECT COUNT(*) AS c FROM bookings");
  if (have.c === 0) {
    const f1 = ids["faculty1@cspc.edu.ph"], f2 = ids["faculty2@cspc.edu.ph"];
    const s1 = ids["student1@my.cspc.edu.ph"], s2 = ids["student2@my.cspc.edu.ph"], s3 = ids["student3@my.cspc.edu.ph"];

    // Availability for the next days (13:00 to 17:00).
    const base = new Date(nowMs() + 8 * 3600000); base.setUTCHours(0, 0, 0, 0);
    const day0 = base.getTime() - 8 * 3600000;               // midnight today, Philippine time
    for (const fid of [f1, f2]) {
      for (let d = 1; d <= 7; d++) {
        const start = day0 + d * DAY + 13 * 3600000;
        await pool.execute(
          "INSERT INTO availability_slots (faculty_id, starts_at, ends_at, location, active) VALUES (?, ?, ?, 'CCS Faculty Room', 1)",
          [fid, formatDb(start), formatDb(start + 4 * 3600000)]);
      }
    }

    const rows = [
      // student, faculty, topic, notes, start, minutes, mode, status, response, rating, feedback
      [s1, f1, "Capstone title defense advice", "Need feedback on my topic.", day0 + 2 * DAY + 13.5 * 3600000, 30, "face_to_face", "approved", "See you at the faculty room.", null, null],
      [s1, f2, "Database design question", "ERD review.", day0 + 3 * DAY + 14 * 3600000, 45, "online", "pending", null, null, null],
      [s2, f1, "Project requirements clarification", null, day0 + 4 * DAY + 15 * 3600000, 30, "face_to_face", "pending", null, null, null],
      [s1, f1, "Grade inquiry", null, day0 - 3 * DAY + 14 * 3600000, 15, "face_to_face", "completed", "Thanks for coming.", 5, "Very helpful and kind."],
      [s2, f2, "Thesis proposal review", null, day0 - 5 * DAY + 13 * 3600000, 60, "online", "completed", null, 4, "Clear advice."],
      [s3, f1, "Late submission request", null, day0 - 2 * DAY + 16 * 3600000, 15, "face_to_face", "rejected", "Please email me first.", null, null],
      [s3, f2, "Schedule conflict", null, day0 + 5 * DAY + 13 * 3600000, 30, "online", "cancelled", null, null, null]
    ];
    for (const r of rows) {
      const [ins] = await pool.execute(
        `INSERT INTO bookings (student_id, faculty_id, topic, notes, starts_at, duration_minutes, mode, status, faculty_response, rating, feedback)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r[0], r[1], r[2], r[3], formatDb(r[4]), r[5], r[6], r[7], r[8], r[9], r[10]]);
      await pool.execute("UPDATE bookings SET reference_no = ? WHERE id = ?", [referenceFor(ins.insertId), ins.insertId]);
    }
    await pool.execute(
      "INSERT INTO notifications (user_id, message, link) VALUES (?, 'Your consultation was approved by Prof. Elena Navarro.', '/bookings/1')", [s1]);
  }

  console.log("Demo data is ready. Demo logins (invented accounts, for local use only):");
  ACCOUNTS.forEach(([, email, password]) => console.log(`  ${email}   ${password}`));
}

main().then(() => pool.end()).catch((err) => { console.error(err.message); process.exit(1); });
