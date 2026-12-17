const crypto = require("node:crypto");

// A temporary password for accounts created or reset by the administrator.
// It shows once, and the user must change it at the first login.
function temporaryPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const pick = (set) => set[crypto.randomInt(set.length)];
  let out = "";
  for (let i = 0; i < 8; i++) out += pick(letters);
  out += pick(digits) + pick(digits) + pick(digits) + pick(digits);
  return out;
}

module.exports = { temporaryPassword };
