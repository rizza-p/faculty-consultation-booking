// Creates the database tables from db/schema.sql.
//   npm run db:init    safe: skips the DROP lines, never deletes data
//   npm run db:reset   deletes all tables first (refused when NODE_ENV=production)
require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");
const pool = require("../config/db");

async function applySchema({ reset = false, quiet = false } = {}) {
  if (reset && process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset the database while NODE_ENV=production.");
  }
  let sql = fs.readFileSync(path.join(__dirname, "../db/schema.sql"), "utf8");
  if (!reset) sql = sql.split("\n").filter((line) => !/^\s*DROP\s+TABLE/i.test(line)).join("\n");

  const s = pool.settings;
  // Create the database if it does not exist yet (works on XAMPP). Hosted databases already
  // exist and may not allow this, so a failure here is ignored.
  try {
    const first = await mysql.createConnection({ host: s.host, port: s.port, user: s.user, password: s.password, ssl: s.ssl });
    await first.query("CREATE DATABASE IF NOT EXISTS `" + String(s.database).replace(/`/g, "") + "` CHARACTER SET utf8mb4");
    await first.end();
  } catch (e) { /* ignore */ }
  const conn = await mysql.createConnection({
    host: s.host, port: s.port, user: s.user, password: s.password, database: s.database,
    ssl: s.ssl, multipleStatements: true
  });
  try {
    await conn.query(sql);
  } finally {
    await conn.end();
  }
  if (!quiet) console.log(reset ? "Database reset and tables created." : "Database tables are ready.");
}

if (require.main === module) {
  applySchema({ reset: process.argv.includes("--reset") })
    .then(() => pool.end())
    .catch((err) => { console.error(err.message); process.exit(1); });
}

module.exports = { applySchema };
