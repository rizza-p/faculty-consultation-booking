// Creates (or resets) the administrator account. Use this on the live server instead of
// default passwords:
//   ADMIN_EMAIL=admin@cspc.edu.ph ADMIN_PASSWORD='a-long-password' npm run create-admin
require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { classifyEmail, passwordProblems } = require("../lib/validation");

async function main() {
  const c = classifyEmail(process.env.ADMIN_EMAIL || process.argv[2]);
  const password = process.env.ADMIN_PASSWORD || process.argv[3] || "";
  const name = process.env.ADMIN_NAME || "System Administrator";
  if (!c.valid || c.type !== "institutional") throw new Error("ADMIN_EMAIL must end with @cspc.edu.ph");
  const problems = passwordProblems(password);
  if (problems.length) throw new Error(problems.join(" "));

  const hash = await bcrypt.hash(password, 12);
  await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, role, department, active, must_change_password)
     VALUES (?, ?, ?, 'admin', NULL, 1, 0)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', active = 1`,
    [name, c.email, hash]
  );
  console.log("Administrator account is ready: " + c.email);
}

main().then(() => pool.end()).catch((err) => { console.error(err.message); process.exit(1); });
