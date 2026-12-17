# Test cases — Faculty Consultation Booking System

Test accounts (invented, used only in the test database; password is a test value): student `s1@my.cspc.edu.ph`, student `s2@my.cspc.edu.ph`, instructor `prof1@cspc.edu.ph` (CCS), instructor `prof2@cspc.edu.ph` (CEA), admin `admin1@cspc.edu.ph`.

## Requirements and traceability
| Req. | Requirement (short) | Priority | Test cases |
|---|---|---|---|
| FR-01 | Student files a consultation request | Must | TC-01, TC-02, TC-03, TC-04, TC-05 |
| FR-02 | Instructor publishes open hours | Must | TC-12 |
| FR-03 | Instructor approves / declines / completes | Must | TC-11 |
| FR-04 | Student cancels, reschedules, rates | Should | TC-13 |
| FR-05 | Admin manages instructor accounts | Must | TC-14 |
| FR-06 | Only `@my.cspc.edu.ph` (students) and `@cspc.edu.ph` (instructors/admin) can sign in or register | Must | TC-06, TC-07, TC-15 |
| FR-07 | Two people cannot hold the same time | Must | TC-05 |
| NFR-01 | Times are shown and saved in Philippine time | Should | TC-03 |
| NFR-02 | Users see only records they may see | Must | TC-08, TC-09, TC-10 |
| NFR-03 | Passwords hashed; forms protected by CSRF; output escaped | Must | TC-16, TC-17 |
| NFR-04 | Usable with keyboard; focus visible; status not by colour alone | Must | TC-18 |

## How each case was run
"Run" says how it was executed. Cases marked **Automated** were executed by the test suite in `tests/` (152 tests, all passing; log in `test-run.txt`). Cases marked **Manual – to do** must be run by the group in a browser, and the Evidence column filled with a screenshot name in `docs/evidence/`.

| ID | Title | Category | Precondition | Steps (exact data) | Expected | Req | AI? | Actual | Result | Run | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-01 | Book with valid data | Positive | Logged in as s1; prof1 open tomorrow 13:00–17:00 | Topic `Capstone advice`, F2F, 30 min, tomorrow 13:00 → Send | 303 redirect to the booking; status Pending; reference `FCB-00000N` | FR-01 | AI-written validation | Redirected 303; saved pending; reference matched id; time stored 13:00 | Pass | Automated | test-run.txt |
| TC-02 | Topic below minimum (boundary 2/3) | Boundary | s1 logged in | Topic `ab` | 422; message "Topic must be 3 to 120 characters."; `ab` still in the field | FR-01 | AI-written validation | As expected | Pass | Automated | test-run.txt |
| TC-03 | Time stored as Philippine time | Boundary | s1 logged in | Book 13:00 | Saved `13:00`, shown as 1:00 PM; correct even with server TZ=UTC | NFR-01 | AI-written time helpers | Saved 13:00; suite also passed with TZ=UTC | Pass | Automated | test-run.txt |
| TC-04 | Time outside open hours / past | Negative | s1 logged in | 19:00 tomorrow; yesterday 13:00; 16:45 for 30 min | Each 422 with a clear message | FR-01 | AI-written | All 422 | Pass | Automated | test-run.txt |
| TC-05 | Overlap and double-booking | Negative | s2 and s3 logged in | Same time for same instructor, sent at the same moment | Exactly one 303 and one 409; back-to-back time allowed | FR-07 | AI-written transaction | One 303, one 409; back-to-back accepted | Pass | Automated | test-run.txt |
| TC-06 | Non-CSPC email at login | Negative | Logged out | Email `someone@gmail.com`; also `s1@evil.my.cspc.edu.ph` | 422; message names both allowed domains; email kept in field | FR-06 | AI-written | As expected for 4 sample emails | Pass | Automated | test-run.txt |
| TC-07 | Register as instructor / with gmail | Negative | Logged out | Register `wannabe@cspc.edu.ph`; then `me@gmail.com`; send hidden `role=admin` | Both refused (422); role always student | FR-06 | AI-written | Refused; role stayed student | Pass | Automated | test-run.txt |
| TC-08 | Cross-account read | Security | s1 owns booking 7 | Log in as s2, open `/bookings/7` | 404, no details | NFR-02 | AI-written SQL | 404; no booking text | Pass | Automated | test-run.txt |
| TC-09 | Cross-account cancel | Security | as TC-08 | s2 POST cancel on booking 7 | 404; status stays pending | NFR-02 | AI-written SQL | 404; unchanged | Pass | Automated | test-run.txt |
| TC-10 | Role refusal | Security | Logged in as student | Open `/admin`, `/admin/users`, `/faculty` | 403 each | NFR-02 | AI-written | 403 each | Pass | Automated | test-run.txt |
| TC-11 | Instructor answers request | Positive/Negative | prof1 logged in; booking 7 pending | Decline with empty reason; approve with note; then try reject after approve | Empty reason refused; approve saves note and notifies student; approved cannot become rejected | FR-03 | AI-written | As expected | Pass | Automated | test-run.txt |
| TC-12 | Open hours: repeat and overlap | Boundary | prof1 logged in | Add 13:00–15:00 for 3 weeks; then 14:00–16:00 same day; end before start | 3 slots; overlap 409; reversed 422 | FR-02 | AI-written | As expected | Pass | Automated | test-run.txt |
| TC-13 | Student reschedule/cancel/rate | Positive | s1, s2 own bookings | Reschedule to a free time; to a clashing time; rate 5 then 1; rating 9 | Free ok (back to pending); clash refused; rating saved once; 9 refused | FR-04 | AI-written | As expected | Pass | Automated | test-run.txt |
| TC-14 | Add instructor; forced password change | Positive | Admin logged in | Add `newprof@cspc.edu.ph`; log in with temp password; open `/faculty` | Created as faculty; redirected to change password; works after change; gmail/student email refused | FR-05 | AI-written | As expected | Pass | Automated | test-run.txt |
| TC-15 | Deactivated user loses session | Security | s2 logged in | Admin deactivates s2; s2 reloads | Redirected to login at once | FR-06 | AI-written | Redirected 302 /login | Pass | Automated | test-run.txt |
| TC-16 | CSRF refused | Security | s1 logged in | POST without `_csrf`; with wrong `_csrf` | 403 page (not 500) | NFR-03 | AI-written | Found DEF-01 (500), fixed, now 403 | Pass after fix | Automated | test-run.txt |
| TC-17 | Script in topic is escaped | Security | s1 logged in | Topic `<script>alert(1)</script>` | Shown as text; never executed | NFR-03 | AI-written | Output was `&lt;script&gt;…` | Pass | Automated | test-run.txt |
| TC-18 | Keyboard-only and focus | Accessibility | Any browser | Tab through login → book → send, no mouse; look at focus ring; check status pills | Everything reachable; focus visible; statuses have text words | NFR-04 | AI-written CSS | **Not yet run** | — | Manual – to do | docs/evidence/TC-18.png |
| TC-19 | Phone width | Accessibility | Browser at 375 px wide | Open My consultations with a 120-character topic | No sideways page scroll; menu button works | NFR-04 | AI-written CSS | **Not yet run** | — | Manual – to do | docs/evidence/TC-19.png |

## Field tests (Step 4)
Run on the booking topic field (min 3, max 120) and the registration name field. Automated in `tests/validation.test.js`.
| Input | Topic field result |
|---|---|
| empty | refused |
| 1 character (`a`) | refused |
| 2 characters | refused |
| 3 characters (minimum) | accepted |
| 120 characters (maximum) | accepted |
| 121 characters | refused |
| `Peña Nuñez` (ñ) | accepted, shown correctly |
| `O'Brien` | accepted, saved safely (parameterised SQL) |
| spaces only `   ` | refused (trimmed to empty) |

## AI-code test cases
TC-01..TC-17 are marked "AI-written" because the validation, SQL, and time code came from an AI assistant. They were written to check what the requirement says, not what the code does, and they found one real bug (DEF-01).

## Honest status
- 17 cases executed (automated, all passing); 2 accessibility cases still need a person with a browser.
- Screenshots in `docs/evidence/` must be taken by the group; none are included here.
