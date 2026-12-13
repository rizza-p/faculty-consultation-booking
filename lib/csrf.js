// CSRF protection. Every page that has a form gets a secret token in a hidden field
// named _csrf. A POST without the right token is refused with 403, so another website
// cannot submit our forms for a logged-in user.
const crypto = require("node:crypto");

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = function csrf(req, res, next) {
  if (!req.session) return next(new Error("Session is not available."));
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  res.locals.csrfToken = req.session.csrfToken;

  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const sent = (req.body && req.body._csrf) || req.get("x-csrf-token") || "";
  if (!sent || !safeEqual(sent, req.session.csrfToken)) {
    return res.status(403).render("error", {
      title: "Form expired",
      message: "Your form expired or was not valid. Go back, reload the page, and try again."
    });
  }
  next();
};
