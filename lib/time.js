// All times in this system are Philippine time (UTC+8).
// Dates are stored in MySQL as DATETIME text like "2026-12-14 13:30:00" (no time zone).
// These helpers read and write that text the same way on any server, even if the
// hosting server runs in UTC. This avoids the "8 hours behind" problem.

const OFFSET_MIN = 8 * 60;
const DB_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n, w = 2) => String(n).padStart(w, "0");

// "2026-12-14T13:30" or "2026-12-14 13:30:00" -> milliseconds, or NaN if not a real date
function parseLocal(value) {
  const m = DB_RE.exec(String(value || "").trim());
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || (s || 0) > 59) return NaN;
  const ms = Date.UTC(y, mo - 1, d, h, mi, s || 0) - OFFSET_MIN * 60000;
  // reject dates like Feb 31 (they roll over into the next month)
  const back = new Date(ms + OFFSET_MIN * 60000);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN;
  return ms;
}

// milliseconds -> "YYYY-MM-DD HH:mm:ss" in Philippine time
function formatDb(ms) {
  const t = new Date(ms + OFFSET_MIN * 60000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())} ` +
         `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`;
}

const toDb = (value) => formatDb(parseLocal(value));
const addMinutes = (value, minutes) => formatDb(parseLocal(value) + Number(minutes) * 60000);
const nowMs = () => Date.now();
const nowDb = () => formatDb(nowMs());

// "YYYY-MM-DD HH:mm:ss" -> "YYYY-MM-DDTHH:mm" (for <input type="datetime-local">)
function toInputValue(value) {
  const ms = parseLocal(value);
  return Number.isNaN(ms) ? "" : formatDb(ms).slice(0, 16).replace(" ", "T");
}

function parts(value) {
  const ms = parseLocal(value);
  if (Number.isNaN(ms)) return null;
  const s = formatDb(ms);
  return { y: +s.slice(0, 4), mo: +s.slice(5, 7), d: +s.slice(8, 10), h: +s.slice(11, 13), mi: +s.slice(14, 16) };
}

function fmtTime(value) {
  const p = parts(value);
  if (!p) return "";
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${h12}:${pad(p.mi)} ${p.h < 12 ? "AM" : "PM"}`;
}

function fmtDate(value) {
  const p = parts(value);
  return p ? `${MONTHS[p.mo - 1]} ${p.d}, ${p.y}` : "";
}

const fmtDateTime = (value) => (parts(value) ? `${fmtDate(value)}, ${fmtTime(value)}` : "");

function fmtRange(start, end) {
  if (!parts(start) || !parts(end)) return "";
  const sameDay = String(start).slice(0, 10) === String(end).slice(0, 10);
  return sameDay ? `${fmtDate(start)}, ${fmtTime(start)} to ${fmtTime(end)}`
                 : `${fmtDateTime(start)} to ${fmtDateTime(end)}`;
}

module.exports = {
  parseLocal, formatDb, toDb, addMinutes, nowMs, nowDb, toInputValue,
  fmtTime, fmtDate, fmtDateTime, fmtRange
};
