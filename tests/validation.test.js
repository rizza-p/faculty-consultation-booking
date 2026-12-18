// Unit tests: pure functions, no database. Written from the requirements:
//   - only two email kinds are accepted (@my.cspc.edu.ph for students, @cspc.edu.ph for instructors/admin)
//   - topic 3-120 characters, notes at most 1000, duration 15-120 minutes in steps of 15
const {
  classifyEmail, validateLogin, validateRegistration, validateNewInstructor, validateBooking,
  validateAvailability, validateResponse, validateFeedback, validatePasswordChange, validDuration
} = require("../lib/validation");
const { inputTime } = require("./helpers/session");

const future = () => inputTime(3, 14);
const okBooking = (over = {}) => ({ faculty_id: 3, topic: "Capstone advice", notes: "", starts_at: future(), duration_minutes: 30, mode: "face_to_face", ...over });

describe("email rule (only two kinds allowed)", () => {
  it.each([
    ["student email", "ana@my.cspc.edu.ph", true, "student"],
    ["institutional email", "prof@cspc.edu.ph", true, "institutional"],
    ["upper case is accepted and lower-cased", "ANA@MY.CSPC.EDU.PH", true, "student"],
    ["gmail is refused", "ana@gmail.com", false, null],
    ["other school domain is refused", "ana@up.edu.ph", false, null],
    ["a look-alike sub-domain is refused", "ana@evil.my.cspc.edu.ph", false, null],
    ["a look-alike prefix is refused", "ana@notcspc.edu.ph", false, null],
    ["the old demo email is refused", "student@example.com", false, null],
    ["two @ signs are refused", "a@b@my.cspc.edu.ph", false, null],
    ["empty is refused", "", false, null]
  ])("%s", (label, email, valid, type) => {
    const r = classifyEmail(email);
    expect(r.valid).toBe(valid);
    expect(r.type).toBe(type);
  });

  it("trims spaces around the email", () => {
    expect(classifyEmail("  ana@my.cspc.edu.ph  ").email).toBe("ana@my.cspc.edu.ph");
  });

  it("login refuses a non-CSPC email with the rule message", () => {
    const r = validateLogin({ email: "ana@gmail.com", password: "x" });
    expect(r.valid).toBe(false);
    expect(r.errors[0]).toContain("@my.cspc.edu.ph");
    expect(r.errors[0]).toContain("@cspc.edu.ph");
  });

  it("login needs a password", () => {
    expect(validateLogin({ email: "ana@my.cspc.edu.ph", password: "" }).valid).toBe(false);
  });
});

describe("registration", () => {
  const good = { fullName: "Peñafrancia O'Brien", email: "pena@my.cspc.edu.ph", password: "abcdefg1", confirmPassword: "abcdefg1", department: "College of Computer Studies" };

  it("accepts a student with ñ and an apostrophe in the name", () => {
    expect(validateRegistration(good).valid).toBe(true);
  });
  it("refuses an institutional email (instructors are created by the admin)", () => {
    const r = validateRegistration({ ...good, email: "pena@cspc.edu.ph" });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toContain("created by the administrator");
  });
  it.each([
    ["7 characters (below minimum)", false, "abcdef1"],
    ["8 characters (exact minimum)", true, "abcdefg1"],
    ["72 bytes (exact maximum)", true, "a1" + "x".repeat(70)],
    ["73 bytes (above maximum)", false, "a1" + "x".repeat(71)],
    ["no number", false, "abcdefghij"],
    ["no letter", false, "12345678"]
  ])("password of %s -> valid: %s", (label, expected, password) => {
    expect(validateRegistration({ ...good, password, confirmPassword: password }).valid).toBe(expected);
  });
  it("refuses when the passwords do not match", () => {
    expect(validateRegistration({ ...good, confirmPassword: "different1" }).valid).toBe(false);
  });
  it("refuses a college that is not on the list", () => {
    expect(validateRegistration({ ...good, department: "College of Magic" }).valid).toBe(false);
  });
  it("a new instructor must use @cspc.edu.ph", () => {
    const base = { fullName: "Prof New", department: "College of Computer Studies" };
    expect(validateNewInstructor({ ...base, email: "new@cspc.edu.ph" }).valid).toBe(true);
    expect(validateNewInstructor({ ...base, email: "new@my.cspc.edu.ph" }).valid).toBe(false);
  });
});

describe("booking validation: boundaries", () => {
  it("accepts a valid booking", () => {
    const r = validateBooking(okBooking());
    expect(r.valid).toBe(true);
    expect(r.errors).toHaveLength(0);
  });
  it.each([
    ["2 characters (below minimum)", false, "ab"],
    ["3 characters (exact minimum)", true, "abc"],
    ["120 characters (exact maximum)", true, "x".repeat(120)],
    ["121 characters (above maximum)", false, "x".repeat(121)],
    ["only spaces", false, "     "],
    ["empty", false, ""]
  ])("topic of %s -> valid: %s", (label, expected, topic) => {
    expect(validateBooking(okBooking({ topic })).valid).toBe(expected);
  });
  it.each([
    [14, false], [15, true], [30, true], [120, true], [121, false], [31, false], [0, false], ["abc", false]
  ])("duration %s -> valid: %s", (value, expected) => {
    expect(validDuration(value)).toBe(expected);
  });
  it("notes: 1000 is fine, 1001 is refused", () => {
    expect(validateBooking(okBooking({ notes: "n".repeat(1000) })).valid).toBe(true);
    expect(validateBooking(okBooking({ notes: "n".repeat(1001) })).valid).toBe(false);
  });
  it("refuses a time in the past", () => {
    expect(validateBooking(okBooking({ starts_at: inputTime(-1, 10) })).valid).toBe(false);
  });
  it("refuses a date that does not exist (Feb 31)", () => {
    expect(validateBooking(okBooking({ starts_at: "2031-02-31T10:00" })).valid).toBe(false);
  });
  it("refuses an unknown meeting mode", () => {
    expect(validateBooking(okBooking({ mode: "telepathy" })).valid).toBe(false);
  });
  it("trims the topic and keeps ñ", () => {
    expect(validateBooking(okBooking({ topic: "  Peñafrancia  " })).value.topic).toBe("Peñafrancia");
  });
  it("handles a missing body without throwing", () => {
    expect(validateBooking().valid).toBe(false);
  });
});

describe("other validators", () => {
  it("availability: end must be after start", () => {
    expect(validateAvailability({ starts_at: inputTime(2, 15), ends_at: inputTime(2, 13) }).valid).toBe(false);
    expect(validateAvailability({ starts_at: inputTime(2, 13), ends_at: inputTime(2, 15) }).valid).toBe(true);
  });
  it("availability: repeat weeks must be 1 to 8", () => {
    const base = { starts_at: inputTime(2, 13), ends_at: inputTime(2, 15) };
    expect(validateAvailability({ ...base, repeat_weeks: 8 }).valid).toBe(true);
    expect(validateAvailability({ ...base, repeat_weeks: 9 }).valid).toBe(false);
    expect(validateAvailability({ ...base, repeat_weeks: 0 }).valid).toBe(false);
  });
  it("rejecting a request needs a reason", () => {
    expect(validateResponse({ status: "rejected", note: "" }).valid).toBe(false);
    expect(validateResponse({ status: "rejected", note: "Please email me" }).valid).toBe(true);
    expect(validateResponse({ status: "approved", note: "" }).valid).toBe(true);
  });
  it("only approved, rejected, completed are valid statuses", () => {
    expect(validateResponse({ status: "cancelled" }).valid).toBe(false);
    expect(validateResponse({ status: "hacked" }).valid).toBe(false);
  });
  it("feedback rating is 1 to 5", () => {
    expect(validateFeedback({ rating: 0 }).valid).toBe(false);
    expect(validateFeedback({ rating: 1 }).valid).toBe(true);
    expect(validateFeedback({ rating: 5 }).valid).toBe(true);
    expect(validateFeedback({ rating: 6 }).valid).toBe(false);
  });
  it("a new password must differ from the current one", () => {
    expect(validatePasswordChange({ current: "samepass1", password: "samepass1", confirm: "samepass1" }).valid).toBe(false);
  });
});
