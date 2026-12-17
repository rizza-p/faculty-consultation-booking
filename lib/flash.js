// One-time messages that survive a redirect (for example "Consultation cancelled.").
// Messages are saved in the session and removed the first time a page shows them.
module.exports = function flash(req, res, next) {
  req.flash = (type, message) => {
    if (!req.session) return;
    if (!req.session.flash) req.session.flash = [];
    req.session.flash.push({ type, message });
  };
  res.locals.takeFlashes = () => {
    const list = (req.session && req.session.flash) || [];
    if (list.length) req.session.flash = [];
    return list;
  };
  next();
};
