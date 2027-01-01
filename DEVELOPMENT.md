# GYM CELL — Development Guide

Live app: https://gmcgymcell.vercel.app · Region: Vercel `bom1` (Mumbai)

## Architecture (one page, no build step)

- **Frontend:** static files at the repo root — `index.html` plus plain
  JS/CSS (`app.js`, `app2.js`, `admin.js`, `chat.js`, `trainer.js`,
  `i18n.js`, `exercise3d.js`, `style.css`, `style2.css`, `style3.css`,
  `exercise3d.css`). No bundler; files are served as-is.
- **PWA:** `manifest.json` + `sw.js` (service worker). The shell is
  network-first with an offline cache fallback; `/api/` is never cached.
  Heavy trainer chunks (`trainer-hd-*.bin`) are cached at runtime on
  first use, not precached.
- **Backend:** Vercel serverless functions in `api/`. `api/state.js` is
  the main state/API endpoint; pure logic lives in underscore modules
  (`api/_attendance-shift.js`, `api/_competition.js`, …) so it can be
  unit-tested. Some large images are embedded as base64 chunk modules
  (`api/_poster-*.js`, `api/_trainer-transparent-*.js`, …) and served
  through rewrites (`/poster.jpg`, `/trainer-transparent.webp`,
  `/payment-qr.webp`, `/icon-1024.png`) — those URLs have no local file.
- **Storage:** Vercel Blob (`@vercel/blob`, the only dependency).
- **3D library:** exercise data is proxied from
  `cihataykas.github.io/talktofit-3d-exercises` via the
  `/exercise3d-data/:path*` rewrite; licenses in `exercise3d-licenses.txt`.
- **Android/iOS apps:** the release APK/IPA are thin wrappers that open
  the live web app full-screen. **Their native source is not in this
  repo** — only the built release assets on GitHub. Web updates reach
  installed apps automatically; do not ship a new APK for a web change.

## Setup

Requirements: Node.js >= 20 (see `engines` in `package.json`).

```sh
npm ci            # installs @vercel/blob from package-lock.json
npm test          # unit tests (node:test) for shift + competition logic
npm run check     # syntax-check sw.js + parse the JSON config files
npm run assets    # referenced-asset + binary inventory (see below)
```

To run the full app locally (including `/api/` functions and rewrites)
use the Vercel CLI: `npx vercel dev`. A plain static server can preview
the UI but API calls, rewrites and headers from `vercel.json` will not
behave like production.

## Environment variables (names only — never commit values)

Set these in the Vercel project settings (and `.env.local` for
`vercel dev`; `.env*` is git-ignored):

| Name | Used for |
|---|---|
| `ADMIN_PIN` | Admin Panel PIN |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob storage (provided by the Blob integration) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web-push admin alerts |
| `RESEND_API_KEY` / `RESEND_API_KEYS`, `BREVO_API_KEY`, `EMAIL_FROM` | Outgoing email |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Gmail fallback sending |

## Caching rules — read before changing JS/CSS

- `index.html`, legal pages, `manifest.json`, `sw.js`, and
  `payment-qr.webp` are served `no-cache, no-store` — always fresh.
- JS/CSS requested **with** a version query (`app.js?v=69`) are served
  `public, max-age=31536000, immutable`; the same file **without**
  `?v=` is `no-cache` (see the `has`/`missing` header pairs in
  `vercel.json`).
- **Therefore: every JS/CSS change must bump that file's `?v=` number
  in `index.html` AND in the `CORE` list in `sw.js`, and bump the
  `CACHE` version in `sw.js`** (currently `gym-cell-v90`). Skipping the
  bump means installed PWAs keep the old immutable copy for a year.
- Versioned trainer media (`trainer-hd-*.bin?v=…`, posters) is likewise
  immutable; unversioned media gets a 1-day cache with
  stale-while-revalidate. `/api/*` is `no-store`.

## Security headers

`vercel.json` sets `nosniff`, `X-Frame-Options: SAMEORIGIN`,
`Referrer-Policy`, HSTS, COOP `same-origin-allow-popups` (WhatsApp /
payment-app popups keep working), and a `Permissions-Policy` that
allows camera/geolocation/WebAuthn for this origin only (gallery,
attendance, biometrics) and disables microphone/payment/USB/etc.

The Content-Security-Policy is **Report-Only** on purpose: the app uses
inline scripts/handlers, the cdnjs QR library, `data:`/`blob:` images,
and the 3D proxy. Review violation reports first, then promote it to
an enforcing `Content-Security-Policy` (ideally after removing inline
handlers). See `SECURITY.md`.

## Deploying

- `git.deploymentEnabled` is `false` in `vercel.json`: **pushing to
  GitHub does not deploy.** Deploy the full source tree to Vercel and
  verify the live site afterwards.
- Always deploy/push the **complete** tree, binaries included. A
  text-only snapshot drops images, MP4s and `.bin` chunks and breaks
  the live app. Run `npm run assets` first: it lists every referenced
  asset, flags missing ones, and inventories all binary files
  (45 files, ~4 MB at the time of writing).
- After deploying, check the live app on a phone (installed PWA),
  including images and the trainer animation, before calling it done.

## Data & retention (summary)

Member records, attendance and chat are stored server-side (Vercel
Blob); mobile numbers are visible only in the Admin Panel. Gallery
photos auto-delete after 24 hours. Bug reports (with optional
screenshot) go only to the Admin Panel. See `privacy.html` for the
member-facing policy and `SECURITY.md` for reporting issues.
