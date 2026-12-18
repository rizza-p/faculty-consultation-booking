// Pure validation functions: no database, no request object.
// Each one returns { valid, errors, value } where value is the cleaned input.
// The routes call these, and the unit tests call them directly.

const {
  DEPARTMENTS, STUDENT_DOMAIN, INSTITUTIONAL_DOMAIN, MODES,
  MIN_DURATION, MAX_DURATION, DURATION_STEP
} = require("./constants");
const { parseLocal, nowMs } = require("./time");

const text = (v) => String(v === undefined || v === null ? "" : v).trim();
const LOCAL_PART = /^[a-z0-9]+([._-][a-z0-9]+)*$/;

// ---- Email rule from the instructor: only two kinds of email are allowed ----
//   1. student:       name@my.cspc.edu.ph
//   2. institutional: name@cspc.edu.ph   (instructors and the administrator)
function classifyEmail(input) {
  const email = text(input).toLowerCase();
  if (!email || email.length > 120) return { valid: false, type: null, email };
  const parts = email.split("@");
  if (parts.length !== 2) return { valid: false, type: null, email };
  const [local, domain] = parts;
  if (!LOCAL_PART.test(local) || local.length > 64) return { valid: false, type: null, email };
  if (domain === STUDENT_DOMAIN) return { valid: true, type: "student", email };
  if (domain === INSTITUTIONAL_DOMAIN) return { valid: true, type: "institutional", email };
  return { valid: false, type: null, email };
}

const EMAIL_MESSAGE =
  `Use your student email (@${STUDENT_DOMAIN}) or your institutional email (@${INSTITUTIONAL_DOMAIN}).`;

function passwordProblems(password) {
  const pw = String(password === undefined || password === null ? "" : password);
  const errors = [];
  if (pw.length < 8) errors.push("Password must be at least 8 characters.");
  if (Buffer.byteLength(pw, "utf8") > 72) errors.push("Password must be at most 72 bytes (bcrypt limit).");
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) errors.push("Password must contain at least one letter and one number.");
  return errors;
}

function validateLogin({ email, password } = {}) {
  const errors = [];
  const c = classifyEmail(email);
  if (!c.valid) errors.push(EMAIL_MESSAGE);
  if (!String(password || "")) errors.push("Enter your password.");
  else if (String(password).length > 200) errors.push("Password is too long.");
  return { valid: errors.length === 0, errors, value: { email: c.email, type: c.type } };
}

function validateRegistration({ fullName, email, password, confirmPassword, department } = {}) {
  const errors = [];
  const name = text(fullName);
  const dept = text(department);
  const c = classifyEmail(email);

  if (name.length < 2 || name.length > 120) errors.push("Full name must be 2 to 120 characters.");
  if (!c.valid) errors.push(EMAIL_MESSAGE);
  else if (c.type !== "student") {
    errors.push("Instructor accounts are created by the administrator. Students register with a @" + STUDENT_DOMAIN + " email.");
  }
  if (!DEPARTMENTS.includes(dept)) errors.push("Choose your college from the list.");
  errors.push(...passwordProblems(password));
  if (String(password || "") !== String(confirmPassword || "")) errors.push("Passwords do not match.");

  return { valid: errors.length === 0, errors, value: { fullName: name, email: c.email, department: dept } };
}

function validateNewInstructor({ fullName, email, department } = {}) {
  const errors = [];
  const name = text(fullName);
  const dept = text(department);
  const c = classifyEmail(email);
  if (name.length < 2 || name.length > 120) errors.push("Full name must be 2 to 120 characters.");
  if (!c.valid || c.type !== "institutional") errors.push("Instructor email must end with @" + INSTITUTIONAL_DOMAIN + ".");
  if (!DEPARTMENTS.includes(dept)) errors.push("Choose a college from the list.");
  return { valid: errors.length === 0, errors, value: { fullName: name, email: c.email, department: dept } };
}

// ---- consultation booking ----
function validDateTime(value, now = nowMs()) {
  const ms = parseLocal(value);
  return Number.isFinite(ms) && ms > now;
}

function validDuration(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_DURATION && n <= MAX_DURATION && n % DURATION_STEP === 0;
}

function validateBooking({ faculty_id, topic, notes, starts_at, duration_minutes, mode } = {}, now = nowMs()) {
  const errors = [];
  const facultyId = Number(faculty_id);
  const t = text(topic);
  const n = text(notes);
  const duration = duration_minutes === undefined || duration_minutes === "" ? 30 : Number(duration_minutes);
  const m = text(mode) || "face_to_face";

  if (!Number.isInteger(facultyId) || facultyId < 1) errors.push("Choose a faculty member.");
  if (t.length < 3 || t.length > 120) errors.push("Topic must be 3 to 120 characters.");
  if (n.length > 1000) errors.push("Notes must be at most 1000 characters.");
  if (!validDateTime(starts_at, now)) errors.push("Choose a date and time in the future.");
  if (!validDuration(duration)) errors.push("Duration must be 15 to 120 minutes, in steps of 15.");
  if (!Object.prototype.hasOwnProperty.call(MODES, m)) errors.push("Choose face-to-face or online.");

  return {
    valid: errors.length === 0, errors,
    value: { faculty_id: facultyId, topic: t, notes: n, starts_at: text(starts_at), duration_minutes: duration, mode: m }
  };
}

function validateReschedule({ starts_at, duration_minutes } = {}, now = nowMs()) {
  const errors = [];
  const duration = duration_minutes === undefined || duration_minutes === "" ? 30 : Number(duration_minutes);
  if (!validDateTime(starts_at, now)) errors.push("Choose a new date and time in the future.");
  if (!validDuration(duration)) errors.push("Duration must be 15 to 120 minutes, in steps of 15.");
  return { valid: errors.length === 0, errors, value: { starts_at: text(starts_at), duration_minutes: duration } };
}

function validateAvailability({ starts_at, ends_at, location, repeat_weeks } = {}, now = nowMs()) {
  const errors = [];
  const start = parseLocal(starts_at);
  const end = parseLocal(ends_at);
  const loc = text(location);
  const repeat = repeat_weeks === undefined || repeat_weeks === "" ? 1 : Number(repeat_weeks);

  if (!Number.isFinite(start) || start <= now) errors.push("Start must be a date and time in the future.");
  if (!Number.isFinite(end)) errors.push("Enter an end time.");
  else if (Number.isFinite(start) && end <= start) errors.push("End time must be later than the start time.");
  else if (Number.isFinite(start) && end - start < MIN_DURATION * 60000) errors.push("A slot must be at least 15 minutes long.");
  else if (Number.isFinite(start) && end - start > 12 * 3600000) errors.push("A slot can be at most 12 hours long.");
  if (loc.length > 120) errors.push("Location must be at most 120 characters.");
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 8) errors.push("Repeat weekly must be from 1 to 8 weeks.");

  return {
    valid: errors.length === 0, errors,
    value: { starts_at: text(starts_at), ends_at: text(ends_at), location: loc, repeat_weeks: repeat }
  };
}

function validateFeedback({ rating, feedback } = {}) {
  const errors = [];
  const r = Number(rating);
  const f = text(feedback);
  if (!Number.isInteger(r) || r < 1 || r > 5) errors.push("Rating must be from 1 to 5.");
  if (f.length > 500) errors.push("Feedback must be at most 500 characters.");
  return { valid: errors.length === 0, errors, value: { rating: r, feedback: f } };
}

function validateResponse({ status, note } = {}) {
  const errors = [];
  const s = text(status);
  const n = text(note);
  if (!["approved", "rejected", "completed"].includes(s)) errors.push("Invalid status.");
  if (n.length > 500) errors.push("Note must be at most 500 characters.");
  if (s === "rejected" && n.length < 3) errors.push("Please give a short reason when you reject a request.");
  return { valid: errors.length === 0, errors, value: { status: s, note: n } };
}

function validatePasswordChange({ current, password, confirm } = {}) {
  const errors = [];
  if (!String(current || "")) errors.push("Enter your current password.");
  errors.push(...passwordProblems(password));
  if (String(password || "") !== String(confirm || "")) errors.push("New passwords do not match.");
  if (current && password && current === password) errors.push("The new password must be different from the current one.");
  return { valid: errors.length === 0, errors };
}

module.exports = {
  classifyEmail, EMAIL_MESSAGE, passwordProblems,
  validateLogin, validateRegistration, validateNewInstructor,
  validDateTime, validDuration, validateBooking, validateReschedule,
  validateAvailability, validateFeedback, validateResponse, validatePasswordChange
};
