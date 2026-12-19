# User guide (by task)

Live site: https://faculty-consultation-booking.onrender.com
All screenshots use invented names and data. If the site has been idle, the first page can take about a minute to load.

## Who can use the system
- **Students** sign in with an email that ends in `@my.cspc.edu.ph`.
- **Instructors and the administrator** sign in with an email that ends in `@cspc.edu.ph`.
- Any other email is refused.

## Logging in for the first time

### Create your student account (student)
Purpose: you get an account so you can book consultations.
1. Open the site and click **Create student account**.
2. Type your name, your `@my.cspc.edu.ph` email, your college, and a password (8 or more characters, with letters and numbers).
3. Click **Create account**.
Expected result: you see your dashboard and a message that your account is ready.
Screenshot: `docs/evidence/guide-01-register.png`

### First login as an instructor
Purpose: you replace the temporary password the administrator gave you.
1. Open the site and click **Log in**.
2. Type your `@cspc.edu.ph` email and the temporary password.
3. The **Change password** page opens. Type a new password twice and click **Save**.
Expected result: you land on your dashboard. You use the new password from now on.

## Student tasks

### Book a consultation
Purpose: you ask an instructor for consultation time.
1. In the menu, click **Find faculty** and choose an instructor.
2. Click **Book a consultation**. Pick a time inside the instructor's open hours.
3. Type a topic (3 to 120 characters), choose face to face or online, and the length.
4. Click **Send request**.
Expected result: a confirmation with a reference number. The request shows in **My consultations** as *Pending*.
Screenshot: `docs/evidence/guide-02-book.png`

### Change or cancel a request
Purpose: you move or stop a request when your plans change.
1. Click **My consultations** and open the request.
2. Click **Reschedule** and choose a new time, or click **Cancel**. You can do this only before the consultation starts.
Expected result: the new time or the status *Cancelled* shows on the request. A rescheduled request goes back to *Pending*.

### Rate a finished consultation
Purpose: you tell the instructor how it went.
1. Open a request with the status *Completed*.
2. Choose 1 to 5 stars, add a short comment if you like, and click **Save**.
Expected result: your rating shows on the request. You can rate once.

### Read your notifications
Purpose: you see when an instructor answers.
1. Click **Notifications** in the menu (a number shows when there are new ones).
2. Click a notice to open the request.
Expected result: the notice is marked as read.

## Instructor tasks

### Publish your open hours
Purpose: students can book only inside the hours you publish.
1. Click **My availability**.
2. Type the start and end time and the place. Choose how many weeks to repeat.
3. Click **Add**.
Expected result: the hours appear in the list. Turn an entry off or delete it if your plans change.
Screenshot: `docs/evidence/guide-03-availability.png`

### Answer a request
Purpose: you approve or decline a student's request.
1. Click **Requests** and open a request.
2. Click **Approve**, or type a reason and click **Decline**.
3. After the consultation, click **Mark as completed**.
Expected result: the student gets a notice and sees the new status.
Screenshot: `docs/evidence/guide-04-approve.png`

## Administrator tasks

### Add an instructor
Purpose: instructors cannot register by themselves; you create their accounts.
1. Click **Users**, then fill in **Add instructor** (name, `@cspc.edu.ph` email, college).
2. Click **Create**.
3. Copy the temporary password. It is shown once. Give it to the instructor privately.
Expected result: the instructor appears in the user list and must change the password at the first login.
Screenshot: `docs/evidence/guide-05-add-instructor.png`

### Turn an account off or reset a password
Purpose: you stop access or help someone who is locked out.
1. Click **Users** and find the person.
2. Click **Deactivate** (or **Activate**), or **Reset password** and copy the new temporary password.
Expected result: a deactivated person cannot log in. A reset person must set a new password at the next login.

### Export records and read the audit log
Purpose: you keep records and check who did what.
1. Click **All bookings**, use the filters if you like, and click **Export CSV**.
2. Click **Reports** for the totals, and **Audit log** for the list of actions.
Expected result: a CSV file downloads, and the audit log shows the latest actions first.

## Troubleshooting
| What you see | What to do |
| --- | --- |
| The first page takes about a minute | The free server was asleep. Wait; the next pages are fast. |
| "Only student or instructor emails are accepted" | Use an email that ends in `@my.cspc.edu.ph` (students) or `@cspc.edu.ph` (instructors). |
| Login fails several times | After 10 failed tries in 15 minutes the system pauses logins for a while. Wait 15 minutes, then try again. |
| You forgot your password | Ask the administrator to reset it. There is no email reset yet. |
| "The form expired" (403 page) | You waited too long on the page. Go back, reload the page, and send the form again. |
| You cannot see a time you want to book | The instructor has no open hours then. Pick another time or ask the instructor to publish hours. |
| A page says "Not found" | The record does not exist or it is not yours. Go back to **My consultations**. |
| The site does not open at all | Open `/health` at the end of the address. If it does not answer, tell the administrator. |
