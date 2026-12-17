const express = require("express");
const pool = require("../config/db");
const { requireLogin } = require("../middleware/auth");
const { paginate } = require("../lib/paginate");

const router = express.Router();
router.use(requireLogin);

router.get("/", async (req, res, next) => {
  try {
    const [[{ total }]] = await pool.execute("SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?", [req.user.id]);
    const pg = paginate(req.query, total, 15);
    const [items] = await pool.query(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ${pg.size} OFFSET ${pg.offset}`, [req.user.id]);
    res.render("notifications", { title: "Notifications", items, pg, query: req.query });
  } catch (err) { next(err); }
});

// Open a notification: mark it read, then go to the page it points to.
router.post("/:id(\\d+)/open", async (req, res, next) => {
  try {
    const [rows] = await pool.execute("SELECT link FROM notifications WHERE id = ? AND user_id = ?", [Number(req.params.id), req.user.id]);
    if (!rows.length) return res.redirect(303, "/notifications");
    await pool.execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [Number(req.params.id), req.user.id]);
    const link = rows[0].link;
    res.redirect(303, link && link.startsWith("/") && !link.startsWith("//") ? link : "/notifications");
  } catch (err) { next(err); }
});

router.post("/read-all", async (req, res, next) => {
  try {
    await pool.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.id]);
    req.flash("success", "All notifications marked as read.");
    res.redirect(303, "/notifications");
  } catch (err) { next(err); }
});

module.exports = router;
