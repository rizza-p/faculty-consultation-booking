const express = require("express");
const bcrypt = require("bcrypt");
const rateLimit = require("express-rate-limit");
const pool = require("../config/db");
const audit = require("../lib/audit");
const { DEPARTMENTS } = require("../lib/constants");
const { validateLogin, validateRegistration } = require("../lib/validation");
const { requireLogin, homeFor } = require("../middleware/auth");
const { nowDb } = require("../lib/time");

const router = express.Router();

// Used so a wrong email takes about as long to answer as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-1", 12);

// At most 10 failed logins per 15 minutes from one address.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 10),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => process.env.NODE_ENV === "test",
  handler: (req, res) => res.status(429).render("login", {
    title: "Log in", errors: ["Too many login attempts. Please wait 15 minutes and try again."], form: {}
  })
});

router.get("/login", (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  const errors = req.query.reason === "signed-out"
    ? ["Your session ended or your account is no longer active. Please log in again."] : [];
  res.render("login", { title: "Log in", errors, form: {} });
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const result = validateLogin(req.body);
    const form = { email: String(req.body.email || "").trim() };
    if (!result.valid) {
      return res.status(422).render("login", { title: "Log in", errors: result.errors, form });
    }

    const password = String(req.body.password);
    const [rows] = await pool.execute(
      "SELECT id, full_name, email, password_hash, role, active FROM users WHERE email = ? LIMIT 1",
      [result.value.email]
    );
    const user = rows[0];
    const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    if (!user || !passwordOk) {
      // The password is never written to the log, only the email that was tried.
      await audit(req, "login_failed", null, null, "email=" + result.value.email);
      return res.status(401).render("login", { title: "Log in", errors: ["Invalid email or password."], form });
    }
    if (!user.active) {
      await audit(req, "login_blocked", "user", user.id, "inactive account", { id: user.id, email: user.email });
      return res.status(403).render("login", {
        title: "Log in", errors: ["This account is deactivated. Please contact the administrator."], form
      });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = { id: user.id };
      req.session.save(async (err2) => {
        if (err2) return next(err2);
        try {
          await pool.execute("UPDATE users SET last_login_at = ? WHERE id = ?", [nowDb(), user.id]);
          await audit(req, "login", "user", user.id, null, { id: user.id, email: user.email });
        } catch (e) { /* not important enough to stop the login */ }
        res.redirect(303, homeFor(user.role));
      });
    });
  } catch (err) { next(err); }
});

router.get("/register", (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  res.render("register", { title: "Create a student account", errors: [], form: {}, departments: DEPARTMENTS });
});

router.post("/register", async (req, res, next) => {
  try {
    const result = validateRegistration(req.body);
    if (!result.valid) {
      return res.status(422).render("register", {
        title: "Create a student account", errors: result.errors,
        form: { fullName: result.value.fullName, email: String(req.body.email || "").trim(), department: result.value.department },
        departments: DEPARTMENTS
      });
    }
    const { fullName, email, department } = result.value;
    const hash = await bcrypt.hash(String(req.body.password), 12);
    try {
      // The role is always "student". The form has no role field.
      const [ins] = await pool.execute(
        "INSERT INTO users (full_name, email, password_hash, role, department) VALUES (?, ?, ?, 'student', ?)",
        [fullName, email, hash, department]
      );
      await audit(req, "register", "user", ins.insertId, null, { id: ins.insertId, email });
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") {
        return res.status(422).render("register", {
          title: "Create a student account", errors: ["An account with that email address already exists."],
          form: { fullName, email, department }, departments: DEPARTMENTS
        });
      }
      throw err;
    }
    req.flash("success", "Your account has been created. You can log in now.");
    res.redirect(303, "/login");
  } catch (err) { next(err); }
});

// Logout is a POST (with a CSRF token), so another website cannot log a user out with an image tag.
router.post("/logout", requireLogin, async (req, res, next) => {
  try {
    await audit(req, "logout", "user", req.user.id);
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie("fcbs.sid");
      res.redirect(303, "/login");
    });
  } catch (err) { next(err); }
});

module.exports = router;
