// My profile and change password (all roles).
const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { requireLogin, homeFor } = require("../middleware/auth");
const { DEPARTMENTS } = require("../lib/constants");
const { validatePasswordChange } = require("../lib/validation");
const audit = require("../lib/audit");

const router = express.Router();
router.use(requireLogin);

router.get("/", (req, res) => {
  res.render("profile", { title: "My profile", errors: [], departments: DEPARTMENTS, form: {} });
});

router.post("/", async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    const office = String(req.body.officeLocation || "").trim();
    const department = String(req.body.department || "").trim();
    const errors = [];
    if (fullName.length < 2 || fullName.length > 120) errors.push("Full name must be 2 to 120 characters.");
    if (req.user.role !== "admin" && !DEPARTMENTS.includes(department)) errors.push("Choose your college from the list.");
    if (office.length > 120) errors.push("Office location must be at most 120 characters.");
    if (errors.length) {
      return res.status(422).render("profile", { title: "My profile", errors, departments: DEPARTMENTS, form: req.body });
    }
    await pool.execute(
      "UPDATE users SET full_name = ?, department = ?, office_location = ? WHERE id = ?",
      [fullName, req.user.role === "admin" ? null : department, req.user.role === "faculty" ? (office || null) : null, req.user.id]);
    await audit(req, "profile_updated", "user", req.user.id);
    req.flash("success", "Profile saved.");
    res.redirect(303, "/profile");
  } catch (err) { next(err); }
});

router.get("/password", (req, res) => {
  res.render("password", { title: "Change password", errors: [], forced: !!req.user.mustChangePassword });
});

router.post("/password", async (req, res, next) => {
  try {
    const v = validatePasswordChange({ current: req.body.current, password: req.body.password, confirm: req.body.confirm });
    const forced = !!req.user.mustChangePassword;
    if (!v.valid) return res.status(422).render("password", { title: "Change password", errors: v.errors, forced });

    const [rows] = await pool.execute("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
    if (!rows.length || !(await bcrypt.compare(String(req.body.current), rows[0].password_hash))) {
      await audit(req, "password_change_failed", "user", req.user.id);
      return res.status(422).render("password", { title: "Change password", errors: ["Your current password is not correct."], forced });
    }
    await pool.execute(
      "UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?",
      [await bcrypt.hash(String(req.body.password), 12), req.user.id]);
    await audit(req, "password_changed", "user", req.user.id);

    const role = req.user.role, id = req.user.id;
    // New session ID after a password change.
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = { id };
      req.session.flash = [{ type: "success", message: "Password changed." }];
      req.session.save((err2) => (err2 ? next(err2) : res.redirect(303, homeFor(role))));
    });
  } catch (err) { next(err); }
});

module.exports = router;
