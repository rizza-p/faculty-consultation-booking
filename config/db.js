// MySQL connection pool. Every setting comes from environment variables, so the same
// code runs on a laptop (XAMPP), in tests, and on a hosting service.
// Either set DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME, or one DATABASE_URL
// like mysql://user:password@host:3306/dbname (many hosts give you this).
require("dotenv").config();
const mysql = require("mysql2/promise");

function readSettings(env = process.env) {
  let host = env.DB_HOST || "localhost";
  let port = Number(env.DB_PORT || 3306);
  let user = env.DB_USER || "root";
  let password = env.DB_PASSWORD || "";
  let database = env.DB_NAME || "faculty_consultation_booking";

  const url = env.DATABASE_URL || env.MYSQL_URL;
  if (url) {
    const u = new URL(url);
    host = u.hostname;
    port = Number(u.port || 3306);
    user = decodeURIComponent(u.username);
    password = decodeURIComponent(u.password);
    database = u.pathname.replace(/^\//, "") || database;
  }

  const useSsl = String(env.DB_SSL || "false").toLowerCase() === "true";
  return {
    host, port, user, password, database,
    // Hosted databases usually need TLS. Set DB_SSL=true. Only set
    // DB_SSL_REJECT_UNAUTHORIZED=false if your host uses its own certificate.
    ssl: useSsl ? { rejectUnauthorized: String(env.DB_SSL_REJECT_UNAUTHORIZED || "true").toLowerCase() !== "false" } : undefined
  };
}

const settings = readSettings();

const pool = mysql.createPool({
  host: settings.host,
  port: settings.port,
  user: settings.user,
  password: settings.password,
  database: settings.database,
  ssl: settings.ssl,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
  charset: "utf8mb4",
  dateStrings: true,        // dates stay as text, so there is no hidden time zone change
  timezone: "+08:00"
});

// Make NOW() inside MySQL use Philippine time on every connection.
pool.pool.on("connection", (conn) => { conn.query("SET time_zone = '+08:00'"); });

pool.settings = settings;
pool.readSettings = readSettings;
module.exports = pool;
