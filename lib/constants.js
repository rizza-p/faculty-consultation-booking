// Fixed lists used by the whole app. Change them here, not in the routes.

const DEPARTMENTS = [
  "College of Computer Studies",
  "College of Engineering and Architecture",
  "College of Arts and Science",
  "College of Health Science",
  "College of Technological and Development Education",
  "College of Tourism, Hospitality, and Business Management"
];

// The only two email domains the system accepts (login and registration).
const STUDENT_DOMAIN = "my.cspc.edu.ph";       // students
const INSTITUTIONAL_DOMAIN = "cspc.edu.ph";    // instructors and the administrator

const STATUSES = ["pending", "approved", "rejected", "cancelled", "completed"];
const MODES = { face_to_face: "Face-to-face", online: "Online" };

const MIN_DURATION = 15;
const MAX_DURATION = 120;
const DURATION_STEP = 15;
const PAGE_SIZE = 10;

module.exports = {
  DEPARTMENTS, STUDENT_DOMAIN, INSTITUTIONAL_DOMAIN, STATUSES, MODES,
  MIN_DURATION, MAX_DURATION, DURATION_STEP, PAGE_SIZE
};
