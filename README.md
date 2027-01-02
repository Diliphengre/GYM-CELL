# GYM CELL — Government Medical College, Barmer

This app is built for the gym at GMC Barmer, where members from different batches come to train. Its purpose is to keep attendance, member records, and gym maintenance all in one place, without any paperwork. The gym is completely free — there are no fees.

**Health & Fitness App** — `health` `fitness` `gym` `workout` `attendance` `medical-college` `gmc-barmer` `pwa` `vercel` `health-app`

**Live app:** https://gmcgymcell.vercel.app

## Screenshots

<p align="center">
  <img src="screenshots/screenshot-home.svg" width="160" alt="GYM CELL dashboard in an iPhone frame">
  <img src="screenshots/screenshot-attendance.svg" width="160" alt="GYM CELL attendance screen in an iPhone frame">
  <img src="screenshots/screenshot-workout.svg" width="160" alt="GYM CELL My Trainer screen in an iPhone frame">
  <img src="screenshots/screenshot-records.svg" width="160" alt="GYM CELL leaderboard and championship points in an iPhone frame">
  <img src="screenshots/screenshot-profile.svg" width="160" alt="GYM CELL member profile in an iPhone frame">
  <img src="screenshots/screenshot-report-bug.svg" width="160" alt="GYM CELL Report a Bug screen in an iPhone frame">
</p>

<p align="center"><i>Dashboard &nbsp;•&nbsp; Attendance &nbsp;•&nbsp; My Trainer &nbsp;•&nbsp; Leaderboard &nbsp;•&nbsp; Profile &nbsp;•&nbsp; Report a Bug</i></p>

## Download the App

The app is available as a stable release — **[GYM CELL v2.0.3](https://github.com/Diliphengre/GYM-CELL/releases/tag/v2.0.3)**. Download from the release assets:

**Android** — `gym-cell.apk`
- Works on Android 7.0 and above.
- While installing, you may need to allow installation from your browser.

**iPhone** — `gym-cell.ipa`
- The IPA is unsigned, so it is installed by sideloading: sign it with your own Apple ID using **AltStore** or **Sideloadly**, then install it on your iPhone.
- With a free Apple ID, the signing expires after 7 days and the app needs to be re-signed.
- Tested on iPhone (iOS 27.3.1).

Both apps open the live GYM CELL web app full-screen, so every update appears automatically — no reinstall needed.

## Members and Joining
- A new member sends a join request from the Join tab — with name, batch, Morning/Evening shift, designation, and mobile number.
- They become a member only after the admin approves the request.
- Every member creates their own PIN. One mobile number can have only one account, and members can log in from any phone with their mobile number and PIN. A successful manual login shows a personal greeting popup with the member's name followed by “Ji”, current streak, and shift timing.
- After login, the member's profile stays at the top of every page. A member can request a profile update (name, mobile number, batch, shift, designation) from their profile; the request goes to the Admin Panel with the old and new details side by side, and the data changes only after the admin approves it.
- The total members count is shown at the top, and the Members tab has filters by batch and shift.

## Attendance
- There is a big highlighted **Mark Attendance** button.
- Marking **IN works only within 50 metres of the gym** — the location check happens on the server, so IN cannot be marked from home. Morning shift members can mark IN from **5:00 AM to 10:00 AM IST**, and Evening shift members from **4:00 PM to 10:00 PM IST**. The Admin Panel has no fixed shift — with the Admin Panel unlocked, admin attendance can be marked at any time (the 50-metre location check still applies). **EXIT can be marked from anywhere at any time while IN**, and if a member leaves the gym area with the app open, the exit is marked automatically.
- Both In and Out options are there, and the time is recorded automatically.
- If someone stays In for more than 3 hours, an Out reminder appears.
- Every member has their own QR code, and there is a big QR poster for the gym — scanning it opens the app directly.

## Member Records
- Shows how many members are in each batch, and how many are in Morning vs Evening.
- For every member: visit days, join date, total entries, and last visit.
- **Regular Members — This Month** leaderboard uses Monthly Championship Points: 10 points per attendance day, cumulative streak bonuses (7 days +20, 15 days +40, 30 days +80), and cumulative consistency bonuses (20 days +30, 25 days +50). Ranking is by points, then attendance days, then longest streak; all three equal means a shared rank. Ranks 1–3 receive place certificates and ranks 4–10 receive Regular Member Appreciation certificates, including everyone tied at rank 3 or rank 10. A points-rules (i) button on the leaderboard explains the formula.
- Mobile numbers are visible only in the Admin Panel, not to everyone.

## My Trainer and 3D Exercise Library
- My Trainer has a Monday–Saturday 6-day plan with Sunday as a holiday/rest day, Beginner/Intermediate/Expert levels, exercise guides and videos, set logging, water counting, and progress.
- Below it, the **3D Exercise Library** has 684 exercises with search, muscle-group filters, Male/Female bodies, drag-to-rotate 3D animation, speed control, and correct-form/common-mistake views. The heavy 3D player loads only when the library is opened.

## Maintenance and Equipment
- A member can send a **Complaint** (for example, a faulty machine) or a **Demand** (for example, new equipment) through "Complaint & Demand", with a photo.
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
- Members can **Report a Bug** from the Feedback tab with a description and an optional screenshot; reports go only to the Admin Panel, where they can be marked read/resolved and replied to.

## Contact and Admin
- Contact Us is always visible at the bottom of the page, with tap-to-call numbers.
- The Admin Panel is separate from the member menus, opened with a PIN, and it can also open with Face ID / fingerprint.
- If a member forgets their PIN, a ready-written WhatsApp message goes to the admin. Members can login from any phone with their mobile number and PIN — one mobile number has one account.

## Where the app runs
- Website: https://gmcgymcell.vercel.app — opens on phone, PC, anywhere.
- An Android APK and an iPhone IPA are also available — both open this same live app.
- Any update made on the website appears in the app automatically, no reinstall needed.

Developed and Maintained by **DILIP HENGRE** 🫶

## Contact

**Dilip Hengre**
Nursing Officer

Email: [heydiliphengre@gmail.com](mailto:heydiliphengre@gmail.com)

[![Follow me on Instagram](https://img.shields.io/badge/Follow%20me%20on%20Instagram-%40dr.hengre-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/dr.hengre/)

## For Developers

- **Stack:** static PWA (no build step) + Vercel serverless functions in `api/` + Vercel Blob storage. Node.js >= 20; `npm ci`, then `npm test` (unit tests for attendance-shift and championship-points logic), `npm run check`, and `npm run assets` (referenced-asset and binary inventory — run it before every deploy/push so no image, video, or trainer chunk is dropped).
- **Full guide:** [DEVELOPMENT.md](DEVELOPMENT.md) — architecture, environment variable names, caching/version-bump rules, and deploy steps. Security reporting and data-retention notes: [SECURITY.md](SECURITY.md).
- **Android/iOS:** the release APK/IPA are thin wrappers that open this live web app; their native source is not in this repository, and web updates reach installed apps automatically without a reinstall.
- **Privacy in short:** mobile numbers are visible only in the Admin Panel, gallery photos auto-delete after 24 hours, and bug reports go only to the Admin Panel. See [privacy.html](privacy.html) in the app.

## License

The **code** in this project is licensed under the MIT License — see [LICENSE](LICENSE). Third-party 3D exercise library licenses are in [exercise3d-licenses.txt](exercise3d-licenses.txt), and the My Trainer clips are described in [trainer-videos/README.md](trainer-videos/README.md). The MIT license does not grant rights to personal photos, names/likenesses, the college/gym branding and logo, screenshots, or the payment QR in this repository — please do not reuse those.
