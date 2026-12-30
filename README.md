# GYM CELL by Dilip Hengre | Government Medical College, Barmer

**GYM CELL** is an open-source gym management app developed and maintained by [Dilip Hengre](https://github.com/Diliphengre), Nursing Officer, for Government Medical College (GMC), Barmer, Rajasthan, India. Explore the source code and releases in the [Diliphengre/GYM-CELL GitHub repository](https://github.com/Diliphengre/GYM-CELL).

This app is built for the gym at GMC Barmer, where students from different batches come to train. Its purpose is to keep attendance, student records, and gym maintenance all in one place, without any paperwork. The gym is completely free — there are no fees.

**Live app:** https://gym-cell-gmc-barmer.vercel.app

## Screenshots

<p align="center">
  <img src="screenshots/screenshot-home.jpg" width="220" alt="GYM CELL home screen">
  <img src="screenshots/screenshot-attendance.jpg" width="220" alt="GYM CELL attendance screen">
  <img src="screenshots/screenshot-workout.jpg" width="220" alt="GYM CELL today's workout screen">
  <img src="screenshots/screenshot-records.jpg" width="220" alt="GYM CELL student records and streak screen">
</p>

<p align="center"><i>Home &nbsp;•&nbsp; Attendance &nbsp;•&nbsp; Today's Workout &nbsp;•&nbsp; Records &amp; Streak</i></p>

## Download the App

The app is available as a stable release — **[GYM CELL v1.0.0](https://github.com/Diliphengre/GYM-CELL/releases/tag/v1.0.0)**. Download from the release assets:

**Android** — `gym-cell.apk`
- Works on Android 7.0 and above.
- While installing, you may need to allow installation from your browser.

**iPhone** — `gym-cell.ipa`
- The IPA is unsigned, so it is installed by sideloading: sign it with your own Apple ID using **AltStore** or **Sideloadly**, then install it on your iPhone.
- With a free Apple ID, the signing expires after 7 days and the app needs to be re-signed.
- Tested on iPhone (iOS 27.3.1).

Both apps open the live GYM CELL web app full-screen, so every update appears automatically — no reinstall needed.

## Members and Joining
- A new student sends a join request from the Join tab — with name, batch, Morning/Evening shift, designation, and mobile number.
- The student becomes a member only after the admin approves the request.
- Every member creates their own PIN. One mobile number can have only one account, and members can log in from any phone with their mobile number and PIN.
- After login, the member's profile stays at the top of every page. A member can request a profile update (name, mobile number, batch, shift, designation) from their profile; the request goes to the Admin Panel with the old and new details side by side, and the data changes only after the admin approves it.
- The total members count is shown at the top, and the Members tab has filters by batch and shift.

## Attendance
- There is a big highlighted **Mark Attendance** button.
- Marking **IN works only within 50 metres of the gym** — the location check happens on the server, so IN cannot be marked from home. **EXIT can be marked from anywhere**, and if a member leaves the gym area with the app open, the exit is marked automatically.
- Both In and Out options are there, and the time is recorded automatically.
- If someone stays In for more than 3 hours, an Out reminder appears.
- Every member has their own QR code, and there is a big QR poster for the gym — scanning it opens the app directly.

## Student Records
- Shows how many students are in each batch, and how many are in Morning vs Evening.
- For every student: visit days, join date, total entries, and last visit.
- **Regular Students — This Month** leaderboard — the top 10 students who came the most this month, with gold, silver, and bronze for the top three.
- Mobile numbers are visible only in the Admin Panel, not to everyone.

## Maintenance and Equipment
- A student can send a **Complaint** (for example, a faulty machine) or a **Demand** (for example, new equipment) through "Complaint & Demand", with a photo.
- After admin approval, it appears in Maintenance as Pending, and becomes Done when the work is finished.
- In the Admin Panel, **Download Record** downloads the monthly attendance record as PDF or Excel (CSV), and every complaint/demand can be downloaded as a formal application PDF addressed to the Principal and Controller, GMC Barmer.
- Repair expenses and their total are visible only in the Admin Panel, never public.
- The Equipment list shows every machine's quantity and condition — Good, Needs Repair, or Out of Order.

## Chat
- Approved members can chat **1-to-1** with each other from the Chat button at the top — share workout ideas, with unread badges and read ticks.
- Chat is private between the two members. Abusive words bring a warning first, then a chat block.

## Notices, Gallery, and Feedback
- In the Important Notices tab, the admin can post notices with photos and PDFs, and **pin** an important notice on top.
- Members can post photos in the Gallery; they disappear automatically after 24 hours, and the admin can remove any photo from the Admin Panel.
- The Feedback tab has the WhatsApp Group section.

## Contact and Admin
- Contact Us is always visible at the bottom of the page, with tap-to-call numbers.
- The Admin Panel is separate from the student menus, opened with a PIN, and it can also open with Face ID / fingerprint.
- If a member forgets their PIN, a ready-written WhatsApp message goes to the admin. Members can login from any phone with their mobile number and PIN — one mobile number has one account.

## Where the app runs
- Website: https://gym-cell-gmc-barmer.vercel.app — opens on phone, PC, anywhere.
- An Android APK and an iPhone IPA are also available — both open this same live app.
- Any update made on the website appears in the app automatically, no reinstall needed.

Developed and Maintained by **DILIP HENGRE** 🫶

## Contact

**Dilip Hengre**
Nursing Officer

Email: [heydiliphengre@gmail.com](mailto:heydiliphengre@gmail.com)

[![Follow me on Instagram](https://img.shields.io/badge/Follow%20me%20on%20Instagram-%40dr.hengre-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/dr.hengre/)

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE).
