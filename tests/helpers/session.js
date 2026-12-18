const request = require("supertest");
const app = require("../../app");

// Reads the hidden _csrf value from any page that has a form.
async function csrfFrom(agent, path) {
  const res = await agent.get(path);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  if (!match) throw new Error("No _csrf field found on " + path + " (status " + res.status + ")");
  return match[1];
}

// Returns an agent (it keeps cookies) that is already logged in.
async function loginAs(email, password = "test-password-1") {
  const agent = request.agent(app);
  const _csrf = await csrfFrom(agent, "/login");
  const res = await agent.post("/login").type("form").send({ _csrf, email, password });
  if (![302, 303].includes(res.status)) throw new Error("Login failed for " + email + " (status " + res.status + ")");
  return agent;
}

// Posts a form with a real CSRF token taken from `formPage`.
async function postForm(agent, formPage, action, fields) {
  const _csrf = await csrfFrom(agent, formPage);
  return agent.post(action).type("form").send({ _csrf, ...fields });
}

// "YYYY-MM-DDTHH:mm" in Philippine time, n days from today at hour h.
function inputTime(days, hour, minute = 0) {
  const { formatDb, nowMs } = require("../../lib/time");
  const d = new Date(nowMs() + 8 * 3600000); d.setUTCHours(0, 0, 0, 0);
  const ms = d.getTime() - 8 * 3600000 + days * 86400000 + hour * 3600000 + minute * 60000;
  return formatDb(ms).slice(0, 16).replace(" ", "T");
}

module.exports = { csrfFrom, loginAs, postForm, inputTime, app };
