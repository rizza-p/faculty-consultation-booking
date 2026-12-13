// The Express app. It does NOT start the server (server.js does), so tests can import it.
require("dotenv").config();
const path = require("node:path");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const pool = require("./config/db");
const time = require("./lib/time");
const { DEPARTMENTS, MODES, STATUSES } = require("./lib/constants");
const { pageLink } = require("./lib/paginate");
const flash = require("./lib/flash");
const csrf = require("./lib/csrf");
const { attachUser, requireLogin, homeFor } = require("./middleware/auth");

const isProd = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test";

if (isProd && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set when NODE_ENV=production.");
}
if (!isProd && !process.env.SESSION_SECRET && !isTest) {
  console.warn("Warning: SESSION_SECRET is not set. Using a development-only secret.");
}

const app = express();

// On a host (Render, Railway, ...) the app sits behind a proxy that handles HTTPS.
if (isProd || process.env.TRUST_PROXY === "true") app.set("trust proxy", 1);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "script-src": ["'self'"],
      "style-src": ["'self'"],
      "img-src": ["'self'", "data:"],
      "form-action": ["'self'"],
      // Plain http on localhost must not be upgraded to https.
      "upgrade-insecure-requests": isProd ? [] : null
    }
  },
  hsts: isProd
}));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public"), { maxAge: isProd ? "7d" : 0 }));

// Health check for the host and for smoke tests. No session, no login needed.
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "error" });
  }
});

// Sessions are kept in MySQL, so users stay logged in after a restart or a new deploy.
// Tests use the default memory store.
let store;
if (!isTest) {
  const MySQLStore = require("express-mysql-session")(session);
  const s = pool.settings;
  store = new MySQLStore({
    host: s.host, port: s.port, user: s.user, password: s.password, database: s.database,
    ssl: s.ssl, createDatabaseTable: true, clearExpired: true,
    expiration: 4 * 60 * 60 * 1000, checkExpirationInterval: 15 * 60 * 1000
  });
}

const cookieSecure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === "true"
  : isProd;

app.use(session({
  store,
  name: "fcbs.sid",
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: cookieSecure, maxAge: 4 * 60 * 60 * 1000 }
}));

app.use(flash);
app.use(attachUser);

// Values every page can use (set before csrf so its error page can render).
app.use((req, res, next) => {
  Object.assign(res.locals, {
    appName: "Faculty Consultation Booking",
    currentPath: req.path,
    fullPath: req.originalUrl,
    fmtDateTime: time.fmtDateTime, fmtDate: time.fmtDate, fmtTime: time.fmtTime, fmtRange: time.fmtRange,
    toInputValue: time.toInputValue,
    minNow: time.toInputValue(time.nowDb()),
    isFuture: (value) => time.parseLocal(value) > time.nowMs(),
    MODES, STATUSES, DEPARTMENTS, pageLink,
    statusLabel: (s) => ({ pending: "Pending", approved: "Approved", rejected: "Declined", cancelled: "Cancelled", completed: "Completed" }[s] || s)
  });
  next();
});

app.use(csrf);

app.get("/", (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  res.render("home", { title: "Book faculty consultations online" });
});

app.use(require("./routes/auth"));
app.use("/student", require("./routes/student"));
app.use("/bookings", require("./routes/bookings"));
app.use("/faculty", require("./routes/faculty"));
app.use("/admin", require("./routes/admin"));
app.use("/profile", require("./routes/profile"));
app.use("/notifications", require("./routes/notifications"));

app.get("/dashboard", requireLogin, (req, res) => res.redirect(homeFor(req.user.role)));

app.use((req, res) => {
  res.status(404).render("error", { title: "Page not found", message: "The page you requested does not exist." });
});

// Errors are logged on the server. The user only sees a friendly message (no stack, no paths).
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).render("error", {
    title: "Something went wrong",
    message: "The request could not be completed. Please try again in a moment."
  });
});

module.exports = app;
