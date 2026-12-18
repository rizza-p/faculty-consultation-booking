// In-app notifications (the bell in the top bar).
const pool = require("../config/db");

async function notify(userId, message, link = null, conn = pool) {
  try {
    await conn.execute(
      "INSERT INTO notifications (user_id, message, link) VALUES (?, ?, ?)",
      [userId, String(message).slice(0, 255), link]
    );
  } catch (err) {
    console.error("Notification failed:", err.code || err.message);
  }
}

module.exports = notify;
