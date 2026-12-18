// Small helpers kept from the first version of the team app.
const { validDateTime, validDuration } = require("./lib/validation");
const { parseLocal } = require("./lib/time");

// Do two time ranges clash? A starts before B ends, and B starts before A ends.
function overlaps(startA, durationA, startB, durationB) {
  const a1 = parseLocal(startA);
  const a2 = a1 + Number(durationA) * 60000;
  const b1 = parseLocal(startB);
  const b2 = b1 + Number(durationB) * 60000;
  return a1 < b2 && b1 < a2;
}

module.exports = { validDateTime, validDuration, overlaps };
