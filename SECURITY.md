# Security Policy — GYM CELL

## Reporting a vulnerability

Email **heydiliphengre@gmail.com** with a description and steps to
reproduce. Please do not open a public issue for security problems,
and do not access or modify other members' data while testing.

## Scope

- Live app: https://gmcgymcell.vercel.app
- This repository (frontend, `api/` serverless functions, PWA config).

Out of scope: the third-party 3D exercise data host, WhatsApp/payment
apps, and social-engineering of members or admins.

## Handling rules for maintainers

- **Secrets live only in Vercel environment variables** (names are
  listed in `DEVELOPMENT.md`). Never commit `.env*` files, PINs, API
  keys, VAPID private keys, or Blob tokens; `.gitignore` blocks
  `.env*` but that is a safety net, not a substitute for care.
- Member mobile numbers and bug-report screenshots are Admin-Panel
  only; keep them out of public responses, logs, and screenshots.
- Gallery photos auto-delete after 24 hours; do not add longer
  retention without updating `privacy.html`.
- `/api/` responses are `no-store` and the service worker never caches
  them — keep it that way so member data is not left in device caches.
- The CSP in `vercel.json` is currently Report-Only (inline handlers +
  CDN QR library). Tighten it toward enforcing as inline code is
  removed; do not weaken the other headers (HSTS, nosniff,
  frame-ancestors/X-Frame-Options, Permissions-Policy) without a
  documented reason.
- Rotate `ADMIN_PIN` and any leaked key immediately; a key that has
  appeared in chat, a commit, or a screenshot must be treated as
  compromised.
