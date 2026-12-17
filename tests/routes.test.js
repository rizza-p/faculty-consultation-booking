// Route (integration) tests: real HTTP requests against the real app and the TEST database,
// logged in with a real CSRF token. Written from the requirements, not from reading the code.
const request = require("supertest");
const pool = require("../config/db");
const { app, csrfFrom, loginAs, postForm, inputTime } = require("./helpers/session");

afterAll(async () => { await pool.end(); });

const status = async (sql, params) => (await pool.execute(sql, params))[0];
const bookingRow = async (id) => (await status("SELECT * FROM bookings WHERE id = ?", [id]))[0];
const newBooking = (over = {}) => ({
  faculty_id: 3, topic: "Capstone advice", notes: "", starts_at: inputTime(1, 13), duration_minutes: 30, mode: "face_to_face", ...over
});

describe("public pages and health", () => {
  it("GET /health reports ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
  it("home, login and register pages load for a visitor", async () => {
    for (const path of ["/", "/login", "/register"]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
    }
  });
  it("unknown page shows a friendly 404 with no stack trace", async () => {
    const res = await request(app).get("/no-such-page");
    expect(res.status).toBe(404);
    expect(res.text).toContain("Page not found");
    expect(res.text).not.toMatch(/at .*\.js:\d+/);
  });
  it("security headers are present and the page does not use inline scripts", async () => {
    const res = await request(app).get("/login");
    expect(res.headers["content-security-policy"]).toContain("script-src 'self'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });
});

describe("anonymous access", () => {
  it.each(["/student", "/bookings", "/bookings/7", "/faculty", "/faculty/requests", "/admin", "/admin/users", "/profile", "/notifications"])(
    "redirects an anonymous visitor away from %s", async (path) => {
      const res = await request(app).get(path);
      expect([302, 303]).toContain(res.status);
      expect(res.headers.location).toBe("/login");
    });
});

describe("login and the two-email rule", () => {
  it("a student can log in with a @my.cspc.edu.ph email and lands on the student page", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    const res = await agent.post("/login").type("form").send({ _csrf, email: "s1@my.cspc.edu.ph", password: "test-password-1" });
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe("/student");
  });
  it("an instructor can log in with a @cspc.edu.ph email and lands on the faculty page", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    const res = await agent.post("/login").type("form").send({ _csrf, email: "prof1@cspc.edu.ph", password: "test-password-1" });
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe("/faculty");
  });
  it.each(["someone@gmail.com", "someone@yahoo.com", "s1@evil.my.cspc.edu.ph", "student@example.com"])(
    "refuses %s with 422 and the email rule message, and keeps the email typed", async (email) => {
      const agent = request.agent(app);
      const _csrf = await csrfFrom(agent, "/login");
      const res = await agent.post("/login").type("form").send({ _csrf, email, password: "test-password-1" });
      expect(res.status).toBe(422);
      expect(res.text).toContain("@my.cspc.edu.ph");
      expect(res.text).toContain("@cspc.edu.ph");
      expect(res.text).toContain('value="' + email + '"');
    });
  it("a wrong password gives 401 and the same message as an unknown email", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    const a = await agent.post("/login").type("form").send({ _csrf, email: "s1@my.cspc.edu.ph", password: "wrong-password-9" });
    const b = await agent.post("/login").type("form").send({ _csrf, email: "nobody@my.cspc.edu.ph", password: "wrong-password-9" });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.text).toContain("Invalid email or password.");
    expect(b.text).toContain("Invalid email or password.");
  });
  it("an SQL injection attempt in the password just fails to log in (no 500)", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    const res = await agent.post("/login").type("form").send({ _csrf, email: "s1@my.cspc.edu.ph", password: "' OR '1'='1" });
    expect(res.status).toBe(401);
  });
  it("a deactivated account cannot log in", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    const res = await agent.post("/login").type("form").send({ _csrf, email: "inactive@my.cspc.edu.ph", password: "test-password-1" });
    expect(res.status).toBe(403);
    expect(res.text).toContain("deactivated");
  });
  it("the failed-login audit log never contains the typed password", async () => {
    const agent = request.agent(app);
    const _csrf = await csrfFrom(agent, "/login");
    await agent.post("/login").type("form").send({ _csrf, email: "s1@my.cspc.edu.ph", password: "SecretTypedPassw0rd" });
    const rows = await status("SELECT details FROM audit_logs WHERE action = 'login_failed'");
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain("SecretTypedPassw0rd");
  });
});

describe("CSRF protection", () => {
  it("refuses a POST without a CSRF token with 403", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await s1.post("/bookings").type("form").send(newBooking());
    expect(res.status).toBe(403);
  });
  it("refuses a POST with a wrong CSRF token with 403", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await s1.post("/bookings").type("form").send({ _csrf: "not-the-token", ...newBooking() });
    expect(res.status).toBe(403);
  });
  it("logout is a POST: a GET to /logout does nothing", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    expect((await s1.get("/logout")).status).toBe(404);
    expect((await s1.get("/student")).status).toBe(200);
  });
  it("logout with a token ends the session", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await postForm(s1, "/student", "/logout", {});
    expect(res.status).toBe(303);
    const after = await s1.get("/student");
    expect(after.headers.location).toBe("/login");
  });
});

describe("registration (students only)", () => {
  const form = (over = {}) => ({ fullName: "Test Student", email: "newstudent@my.cspc.edu.ph", department: "College of Computer Studies", password: "abcdefg1", confirmPassword: "abcdefg1", ...over });

  it("registers a student with a @my.cspc.edu.ph email (303 to /login) and the role is student", async () => {
    const agent = request.agent(app);
    const res = await postForm(agent, "/register", "/register", form());
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe("/login");
    const [row] = await status("SELECT role, password_hash FROM users WHERE email = 'newstudent@my.cspc.edu.ph'");
    expect(row.role).toBe("student");
    expect(row.password_hash).not.toContain("abcdefg1");
    expect(row.password_hash.startsWith("$2")).toBe(true);
  });
  it("refuses a @cspc.edu.ph email: instructor accounts are made by the administrator", async () => {
    const agent = request.agent(app);
    const res = await postForm(agent, "/register", "/register", form({ email: "wannabe@cspc.edu.ph" }));
    expect(res.status).toBe(422);
    expect(res.text).toContain("created by the administrator");
  });
  it("refuses a gmail address and keeps what was typed", async () => {
    const agent = request.agent(app);
    const res = await postForm(agent, "/register", "/register", form({ email: "me@gmail.com", fullName: "Keep Me" }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('value="Keep Me"');
    expect(res.text).toContain('value="me@gmail.com"');
  });
  it("ignores a role sent in the form (nobody can register as admin)", async () => {
    const agent = request.agent(app);
    await postForm(agent, "/register", "/register", form({ email: "sneaky@my.cspc.edu.ph", role: "admin" }));
    const [row] = await status("SELECT role FROM users WHERE email = 'sneaky@my.cspc.edu.ph'");
    expect(row.role).toBe("student");
  });
  it("refuses a duplicate email", async () => {
    const agent = request.agent(app);
    const res = await postForm(agent, "/register", "/register", form({ email: "s1@my.cspc.edu.ph" }));
    expect(res.status).toBe(422);
    expect(res.text).toContain("already exists");
  });
});

describe("student: booking a consultation", () => {
  let s1;
  beforeAll(async () => { s1 = await loginAs("s1@my.cspc.edu.ph"); });

  it("the student dashboard and faculty directory load", async () => {
    expect((await s1.get("/student")).status).toBe(200);
    const dir = await s1.get("/student/faculty");
    expect(dir.status).toBe(200);
    expect(dir.text).toContain("Liza Bautista");        // same college
    expect(dir.text).not.toContain("Carlo Mendoza");    // other college
  });
  it("rejects a too-short topic with 422 and keeps what was typed", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ topic: "ab" }));
    expect(res.status).toBe(422);
    expect(res.text).toContain("Topic must be 3 to 120 characters.");
    expect(res.text).toContain('value="ab"');
  });
  it("rejects a time in the past with 422", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(-1, 13) }));
    expect(res.status).toBe(422);
  });
  it("rejects a time outside the published availability with 422", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(1, 19) }));
    expect(res.status).toBe(422);
    expect(res.text).toContain("outside the faculty member");
  });
  it("rejects a consultation that runs past the end of the open hours", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(1, 16, 45), duration_minutes: 30 }));
    expect(res.status).toBe(422);
  });
  it("rejects a faculty member from another college with 422", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ faculty_id: 6 }));
    expect(res.status).toBe(422);
    expect(res.text).toContain("own college");
  });
  it("a valid request redirects with 303, is saved as pending, and gets a reference number", async () => {
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking());
    expect(res.status).toBe(303);
    const id = Number(res.headers.location.split("/").pop());
    const row = await bookingRow(id);
    expect(row.status).toBe("pending");
    expect(row.student_id).toBe(1);
    expect(row.reference_no).toBe("FCB-" + String(id).padStart(6, "0"));
    expect(row.starts_at.slice(11, 16)).toBe("13:00");    // saved as Philippine time, not shifted
  });
  it("the faculty member gets a notification for the new request", async () => {
    const rows = await status("SELECT message FROM notifications WHERE user_id = 3 AND message LIKE 'New consultation request%'");
    expect(rows.length).toBeGreaterThan(0);
  });
  it("an overlapping time for the same faculty member is refused with 409", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(1, 13, 15) }));
    expect(res.status).toBe(409);
    expect(res.text).toContain("conflicts");
  });
  it("a time right after another booking (back to back) is allowed", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(1, 13, 30) }));
    expect(res.status).toBe(303);
  });
  it("two students booking the same time at the same moment: exactly one wins", async () => {
    const a = await loginAs("s2@my.cspc.edu.ph");
    const b = await loginAs("s3@my.cspc.edu.ph");
    const data = newBooking({ starts_at: inputTime(1, 16), duration_minutes: 15 });
    const [ta, tb] = [await csrfFrom(a, "/bookings/new?faculty=3"), await csrfFrom(b, "/bookings/new?faculty=3")];
    const [ra, rb] = await Promise.all([
      a.post("/bookings").type("form").send({ _csrf: ta, ...data }),
      b.post("/bookings").type("form").send({ _csrf: tb, ...data })
    ]);
    expect([ra.status, rb.status].sort()).toEqual([303, 409]);
  });
  it("the JSON availability endpoint works for the student's college and hides other colleges", async () => {
    const ok = await s1.get("/bookings/faculty/3/availability");
    expect(ok.status).toBe(200);
    expect(ok.body.availability.length).toBeGreaterThan(0);
    expect((await s1.get("/bookings/faculty/6/availability")).status).toBe(404);
  });
  it("a new student sees the empty state, not a blank table", async () => {
    const s3 = await loginAs("s3@my.cspc.edu.ph");
    // s3 has one booking from the race test only if it won; use the filter to force the empty state
    const res = await s3.get("/bookings?q=zzz-nothing-matches");
    expect(res.status).toBe(200);
    expect(res.text).toContain("No consultations match");
  });
  it("search and the status filter work", async () => {
    const res = await s1.get("/bookings?status=pending&q=scholarship");
    expect(res.status).toBe(200);
    expect(res.text).toContain("scholarship application");
  });
  it("a search with % does not match everything (LIKE is escaped)", async () => {
    const res = await s1.get("/bookings?q=%25");
    expect(res.text).toContain("No consultations match");
  });
});

describe("ownership: students cannot touch each other's records", () => {
  it("student s2 cannot read booking 7, which belongs to s1 (404)", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await s2.get("/bookings/7");
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("scholarship application");
  });
  it("student s1 can read their own booking 7", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await s1.get("/bookings/7");
    expect(res.status).toBe(200);
    expect(res.text).toContain("FCB-000007");
  });
  it("student s2 cannot cancel s1's booking: 404 and the status does not change", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/bookings", "/bookings/7/cancel", {});
    expect(res.status).toBe(404);
    expect((await bookingRow(7)).status).toBe("pending");
  });
  it("student s2 cannot reschedule or rate s1's booking", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    await postForm(s2, "/bookings", "/bookings/7/reschedule", { starts_at: inputTime(2, 16), duration_minutes: 30 });
    expect((await bookingRow(7)).starts_at.slice(11, 16)).toBe("14:00");
    await postForm(s2, "/bookings", "/bookings/20/feedback", { rating: 1 });
    expect((await bookingRow(20)).rating).toBeNull();
  });
  it("a non-numeric booking id gives 404, not a crash", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    expect((await s1.get("/bookings/abc")).status).toBe(404);
  });
});

describe("role refusal", () => {
  it("a student is refused the admin and faculty pages with 403", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    for (const path of ["/admin", "/admin/users", "/admin/audit", "/faculty", "/faculty/availability"]) {
      expect((await s1.get(path)).status).toBe(403);
    }
  });
  it("a faculty member is refused the student and admin pages with 403", async () => {
    const f = await loginAs("prof1@cspc.edu.ph");
    for (const path of ["/student", "/bookings", "/bookings/new", "/admin"]) {
      expect((await f.get(path)).status).toBe(403);
    }
  });
  it("an admin is refused the student and faculty pages with 403", async () => {
    const a = await loginAs("admin1@cspc.edu.ph");
    for (const path of ["/student", "/bookings", "/faculty"]) {
      expect((await a.get(path)).status).toBe(403);
    }
  });
  it("the admin can open the admin pages", async () => {
    const a = await loginAs("admin1@cspc.edu.ph");
    for (const path of ["/admin", "/admin/users", "/admin/bookings", "/admin/reports", "/admin/audit"]) {
      expect((await a.get(path)).status).toBe(200);
    }
  });
});

describe("faculty: answering requests", () => {
  let f1, f2;
  beforeAll(async () => { f1 = await loginAs("prof1@cspc.edu.ph"); f2 = await loginAs("prof2@cspc.edu.ph"); });

  it("the faculty dashboard, availability and requests pages load", async () => {
    for (const path of ["/faculty", "/faculty/availability", "/faculty/requests", "/faculty/requests/7"]) {
      expect((await f1.get(path)).status).toBe(200);
    }
  });
  it("another faculty member cannot open or answer prof1's request (404)", async () => {
    expect((await f2.get("/faculty/requests/7")).status).toBe(404);
    const res = await postForm(f2, "/faculty/requests", "/faculty/requests/7/status", { status: "approved" });
    expect(res.status).toBe(404);
    expect((await bookingRow(7)).status).toBe("pending");
  });
  it("declining without a reason is refused", async () => {
    await postForm(f1, "/faculty/requests/7", "/faculty/requests/7/status", { status: "rejected", note: "" });
    expect((await bookingRow(7)).status).toBe("pending");
  });
  it("approving works, saves the note, and notifies the student", async () => {
    const res = await postForm(f1, "/faculty/requests/7", "/faculty/requests/7/status", { status: "approved", note: "See you at the faculty room." });
    expect(res.status).toBe(303);
    const row = await bookingRow(7);
    expect(row.status).toBe("approved");
    expect(row.faculty_response).toBe("See you at the faculty room.");
    const n = await status("SELECT message FROM notifications WHERE user_id = 1 AND message LIKE '%FCB-000007%approved%'");
    expect(n.length).toBe(1);
  });
  it("an approved booking cannot go back to rejected", async () => {
    await postForm(f1, "/faculty/requests/7", "/faculty/requests/7/status", { status: "rejected", note: "changed my mind" });
    expect((await bookingRow(7)).status).toBe("approved");
  });
  it("completing a consultation before it starts is refused", async () => {
    await postForm(f1, "/faculty/requests/12", "/faculty/requests/12/status", { status: "completed" });
    expect((await bookingRow(12)).status).toBe("approved");
  });
  it("completing a consultation after it happened works", async () => {
    const res = await postForm(f1, "/faculty/requests/21", "/faculty/requests/21/status", { status: "completed" });
    expect(res.status).toBe(303);
    expect((await bookingRow(21)).status).toBe("completed");
  });
  it("a made-up status is refused", async () => {
    await postForm(f1, "/faculty/requests/12", "/faculty/requests/12/status", { status: "hacked" });
    expect((await bookingRow(12)).status).toBe("approved");
  });
  it("faculty publishes weekly availability: 3 weeks makes 3 slots", async () => {
    const before = (await status("SELECT COUNT(*) AS c FROM availability_slots WHERE faculty_id = 3"))[0].c;
    const res = await postForm(f1, "/faculty/availability", "/faculty/availability", {
      starts_at: inputTime(30, 13), ends_at: inputTime(30, 15), location: "Room 101", repeat_weeks: 3
    });
    expect(res.status).toBe(303);
    const after = (await status("SELECT COUNT(*) AS c FROM availability_slots WHERE faculty_id = 3"))[0].c;
    expect(after - before).toBe(3);
  });
  it("overlapping availability is refused with 409", async () => {
    const res = await postForm(f1, "/faculty/availability", "/faculty/availability", {
      starts_at: inputTime(30, 14), ends_at: inputTime(30, 16), repeat_weeks: 1
    });
    expect(res.status).toBe(409);
  });
  it("availability with the end before the start is refused with 422", async () => {
    const res = await postForm(f1, "/faculty/availability", "/faculty/availability", {
      starts_at: inputTime(40, 15), ends_at: inputTime(40, 13), repeat_weeks: 1
    });
    expect(res.status).toBe(422);
  });
  it("a slot that still has bookings cannot be deleted", async () => {
    await postForm(f1, "/faculty/availability", "/faculty/availability/2/delete", {});
    expect((await status("SELECT id FROM availability_slots WHERE id = 2")).length).toBe(1);
  });
  it("another faculty member cannot turn off prof1's slot", async () => {
    await postForm(f2, "/faculty/availability", "/faculty/availability/1/toggle", {});
    expect((await status("SELECT active FROM availability_slots WHERE id = 1"))[0].active).toBe(1);
  });
});

describe("student: cancel, reschedule, feedback", () => {
  it("a student can reschedule their own booking; it goes back to pending", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/bookings/12", "/bookings/12/reschedule", { starts_at: inputTime(2, 16), duration_minutes: 30 });
    expect(res.status).toBe(303);
    const row = await bookingRow(12);
    expect(row.status).toBe("pending");
    expect(row.starts_at.slice(11, 16)).toBe("16:00");
  });
  it("reschedule to a time that clashes is refused", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    await postForm(s2, "/bookings/12", "/bookings/12/reschedule", { starts_at: inputTime(2, 14, 15), duration_minutes: 30 });
    expect((await bookingRow(12)).starts_at.slice(11, 16)).toBe("16:00");
  });
  it("a student can cancel their own booking (and the time becomes free again)", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await postForm(s1, "/bookings/7", "/bookings/7/cancel", {});
    expect(res.status).toBe(303);
    expect((await bookingRow(7)).status).toBe("cancelled");
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const again = await postForm(s2, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(2, 14) }));
    expect(again.status).toBe(303);
  });
  it("a cancelled booking cannot be cancelled again", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    await postForm(s1, "/bookings/7", "/bookings/7/cancel", {});
    expect((await bookingRow(7)).status).toBe("cancelled");
  });
  it("a student can rate a completed consultation once", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const first = await postForm(s1, "/bookings/20", "/bookings/20/feedback", { rating: 5, feedback: "Very helpful" });
    expect(first.status).toBe(303);
    await postForm(s1, "/bookings/20", "/bookings/20/feedback", { rating: 1, feedback: "changed" });
    const row = await bookingRow(20);
    expect(row.rating).toBe(5);
    expect(row.feedback).toBe("Very helpful");
  });
  it("a rating outside 1 to 5 is refused", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    await postForm(s2, "/bookings/21", "/bookings/21/feedback", { rating: 9 });
    expect((await bookingRow(21)).rating).toBeNull();
  });
});

describe("output is escaped (XSS)", () => {
  it("a <script> topic is stored but shown as plain text", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const res = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({
      topic: "<script>alert(1)</script>", starts_at: inputTime(1, 14, 30), duration_minutes: 15
    }));
    expect(res.status).toBe(303);
    const page = await s1.get(res.headers.location);
    expect(page.text).not.toContain("<script>alert(1)</script>");
    expect(page.text).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

describe("notifications", () => {
  it("a user sees only their own notifications and can open one", async () => {
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const list = await s1.get("/notifications");
    expect(list.status).toBe(200);
    expect(list.text).toContain("FCB-000007");
    const [n] = await status("SELECT id FROM notifications WHERE user_id = 1 ORDER BY id LIMIT 1");
    const res = await postForm(s1, "/notifications", `/notifications/${n.id}/open`, {});
    expect(res.status).toBe(303);
    expect((await status("SELECT is_read FROM notifications WHERE id = ?", [n.id]))[0].is_read).toBe(1);
  });
  it("another user cannot mark someone else's notification as read", async () => {
    const [n] = await status("SELECT id FROM notifications WHERE user_id = 3 AND is_read = 0 LIMIT 1");
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    await postForm(s2, "/notifications", `/notifications/${n.id}/open`, {});
    expect((await status("SELECT is_read FROM notifications WHERE id = ?", [n.id]))[0].is_read).toBe(0);
  });
});

describe("profile and password", () => {
  it("a user can update their name", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/profile", "/profile", { fullName: "Marco Villanueva Jr.", department: "College of Computer Studies" });
    expect(res.status).toBe(303);
    expect((await status("SELECT full_name FROM users WHERE id = 2"))[0].full_name).toBe("Marco Villanueva Jr.");
  });
  it("an invalid college is refused with 422", async () => {
    const s2 = await loginAs("s2@my.cspc.edu.ph");
    const res = await postForm(s2, "/profile", "/profile", { fullName: "Marco", department: "College of Magic" });
    expect(res.status).toBe(422);
  });
  it("changing the password needs the correct current password", async () => {
    const s4 = await loginAs("s3@my.cspc.edu.ph");
    const bad = await postForm(s4, "/profile/password", "/profile/password", { current: "wrong-pass-1", password: "brand-new-pass1", confirm: "brand-new-pass1" });
    expect(bad.status).toBe(422);
    const good = await postForm(s4, "/profile/password", "/profile/password", { current: "test-password-1", password: "brand-new-pass1", confirm: "brand-new-pass1" });
    expect(good.status).toBe(303);
    // the new password works, the old one does not
    await loginAs("s3@my.cspc.edu.ph", "brand-new-pass1");
    await expect(loginAs("s3@my.cspc.edu.ph", "test-password-1")).rejects.toThrow();
  });
});

describe("administrator", () => {
  let admin;
  beforeAll(async () => { admin = await loginAs("admin1@cspc.edu.ph"); });

  it("adding an instructor with a non-institutional email is refused", async () => {
    for (const email of ["x@gmail.com", "x@my.cspc.edu.ph"]) {
      const res = await postForm(admin, "/admin/users", "/admin/users", { fullName: "Bad Email", email, department: "College of Computer Studies" });
      expect(res.status).toBe(422);
    }
  });
  it("a new instructor gets a temporary password and must change it at the first login", async () => {
    const res = await postForm(admin, "/admin/users", "/admin/users", { fullName: "Prof Newly Added", email: "newprof@cspc.edu.ph", department: "College of Computer Studies" });
    expect(res.status).toBe(303);
    const page = await admin.get("/admin/users");
    const m = page.text.match(/Temporary password: ([A-Za-z0-9]+)/);
    expect(m).not.toBeNull();
    const temp = m[1];
    const [row] = await status("SELECT role, must_change_password FROM users WHERE email = 'newprof@cspc.edu.ph'");
    expect(row.role).toBe("faculty");
    expect(row.must_change_password).toBe(1);

    const np = await loginAs("newprof@cspc.edu.ph", temp);
    const blocked = await np.get("/faculty");
    expect(blocked.status).toBe(302);
    expect(blocked.headers.location).toBe("/profile/password?forced=1");
    const changed = await postForm(np, "/profile/password?forced=1", "/profile/password", { current: temp, password: "my-own-pass-1", confirm: "my-own-pass-1" });
    expect(changed.status).toBe(303);
    expect((await np.get("/faculty")).status).toBe(200);
  });
  it("an administrator cannot deactivate their own account", async () => {
    await postForm(admin, "/admin/users", "/admin/users/5/toggle", {});
    expect((await status("SELECT active FROM users WHERE id = 5"))[0].active).toBe(1);
  });
  it("deactivating an account logs that user out at once (existing session is revoked)", async () => {
    const s = await loginAs("s2@my.cspc.edu.ph");
    expect((await s.get("/student")).status).toBe(200);
    await postForm(admin, "/admin/users", "/admin/users/2/toggle", {});
    const after = await s.get("/student");
    expect(after.status).toBe(302);
    expect(after.headers.location).toContain("/login");
    await postForm(admin, "/admin/users", "/admin/users/2/toggle", {});   // activate again
    expect((await status("SELECT active FROM users WHERE id = 2"))[0].active).toBe(1);
  });
  it("deactivating an instructor cancels their upcoming consultations and tells the students", async () => {
    const [open] = await status("SELECT COUNT(*) AS c FROM bookings WHERE faculty_id = 6 AND status IN ('pending','approved')");
    expect(open.c).toBe(0);   // prof2 has none; use prof1's check below on a fresh booking
    const s1 = await loginAs("s1@my.cspc.edu.ph");
    const made = await postForm(s1, "/bookings/new?faculty=3", "/bookings", newBooking({ starts_at: inputTime(2, 13), duration_minutes: 15 }));
    const id = Number(made.headers.location.split("/").pop());
    await postForm(admin, "/admin/users", "/admin/users/3/toggle", {});
    expect((await bookingRow(id)).status).toBe("cancelled");
    await postForm(admin, "/admin/users", "/admin/users/3/toggle", {});
    expect((await status("SELECT active FROM users WHERE id = 3"))[0].active).toBe(1);
  });
  it("reset password gives a temporary password and forces a change", async () => {
    await postForm(admin, "/admin/users", "/admin/users/4/reset-password", {});
    expect((await status("SELECT must_change_password FROM users WHERE id = 4"))[0].must_change_password).toBe(1);
  });
  it("the admin cannot reset another administrator's password", async () => {
    const [{ c }] = await status("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'");
    expect(c).toBe(1);
    await postForm(admin, "/admin/users", "/admin/users/5/reset-password", {});
    expect((await status("SELECT must_change_password FROM users WHERE id = 5"))[0].must_change_password).toBe(0);
  });
  it("the bookings list filters by status and search", async () => {
    const res = await admin.get("/admin/bookings?status=completed&q=grade");
    expect(res.status).toBe(200);
    expect(res.text).toContain("FCB-000020");
  });
  it("the CSV export opens correctly in Excel (BOM) and neutralises formulas", async () => {
    await pool.execute(
      "INSERT INTO bookings (id, reference_no, student_id, faculty_id, topic, starts_at, duration_minutes, status) VALUES (90, 'FCB-000090', 1, 3, '=HYPERLINK(\"http://x\")', '2031-01-01 10:00:00', 30, 'pending')");
    const res = await admin.get("/admin/bookings/export.csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    expect(res.text).toContain("\"'=HYPERLINK");
    expect(res.text).not.toContain("\"=HYPERLINK");
  });
  it("reports and the audit log record what happened", async () => {
    expect((await admin.get("/admin/reports")).status).toBe(200);
    const audit = await admin.get("/admin/audit");
    expect(audit.text).toContain("instructor created");
    expect(audit.text).toContain("user deactivated");
  });
});
