// Writes one line to the audit log. A failure here must never break the request.
const pool = require("../config/db");

async function audit(req, action, targetType = null, targetId = null, details = null, actor = null) {
  try {
    const user = actor || (req && req.user) || null;
    await pool.execute(
      `INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, details, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        user ? user.id : null,
        user ? user.email : null,
        action, targetType, targetId,
        details ? String(details).slice(0, 255) : null,
        req && req.ip ? String(req.ip).slice(0, 45) : null
      ]
    );
  } catch (err) {
    console.error("Audit log failed:", err.code || err.message);
  }
}

module.exports = audit;
