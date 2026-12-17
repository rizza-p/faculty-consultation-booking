// Login and role checks. They run on the SERVER for every request, so typing a URL
// in the address bar cannot get around them.
const pool = require("../config/db");

// Runs on every request. If someone is logged in, it reloads their account from the
// database. This means a deactivated account, or a changed role, takes effect at once.
async function attachUser(req, res, next) {
  req.user = null;
  res.locals.currentUser = null;
  res.locals.unreadCount = 0;
  try {
    const sessionUser = req.session && req.session.user;
    if (!sessionUser) return next();

    const [rows] = await pool.execute(
      `SELECT id, full_name, email, role, department, office_location, active, must_change_password
       FROM users WHERE id = ? LIMIT 1`,
      [sessionUser.id]
    );
    const u = rows[0];
    if (!u || !u.active) {
      return req.session.regenerate(() => res.redirect("/login?reason=signed-out"));
    }
    req.user = {
      id: u.id, fullName: u.full_name, email: u.email, role: u.role,
      department: u.department, officeLocation: u.office_location,
      mustChangePassword: !!u.must_change_password
    };
    res.locals.currentUser = req.user;

    const [[n]] = await pool.execute(
      "SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0",
      [u.id]
    );
    res.locals.unreadCount = n.c;
    next();
  } catch (err) { next(err); }
}

function requireLogin(req, res, next) {
  if (!req.user) {
    req.flash("error", "Please log in to continue.");
    return res.redirect("/login");
  }
  // A new or reset account must choose its own password first.
  if (req.user.mustChangePassword &&
      !["/profile/password", "/logout"].includes(req.originalUrl.split("?")[0])) {
    return res.redirect("/profile/password?forced=1");
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    requireLogin(req, res, (err) => {
      if (err) return next(err);
      if (!roles.includes(req.user.role)) {
        return res.status(403).render("error", {
          title: "Access denied",
          message: "You do not have permission to open this page."
        });
      }
      next();
    });
  };
}

function homeFor(role) {
  return role === "student" ? "/student" : role === "faculty" ? "/faculty" : "/admin";
}

module.exports = { attachUser, requireLogin, requireRole, homeFor };
