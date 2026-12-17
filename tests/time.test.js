// Time helpers. The system uses Philippine time (UTC+8) whatever the server's own time zone is.
const { parseLocal, formatDb, toDb, addMinutes, fmtTime, fmtDate, fmtDateTime, fmtRange, toInputValue } = require("../lib/time");
const { overlaps } = require("../utils");

describe("time helpers", () => {
  it("2026-12-14 13:30 Manila time is 05:30 UTC", () => {
    expect(new Date(parseLocal("2026-12-14T13:30")).toISOString()).toBe("2026-12-14T05:30:00.000Z");
  });
  it("formatDb reverses parseLocal", () => {
    expect(formatDb(parseLocal("2026-12-14 13:30:00"))).toBe("2026-12-14 13:30:00");
  });
  it("rejects impossible dates", () => {
    expect(parseLocal("2026-02-31T10:00")).toBeNaN();
    expect(parseLocal("2026-13-01T10:00")).toBeNaN();
    expect(parseLocal("not a date")).toBeNaN();
  });
  it("adds minutes across midnight", () => {
    expect(addMinutes("2026-12-14 23:50:00", 30)).toBe("2026-12-15 00:20:00");
  });
  it("converts the form value to the database text", () => {
    expect(toDb("2026-12-14T09:05")).toBe("2026-12-14 09:05:00");
    expect(toInputValue("2026-12-14 09:05:00")).toBe("2026-12-14T09:05");
  });
  it("shows 12-hour times", () => {
    expect(fmtTime("2026-12-14 00:05:00")).toBe("12:05 AM");
    expect(fmtTime("2026-12-14 12:00:00")).toBe("12:00 PM");
    expect(fmtTime("2026-12-14 13:30:00")).toBe("1:30 PM");
    expect(fmtDate("2026-12-14 13:30:00")).toBe("Dec 14, 2026");
    expect(fmtDateTime("2026-12-14 13:30:00")).toBe("Dec 14, 2026, 1:30 PM");
    expect(fmtRange("2026-12-14 13:00:00", "2026-12-14 17:00:00")).toBe("Dec 14, 2026, 1:00 PM to 5:00 PM");
  });
});

describe("overlaps (time clash check)", () => {
  it("detects a clash", () => {
    expect(overlaps("2026-12-14 13:00:00", 60, "2026-12-14 13:30:00", 30)).toBe(true);
  });
  it("back-to-back times do NOT clash", () => {
    expect(overlaps("2026-12-14 13:00:00", 30, "2026-12-14 13:30:00", 30)).toBe(false);
  });
  it("detects when one range contains the other", () => {
    expect(overlaps("2026-12-14 13:00:00", 120, "2026-12-14 13:30:00", 15)).toBe(true);
  });
  it("different days do not clash", () => {
    expect(overlaps("2026-12-14 13:00:00", 60, "2026-12-15 13:00:00", 60)).toBe(false);
  });
});
