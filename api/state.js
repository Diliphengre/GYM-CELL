import { get, put, del } from '@vercel/blob';
import crypto from 'node:crypto';
import { PIN_CODE_TO, emailProvider, sendPinCodeEmail, sendPinForgotEmail, sendTestEmail } from './_email.js';
import { attendanceShiftStatus } from './_attendance-shift.js';
import { createHelpers } from './_helpers.js';
import { competitionBreakdown, competitionGaps, monthlyCompetition } from './_competition.js';

const PATH = 'gym-cell/state.json';
const GYM = { lat: 25.8279574, lng: 71.4003976, radius: 50 };

// Default weekly workout plan (admin can edit each day from the Admin tab;
// edits are stored in state.workout and merged over these defaults).

const uid = () => crypto.randomUUID();
const clean = (v, n = 120) => String(v ?? '').trim().slice(0, n);
const dayIST = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const prevDay = day => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const { DEFAULT_WORKOUT, WORKOUT_DAYS, workoutPlan, empty, load, PHOTO_TTL_MS, prunePhotos, save, distM, streakOf, bestStreakOf, nextDay, weekOf, memberStats, currentCompetition, leaderboard, myCompetition, streakChampions, ABUSIVE, squeeze, abusiveHit, b64url, fromB64url, cborDecode, coseToJwk, rpIdOf, checkClientData, takeChallenge, newChallenge, adminTokenOk, adminSessionOf, validPushSub, deleteBlobs, addNotification, unreadCount, feedbackUnreadCount, bugUnreadCount, hkdfExpand, hkdfExtract, vapidJwt, encryptPush, sendPushes, sendMemberChatPush, sendMemberFeedbackPush, sendMemberBugPush, joinWindowOpen, publicSettings, adminStatePayload, counts, chatPair, chatWrapKey, wrapChatPriv, unwrapChatPriv, validPubJwk, chatSummary, chatThreadMsgs, markChatDelivered, pruneChats, sortedNotices, escHtml, trainerOf, trainerPayload, publicState } = createHelpers({ PATH, GYM, uid, dayIST, prevDay });

const phone10 = v => String(v || '').replace(/\D/g, '').slice(-10);
// PIN / email-code hashing (audit fix): scrypt slow KDF for everything
// new. Legacy salted-SHA256 hashes still verify, and are transparently
// upgraded to scrypt on the next successful login / admin verify /
// PIN set, so nobody is locked out by the change. Successful verifies
// are cached briefly in-process (admin actions re-check the PIN), the
// cache key is a hash, never the PIN itself.
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };
const legacyHashPin = (pin, salt) => crypto.createHash('sha256').update(salt + ':' + pin).digest('hex');
function pinFields(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), salt, SCRYPT.keylen,
    { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 }).toString('hex');
  return { pinSalt: salt, pinHash: `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${derived}` };
}
const pinNeedsUpgrade = person => !!(person && person.pinHash && person.pinSalt &&
  !String(person.pinHash).startsWith('scrypt$'));
const pinVerifyCache = new Map();
function pinOk(person, pin) {
  if (!person || !person.pinHash || !person.pinSalt) return false;
  const value = String(pin || '');
  const cacheKey = crypto.createHash('sha256')
    .update(person.pinSalt + ':' + person.pinHash + ':' + value).digest('hex');
  const cached = pinVerifyCache.get(cacheKey);
  if (cached && cached > Date.now()) return true;
  let ok = false;
  const stored = String(person.pinHash);
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    const N = Number(parts[1]), r = Number(parts[2]), pp = Number(parts[3]);
    const expected = Buffer.from(parts[4] || '', 'hex');
    // Bound parameters so a corrupt/tampered record cannot DoS login.
    if (parts.length === 5 && Number.isInteger(N) && N >= 1024 && N <= 65536 && (N & (N - 1)) === 0 &&
        r >= 1 && r <= 16 && pp >= 1 && pp <= 4 && expected.length >= 16 && expected.length <= 64) {
      try {
        const derived = crypto.scryptSync(value, person.pinSalt, expected.length,
          { N, r, p: pp, maxmem: 128 * 1024 * 1024 });
        ok = crypto.timingSafeEqual(derived, expected);
      } catch { ok = false; }
    }
  } else {
    const a = Buffer.from(legacyHashPin(value, person.pinSalt));
    const b = Buffer.from(stored);
    ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (ok) {
    if (pinVerifyCache.size > 200) pinVerifyCache.clear();
    pinVerifyCache.set(cacheKey, Date.now() + 60 * 1000);
  }
  return ok;
}
// Admin PIN: env var until changed in-app, then salted hash in state
// (Dilip, 2026-12-30 — change needs old PIN + emailed code).
function adminPinOk(s, pin) {
  if (s && s.adminPinHash && s.adminPinSalt)
    return pinOk({ pinHash: s.adminPinHash, pinSalt: s.adminPinSalt }, pin);
  return !!(process.env.ADMIN_PIN && String(pin || '') === process.env.ADMIN_PIN);
}
// Upgrade a legacy admin hash in place after a successful verify.
// Returns true when state changed (caller saves). The env-var fallback
// is never frozen into state, so rotating ADMIN_PIN still works.
function upgradeAdminPinHash(s, pin) {
  if (s && pinNeedsUpgrade({ pinHash: s.adminPinHash, pinSalt: s.adminPinSalt }) && adminPinOk(s, pin)) {
    const f = pinFields(String(pin));
    s.adminPinHash = f.pinHash; s.adminPinSalt = f.pinSalt;
    return true;
  }
  return false;
}
// --- Member session cookie + CSRF (audit fix) ---
// Login sets an HttpOnly cookie (JS cannot read it) plus a readable
// CSRF cookie. Bearer/body tokens keep working for the installed
// Android app and old copies; CSRF is required only when the cookie
// alone authenticated a state-changing member action, because an
// explicit Authorization header cannot be forged cross-site.
const SESSION_COOKIE = 'gymcell_session';
const CSRF_COOKIE = 'gymcell_csrf';
const csrfForToken = raw => crypto.createHash('sha256').update('gymcell-csrf:' + String(raw)).digest('hex');
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setSessionCookies(req, res, raw) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = proto === 'https' || (!proto && !/^(localhost|127\.)/.test(String(req.headers.host || '')));
  const base = '; Path=/; SameSite=Lax; Max-Age=' + (30 * 24 * 3600) + (secure ? '; Secure' : '');
  res.setHeader('Set-Cookie', [
    SESSION_COOKIE + '=' + encodeURIComponent(raw) + base + '; HttpOnly',
    CSRF_COOKIE + '=' + csrfForToken(raw) + base,
  ]);
}
function clearSessionCookies(req, res) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = proto === 'https' || (!proto && !/^(localhost|127\.)/.test(String(req.headers.host || '')));
  const base = '; Path=/; SameSite=Lax; Max-Age=0' + (secure ? '; Secure' : '');
  res.setHeader('Set-Cookie', [SESSION_COOKIE + '=' + base + '; HttpOnly', CSRF_COOKIE + '=' + base]);
}
// --- Lockout buckets (audit fix) ---
// Primary key combines IP + account so one attacker (or one shared
// college NAT address) cannot easily lock the real owner out from
// everywhere; a second, much higher-threshold account/IP bucket still
// stops IP-rotating brute force. Keys are hashed, buckets self-clean.
const bucketKey = (...parts) => crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32);
function pruneFailBuckets(store) {
  const now = Date.now();
  for (const k of Object.keys(store))
    if (!(store[k].until > now) && now - (store[k].at || 0) > 24 * 3600 * 1000) delete store[k];
  const keys = Object.keys(store);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete store[k];
}
const failLockLeft = (store, key) => {
  const f = store[key];
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
};
function recordFail(store, key, threshold) {
  const now = Date.now();
  let f = store[key] || { n: 0, until: 0, level: 0, since: now };
  if (now - (f.since || now) > 3600 * 1000 && !(f.until > now)) f = { n: 0, until: 0, level: f.level || 0, since: now };
  f.n = (f.n || 0) + 1; f.at = now;
  if (f.n >= threshold) {
    f.level = (f.level || 0) + 1; f.n = 0; f.since = now;
    f.until = now + Math.min(30, 5 * f.level) * 60 * 1000;
  }
  store[key] = f;
  pruneFailBuckets(store);
  return f;
}
// --- Public-action rate limit + honeypot (audit fix) ---
// Hashed per-IP (or per-member when logged in) fixed-window buckets in
// state with cleanup. Limits are generous for a shared college NAT;
// they stop scripted flooding, not a hostel full of real students.
function publicRateOk(s, action, who, limit, windowMs) {
  if (!s.publicRate || typeof s.publicRate !== 'object') s.publicRate = {};
  const now = Date.now();
  for (const k of Object.keys(s.publicRate))
    if (s.publicRate[k].resetAt <= now) delete s.publicRate[k];
  const key = bucketKey(action, who);
  const bucket = s.publicRate[key] || { n: 0, resetAt: now + windowMs };
  if (bucket.n >= limit) { s.publicRate[key] = bucket; return false; }
  bucket.n++;
  s.publicRate[key] = bucket;
  const keys = Object.keys(s.publicRate);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete s.publicRate[k];
  return true;
}
const honeypotHit = b => typeof b.website === 'string' && b.website.trim().length > 0;
const validPin = pin => /^\d{4}$/.test(String(pin || ''));
// Single active member session (Dilip, 2026-12-31): a member account stays
// logged in on only ONE device. A successful manual login on a new device
// revokes every earlier session of that member server-side. Revoked
// sessions are kept (until their original expiry) only as tombstones so
// the old device can be told why it was logged out; they give no access.
// No device lock: login is still allowed from any phone with mobile + PIN.
const SESSION_REVOKED_MSG = 'You were logged out because your account was logged in on another device.';
const tokenHashOf = token => crypto.createHash('sha256').update(String(token)).digest('hex');
function liveSessions(s) {
  const now = Date.now();
  s.sessions = (s.sessions || []).filter(x => Date.parse(x.expiresAt) > now);
  return s.sessions;
}
function authMember(s, token) {
  if (!token) return null;
  const sess = liveSessions(s).find(x => x.tokenHash === tokenHashOf(token) && !x.revoked);
  if (!sess) return null;
  return s.members.find(m => m.id === sess.memberId) || null;
}
function authSession(s, token) {
  if (!token) return null;
  const sess = liveSessions(s).find(x => x.tokenHash === tokenHashOf(token) && !x.revoked);
  if (!sess) return null;
  const member = s.members.find(m => m.id === sess.memberId) || null;
  if (!member) return null;
  return { sess, member };
}
function sessionWasRevoked(s, token) {
  if (!token) return false;
  return liveSessions(s).some(x => x.tokenHash === tokenHashOf(token) && x.revoked);
}
// Duplicate mobile: one mobile number = one account (approved or pending).
function phoneTaken(s, phone, excludeMemberId = '') {
  const ph = phone10(phone);
  if (ph.length < 10) return false;
  if (s.members.some(m => m.id !== excludeMemberId && phone10(m.phone) === ph)) return true;
  if (s.joinRequests.some(r => r.status === 'pending' && phone10(r.phone) === ph)) return true;
  if ((s.profileRequests || []).some(r => r.status === 'pending' && r.memberId !== excludeMemberId && phone10(r.new && r.new.phone) === ph)) return true;
  return false;
}
// Abusive-word check for chat (English + Roman Hindi). Normalises leet
// spellings (f*ck, f u c k, fuuuck, m@darch0d) but matches whole words /
// joined letter-runs so ordinary words (class, assignment) are not blocked.
const MAX_NOTICE_IMAGE_BYTES = 600 * 1024;
function validNoticeImage(v, label = 'Notice image', maxBytes = MAX_NOTICE_IMAGE_BYTES) {
  if (v === undefined || v === null || v === '') return { image: '' };
  if (typeof v !== 'string') return { error: `${label} must be a JPEG, PNG or WebP image.` };
  const m = v.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m) return { error: `${label} must be a JPEG, PNG or WebP image.` };
  let buf;
  try { buf = Buffer.from(m[2], 'base64'); } catch { return { error: `${label} could not be read. Please choose the image again.` }; }
  if (!buf.length) return { error: `${label} could not be read. Please choose the image again.` };
  if (buf.length > maxBytes)
    return { error: `${label} is too large. Please use a smaller image (the app compresses photos automatically).` };
  const type = m[1];
  const magicOk =
    (type === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
    (type === 'png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) ||
    (type === 'webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  if (!magicOk) return { error: `${label} must be a JPEG, PNG or WebP image.` };
  return { image: v, buf, type: 'image/' + type };
}
// Notice PDF (Dilip, 2026-12-30): stored as its own private Blob file,
// never inside the state JSON, so notices stay light. Max 3 MB
// (base64 in the request must stay under the platform limit).
const PDF_MAX = 3 * 1024 * 1024;
function decodeNoticePdf(pdf) {
  if (!pdf || typeof pdf !== 'object') return { error: 'Please choose a PDF file.' };
  const name = clean(pdf.name, 120) || 'notice.pdf';
  const m = String(pdf.data || '').match(/^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return { error: 'Only PDF files are allowed for the notice PDF.' };
  const buf = Buffer.from(m[1], 'base64');
  if (!buf.length || buf.toString('ascii', 0, 4) !== '%PDF')
    return { error: 'This file is not a valid PDF.' };
  if (buf.length > PDF_MAX)
    return { error: 'PDF is too large. Please choose a PDF smaller than 3 MB.' };
  return { name: name.toLowerCase().endsWith('.pdf') ? name : name + '.pdf', buf };
}
async function storeNoticePdf(noticeId, pdf) {
  const path = 'gym-cell/pdfs/' + noticeId + '.pdf';
  await put(path, pdf.buf, { access: 'private', allowOverwrite: true, contentType: 'application/pdf' });
  return { name: pdf.name, size: pdf.buf.length, path };
}
async function deleteNoticePdf(notice) {
  if (notice && notice.pdf && notice.pdf.path) { try { await del(notice.pdf.path); } catch {} }
}
function validPerson(b) {
  const p = {
    name: clean(b.name, 80), batch: clean(b.batch, 10), shift: clean(b.shift, 20),
    designation: clean(b.designation, 60), phone: phone10(b.phone)
  };
  if (!p.name) return { error: 'Name is required.' };
  if (p.batch && !/^\d{4}$/.test(p.batch)) return { error: 'Batch must be a year like 2024, or leave it blank.' };
  if (!['Morning', 'Evening'].includes(p.shift)) return { error: 'Select Morning or Evening shift.' };
  if (!p.designation) return { error: 'Designation is required.' };
  if (!/^[6-9]\d{9}$/.test(p.phone)) return { error: 'Enter a valid 10-digit mobile number after +91 (starting with 6, 7, 8 or 9).' };
  return { p };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const s0 = await load();
      const cookieTok = parseCookies(req)[SESSION_COOKIE] || '';
      const picId = req.query && req.query.pic;
      if (picId) {
        const tok2 = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || cookieTok;
        if (!authSession(s0, tok2)) return res.status(403).json(sessionWasRevoked(s0, tok2)
          ? { error: SESSION_REVOKED_MSG, code: 'SESSION_REVOKED', sessionRevoked: true } : { error: 'Members only.' });
        const member = (s0.members || []).find(m => m.id === String(picId));
        if (!member || !member.profilePic || !member.profilePic.path)
          return res.status(404).json({ error: 'Photo not found.' });
        const r = await get(member.profilePic.path, { access: 'private', useCache: false });
        if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'Photo not found.' });
        const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
        res.setHeader('Content-Type', member.profilePic.type || 'image/jpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // no-store: photo badalte hi nayi photo dikhe, purani cached nahi.
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(200).send(buf);
      }
      // Notice / maintenance images are served one by one, never inside
      // the state JSON (review fix: state was 267 KB every 25 s refresh).
      const sendDataImage = (dataUrl) => {
        const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
        if (!m) return res.status(404).json({ error: 'Photo not found.' });
        res.setHeader('Content-Type', m[1]);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=86400');
        return res.status(200).send(Buffer.from(m[2], 'base64'));
      };
      const noticeImgId = req.query && req.query.noticeImg;
      if (noticeImgId) {
        const notice = (s0.notices || []).find(n => n.id === String(noticeImgId));
        if (!notice || !notice.image) return res.status(404).json({ error: 'Photo not found.' });
        return sendDataImage(notice.image);
      }
      const maintImgId = req.query && req.query.maintImg;
      if (maintImgId) {
        const tokM = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || cookieTok;
        if (!authSession(s0, tokM)) return res.status(403).json(sessionWasRevoked(s0, tokM)
          ? { error: SESSION_REVOKED_MSG, code: 'SESSION_REVOKED', sessionRevoked: true } : { error: 'Members only.' });
        const entry = (s0.maintenance || []).find(m => m.id === String(maintImgId));
        if (!entry || !entry.image) return res.status(404).json({ error: 'Photo not found.' });
        return sendDataImage(entry.image);
      }
      const galleryImgId = req.query && req.query.galleryImg;
      if (galleryImgId) {
        const tokG = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || cookieTok;
        if (!authSession(s0, tokG)) return res.status(403).json(sessionWasRevoked(s0, tokG)
          ? { error: SESSION_REVOKED_MSG, code: 'SESSION_REVOKED', sessionRevoked: true } : { error: 'Members only.' });
        const ph = (s0.photos || []).find(x => x.id === String(galleryImgId));
        if (!ph) return res.status(404).json({ error: 'Photo not found.' });
        if (ph.imagePath) {
          const r = await get(ph.imagePath, { access: 'private', useCache: false });
          if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'Photo not found.' });
          const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
          res.setHeader('Content-Type', ph.imageType || 'image/jpeg');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'private, no-store');
          return res.status(200).send(buf);
        }
        if (ph.image) return sendDataImage(ph.image);
        return res.status(404).json({ error: 'Photo not found.' });
      }
      const pdfId = req.query && req.query.pdf;
      if (pdfId) {
        const notice = (s0.notices || []).find(n => n.id === String(pdfId));
        if (!notice || !notice.pdf || !notice.pdf.path)
          return res.status(404).json({ error: 'PDF not found.' });
        const r = await get(notice.pdf.path, { access: 'private', useCache: false });
        if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'PDF not found.' });
        const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', 'inline; filename="' + String(notice.pdf.name || 'notice.pdf').replace(/"/g, '') + '"');
        return res.status(200).send(buf);
      }
      const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || cookieTok;
      const sess0 = authSession(s0, tok);
      // Legacy Bearer login migration: set HttpOnly cookie so the
      // frontend can delete the localStorage token after this load.
      if (sess0 && tok && tok !== cookieTok) setSessionCookies(req, res, tok);
      if (sess0 && markChatDelivered(s0, sess0.member)) await save(s0);
      const stateOut = publicState(s0, sess0 ? sess0.member : null);
      // Old device refresh: tell it clearly it was logged out from
      // another device, so the app clears the saved login + message.
      if (!sess0 && sessionWasRevoked(s0, tok)) {
        stateOut.sessionRevoked = true;
        stateOut.sessionRevokedMessage = SESSION_REVOKED_MSG;
      }
      return res.status(200).json(stateOut);
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const s = await load();
    const admin = () => adminPinOk(s, b.pin) || !!adminSessionOf(s, b.adminToken);
    // Admin PIN rate limit on the server (review fix): the PIN pad lock
    // is only on the phone, direct API guesses must also stop.
    const clientIp = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim().slice(0, 60);
    if (!s.adminFails || typeof s.adminFails !== 'object') s.adminFails = {};
    const explicitToken = b.token || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const token = explicitToken || parseCookies(req)[SESSION_COOKIE] || '';
    const cookieAuth = !explicitToken && !!token;
    const authSess = authSession(s, token);
    const me = authSess ? authSess.member : null;
    const revokedHere = !me && sessionWasRevoked(s, token);
    const needMember = () => { if (!me) { res.status(403).json(revokedHere
      ? { error: SESSION_REVOKED_MSG, code: 'SESSION_REVOKED', sessionRevoked: true }
      : { error: 'Members only. Please join and login first.' }); return true; } return false; };
    const needAdmin = () => { if (!admin()) { res.status(403).json({ error: 'Wrong admin PIN.' }); return true; } return false; };
    let stripEchoImageId = '';
    const pendingPush = [];
    const notify = (type, title, body) => pendingPush.push(addNotification(s, type, title, body));
    // Who is in the Admin Panel (asked at every admin login, Dilip
    // 2026-12-30): every approve/reject/action is stamped with that
    // name + time on the item itself, in Recent admin actions, and in
    // Notifications (no push for your own action).
    const ADMIN_NAMES = ['Dilip Hengre', 'Dr. Anoop Singh Gurjar', 'Dr. Yog Prakash Bairwa'];
    // Identity bound into the admin token session wins over whatever
    // the client claims; PIN-only fallback keeps the chosen name.
    const adminSession = adminSessionOf(s, b.adminToken);
    const adminName = () => {
      if (adminSession && ADMIN_NAMES.includes(adminSession.identity)) return adminSession.identity;
      return ADMIN_NAMES.includes(clean(b.adminName, 60)) ? clean(b.adminName, 60) : 'Admin';
    };
    const adminFailKeys = [bucketKey('admin', clientIp, adminName()), bucketKey('admin-ip', clientIp)];
    const adminLockLeft = () => Math.max(failLockLeft(s.adminFails, adminFailKeys[0]),
      failLockLeft(s.adminFails, adminFailKeys[1]));
    const logAdmin = (text) => {
      if (!Array.isArray(s.adminLog)) s.adminLog = [];
      const at = new Date().toISOString();
      s.adminLog.unshift({ id: uid(), text, by: adminName(), at });
      s.adminLog = s.adminLog.slice(0, 50);
      addNotification(s, 'admin', text, 'By ' + adminName() + '.');
      return at;
    };

    // Count wrong Admin PIN guesses before the action runs (awaited, so
    // parallel guesses cannot slip past the counter as easily).
    const ADMIN_ACTIONS = new Set(['complaintApprove','complaintReject','complaintImage','adminState',
      'adminRegOptions','adminRegVerify','adminCredDelete','profileUpdateDecide','adminChatUnblock','adminPinAuth','adminTokenRevoke','adminBindIdentity',
      'editMemberPhone','approve','reject','addMember','deleteMember','memberPinReset','noticeAdd',
      'noticeEdit','noticePin','noticeDelete','maintenanceAdd','maintenanceEdit','maintenanceDelete',
      'equipmentAdd','equipmentEdit','equipmentDelete','workoutSave','workoutReset','photoDelete',
      'setWhatsapp','setJoinWindow','notifMarkRead','pushSubscribe','pushUnsubscribe','pushTest','adminEmailTest',
      'adminPinChangeRequest','adminPinChangeConfirm','dangerDelete','dangerView','photoGet','complaintDelete','feedbackDelete','feedbackMarkSeen','feedbackReply','bugImage','bugStatus','bugReply','bugDelete']);
    if (ADMIN_ACTIONS.has(b.action) && b.pin && !adminSession) {
      const left = adminLockLeft();
      if (left) return res.status(429).json({ error: 'Too many wrong PIN tries. Please wait ' + left + ' seconds and try again.' });
      if (!adminPinOk(s, b.pin)) {
        recordFail(s.adminFails, adminFailKeys[0], 5);
        recordFail(s.adminFails, adminFailKeys[1], 20);
        await save(s);
        return res.status(403).json({ error: 'Wrong admin PIN.' });
      }
      delete s.adminFails[adminFailKeys[0]];
      // Transparent scrypt upgrade; save now so read-only admin
      // actions (adminState) also persist it.
      if (upgradeAdminPinHash(s, b.pin)) await save(s);
    }
    // CSRF: only cookie-authenticated member mutations need the
    // double-submit header/field. Bearer/body-token and PIN/admin
    // requests are not forgeable cross-site and stay compatible.
    const CSRF_ACTIONS = new Set(['logout', 'attendance', 'complaintAdd', 'feedbackAdd', 'bugAdd',
      'feedbackReplySeen', 'bugReplySeen', 'chatPreKey', 'chatKeyClaim', 'chatKeySet',
      'memberPushSubscribe', 'memberPushUnsubscribe', 'chatAbuseReport', 'chatBlock', 'chatUnblock', 'photoDelete',
      'chatRequestDecide', 'chatSend', 'chatThread', 'profileUpdateRequest', 'profileUpdateCancel',
      'profilePicSet', 'profilePicRemove', 'photoAdd', 'photoLike', 'trainerSetAdd', 'trainerSetDelete',
      'trainerBodySave', 'trainerWater', 'trainerLevel', 'trainerTaskStart', 'trainerTaskDone']);
    if (cookieAuth && me && CSRF_ACTIONS.has(b.action)) {
      const sent = String(req.headers['x-csrf-token'] || b.csrfToken || '');
      const expected = csrfForToken(token);
      const sentBuf = Buffer.from(sent), expBuf = Buffer.from(expected);
      if (sentBuf.length !== expBuf.length || !crypto.timingSafeEqual(sentBuf, expBuf))
        return res.status(403).json({ error: 'Session check failed. Please reopen the app and try again.', code: 'CSRF' });
    }
    // Single active session: a revoked (old-device) token gets no member
    // action at all. Login/join/logout and Admin actions (own PIN/Face ID)
    // are exempt, so the member can login again and Admin is unaffected.
    const REVOKED_EXEMPT = new Set(['login', 'join', 'logout', 'setPin', 'adminPinAuth', 'adminTokenRevoke',
      'adminAuthOptions', 'adminAuthVerify', 'adminRegOptions', 'adminRegVerify',
      'adminBindIdentity', 'adminCredDelete', 'adminState', 'adminEmailTest', 'adminPinChangeRequest',
      'adminPinChangeConfirm', 'adminPinForgotRequest', 'adminPinForgotConfirm']);
    if (revokedHere && !REVOKED_EXEMPT.has(b.action) && !ADMIN_ACTIONS.has(b.action))
      return res.status(403).json({ error: SESSION_REVOKED_MSG, code: 'SESSION_REVOKED', sessionRevoked: true });
    switch (b.action) {
      case 'join': {
        if (honeypotHit(b)) return res.status(200).json({ ok: true, state: publicState(s, me) });
        if (!joinWindowOpen(s))
          return res.status(403).json({ error: 'Join window is closed. New join requests are not being accepted right now.' });
        if (s.joinRequests.filter(r => r.status === 'pending').length >= 100)
          return res.status(400).json({ error: 'Too many join requests are already pending. Please tell the IC Gym Cell directly.' });
        const { p, error } = validPerson(b);
        if (error) return res.status(400).json({ error });
        if (phoneTaken(s, p.phone))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        if (!validPin(b.memberPin)) return res.status(400).json({ error: 'Create a 4-digit PIN (numbers only). You will use it with your mobile number to login.' });
        if (!publicRateOk(s, 'join', clientIp, 20, 3600 * 1000))
          return res.status(429).json({ error: 'Too many join requests from this network. Please wait some time and try again.' });
        s.joinRequests.push({ id: uid(), ...p, ...pinFields(String(b.memberPin)), status: 'pending', createdAt: new Date().toISOString() });
        const decidedReq = s.joinRequests.filter(r => r.status !== 'pending');
        if (decidedReq.length > 100) { const drop = new Set(decidedReq.slice(0, decidedReq.length - 100));
          s.joinRequests = s.joinRequests.filter(r => !drop.has(r)); }
        notify('join', 'New join request', p.name + ' has sent a join request. Open the Admin Panel to approve.');
        break;
      }

      case 'login': {
        const ph = phone10(b.phone);
        if (ph.length < 10) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
        if (!validPin(b.memberPin)) return res.status(400).json({ error: 'Enter your 4-digit PIN.' });
        if (!s.loginFails || typeof s.loginFails !== 'object') s.loginFails = {};
        pruneFailBuckets(s.loginFails);
        const loginKeys = [bucketKey('login', clientIp, ph), bucketKey('login-phone', ph)];
        const lockLeft = Math.max(failLockLeft(s.loginFails, loginKeys[0]),
          failLockLeft(s.loginFails, loginKeys[1]));
        if (lockLeft)
          return res.status(429).json({ error: 'Too many wrong tries. Please wait ' + lockLeft + ' seconds and try again.' });
        const member = s.members.find(m => phone10(m.phone) === ph);
        if (!member) return res.status(403).json({ error: 'This mobile number is not an approved member yet. Please send a Join request first.' });
        if (!member.pinHash) return res.status(403).json({ error: 'Your PIN is not set yet. Please contact IC Gym Cell to set your PIN.' });
        if (!pinOk(member, String(b.memberPin))) {
          recordFail(s.loginFails, loginKeys[0], 5);
          recordFail(s.loginFails, loginKeys[1], 25);
          await save(s);
          return res.status(403).json({ error: 'Incorrect PIN. Please try again.' });
        }
        delete member.deviceHash; // clear any old device binding
        delete s.loginFails[loginKeys[0]]; delete s.loginFails[loginKeys[1]];
        if (pinNeedsUpgrade(member)) Object.assign(member, pinFields(String(b.memberPin)));
        const raw = crypto.randomBytes(32).toString('hex');
        if (!Array.isArray(s.sessions)) s.sessions = [];
        s.sessions = s.sessions.filter(x => Date.parse(x.expiresAt) > Date.now());
        // Single active session (Dilip, 2026-12-31): this successful login
        // becomes the ONLY live session. Every earlier session of this
        // member is revoked server-side right now; the old device is
        // logged out on its next refresh/action with a clear message.
        // A wrong PIN never reaches here, so it cannot kick anyone out.
        const revokedAt = new Date().toISOString();
        for (const x of s.sessions)
          if (x.memberId === member.id && !x.revoked) { x.revoked = 'other-device'; x.revokedAt = revokedAt; }
        // Push alerts follow the live session only: drop this member's old
        // push subscriptions; the device that just logged in re-registers
        // its own subscription silently from the app.
        if (Array.isArray(s.memberPushSubs))
          s.memberPushSubs = s.memberPushSubs.filter(x => x.memberId !== member.id);
        s.sessions.push({ tokenHash: tokenHashOf(raw),
          memberId: member.id, expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString() });
        // Keep only the newest few revoked tombstones per member.
        const myRevoked = s.sessions.filter(x => x.memberId === member.id && x.revoked);
        if (myRevoked.length > 10) { const drop = new Set(myRevoked.slice(0, myRevoked.length - 10));
          s.sessions = s.sessions.filter(x => !drop.has(x)); }
        await save(s);
        setSessionCookies(req, res, raw);
        return res.status(200).json({ ok: true, token: raw, csrfToken: csrfForToken(raw), state: publicState(s, member) });
      }
      case 'setPin': {
        // Closed: PIN is created at Join time only. Forgot PIN -> admin
        // resets it from the Admin Panel.
        return res.status(403).json({ error: 'PIN is created when you join. Forgot your PIN? Contact IC Gym Cell.' });
      }
      case 'logout': {
        if (token) {
          const th = crypto.createHash('sha256').update(String(token)).digest('hex');
          s.sessions = (s.sessions || []).filter(x => x.tokenHash !== th);
        }
        await save(s);
        clearSessionCookies(req, res);
        return res.status(200).json({ ok: true, state: publicState(s) });
      }
      case 'attendance': {
        if (needMember()) return;
        const member = me; // attendance only for yourself
        if (b.memberId && b.memberId !== me.id)
          return res.status(403).json({ error: 'You can mark attendance only for yourself.' });
        let open = s.visits.find(v => v.memberId === member.id && !v.outAt);
        const now = new Date().toISOString();
        // Forgot OUT yesterday: close that old visit at the end of its
        // IST day so today's IN is a fresh entry (review fix).
        if (open && !b.out && dayIST(open.inAt) !== dayIST(now)) {
          const d0 = new Date(dayIST(open.inAt) + 'T18:29:00.000Z'); // 23:59 IST
          open.outAt = d0.toISOString(); open.autoOut = true; open = null;
        }
        if (b.out && !open)
          return res.status(400).json({ error: 'You are not IN right now, so EXIT cannot be marked. Mark IN at the gym first.' });
        const lat = Number(b.lat), lng = Number(b.lng);
        const hasLoc = isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
        const d = hasLoc ? Math.round(distM(lat, lng, GYM.lat, GYM.lng)) : null;
        const accuracy = b.accuracy === undefined || b.accuracy === null ? null : Number(b.accuracy);
        const saneAccuracy = accuracy !== null && isFinite(accuracy) && accuracy >= 0 && accuracy <= 10000
          ? Math.round(accuracy) : null;
        if (open) {
          // EXIT: no location condition at all (Dilip, 2026-12-30) — a
          // member who has left can always mark out, from anywhere.
          // b.auto marks the app's automatic exit on leaving the area.
          open.outAt = now;
          if (d !== null) open.outDistance = d;
          if (saneAccuracy !== null) open.outAccuracy = saneAccuracy;
          if (b.auto) open.autoOut = true;
          await save(s);
          return res.status(200).json({ ok: true, type: b.auto ? 'auto-out' : 'out', member: member.name, distance: d, state: publicState(s, me) });
        }
        // IN: only in the member's own shift window (IST), checked here
        // on the server. EXIT above is never blocked by shift timing.
        // Admin Panel exemption (Dilip, 2027-01-02): no fixed shift for
        // admin — a valid Admin Panel session (PIN/Face ID token, never
        // a bare PIN guess) may mark IN at any time. The 50 m location
        // check below still applies; members are unchanged.
        const shiftStatus = attendanceShiftStatus(member.shift, new Date(now),
          { isAdmin: !!adminSession });
        if (!shiftStatus.allowed) return res.status(400).json({ error: shiftStatus.message });
        // IN: only within the gym radius, checked here on the server.
        if (!hasLoc) return res.status(400).json({ error: 'Location is required to mark IN. Please allow location and try again.' });
        // Absurd GPS accuracy means the 50 m check is meaningless
        // (indoor fixes are usually well under this; 150 m is generous).
        if (accuracy !== null && saneAccuracy === null)
          return res.status(400).json({ error: 'Location accuracy could not be read. Please wait a few seconds for GPS and try again.' });
        if (saneAccuracy !== null && saneAccuracy > 150)
          return res.status(400).json({ error: 'GPS accuracy is too low right now (about ' + saneAccuracy + ' m). Please step near a window or open area, wait a few seconds, and try IN again.' });
        if (d > GYM.radius) return res.status(400).json({ error: `You are ${d} m from the gym. IN can be marked only within ${GYM.radius} m of the gym location.` });
        s.visits.push({ id: uid(), memberId: member.id, inAt: now, outAt: null, inDistance: d,
          ...(saneAccuracy !== null ? { inAccuracy: saneAccuracy } : {}) });
        await save(s);
        return res.status(200).json({ ok: true, type: 'in', member: member.name, distance: d, state: publicState(s, me) });
      }
      case 'myCertificate': {
        if (needMember()) return;
        const ym = clean(b.ym, 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym))
          return res.status(400).json({ error: 'Please choose a month.' });
        const curYm = dayIST(new Date().toISOString()).slice(0, 7);
        if (ym > curYm) return res.status(400).json({ error: 'That month has not come yet. Please choose this month or a previous month.' });
        const ranked = monthlyCompetition(s.members || [], s.visits || [], ym, dayIST, bestStreakOf);
        // Certificate icon / My Certificate: rank 1-3 place certificate,
        // rank 4-10 appreciation certificate. Shared rank at the boundary
        // means everyone with that rank is eligible.
        const targetId = clean(b.memberId, 60) || me.id;
        const target = (s.members || []).find(m => m.id === targetId);
        if (!target) return res.status(404).json({ error: 'Member not found.' });
        const mine = ranked.find(x => x.memberId === target.id) || null;
        const breakdown = mine ? mine.breakdown : competitionBreakdown(0, 0);
        return res.json({ certificate: {
          ym, eligible: !!(mine && mine.eligible), rank: mine ? mine.rank : 0,
          certificateType: mine ? mine.certificateType : 'none',
          name: target.name, batch: target.batch || '', shift: target.shift || '', designation: target.designation || '',
          days: mine ? mine.days : 0, entries: mine ? mine.entries : 0,
          streak: mine ? mine.longestStreak : 0, longestStreak: mine ? mine.longestStreak : 0,
          points: breakdown.points, breakdown,
          ...competitionGaps(ranked, mine) } });
      }
      case 'complaintAdd': {
        if (honeypotHit(b)) return res.status(200).json({ ok: true, state: publicState(s, me) });
        if (!Array.isArray(s.complaints)) s.complaints = [];
        if (s.complaints.filter(c => c.status === 'pending').length >= 100)
          return res.status(400).json({ error: 'Too many complaints and demands are already pending. Please tell the IC Gym Cell directly.' });
        if (String(b.name || '').length > 80 || String(b.machine || '').length > 120 || String(b.detail || '').length > 1000)
          return res.status(400).json({ error: 'Please keep your name, item name and detail shorter.' });
        const type = b.type === 'demand' ? 'demand' : 'complaint';
        let name = clean(b.name, 80), batch = clean(b.batch, 10), shift = clean(b.shift, 20), designation = '';
        const machine = clean(b.machine, 120), detail = clean(b.detail, 1000);
        if (batch && !/^\d{4}$/.test(batch)) return res.status(400).json({ error: 'Batch must be a 4-digit year, for example 2024, or leave it blank.' });
        if (shift && !['Morning', 'Evening'].includes(shift)) shift = '';
        let phone = '';
        if (clean(b.phone, 20)) {
          let digits = String(b.phone).replace(/\D/g, '');
          if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
          else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
          if (!/^[6-9]\d{9}$/.test(digits)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number after +91 (starting with 6, 7, 8 or 9), or leave it blank.' });
          phone = digits;
        }
        // Logged-in member: details come from their own member record.
        if (me) { name = me.name; batch = me.batch || ''; shift = me.shift || ''; designation = me.designation || ''; phone = phone10(me.phone); }
        if (!name) return res.status(400).json({ error: 'Your name is required.' });
        if (!machine) return res.status(400).json({ error: type === 'demand' ? 'Please write what you are demanding.' : 'Machine / equipment name is required.' });
        if (!detail) return res.status(400).json({ error: type === 'demand' ? 'Please describe your demand.' : 'Please describe the problem.' });
        const { image, error: imageError } = validNoticeImage(b.image, 'Complaint photo', 300 * 1024);
        if (imageError) return res.status(400).json({ error: imageError });
        if (!publicRateOk(s, 'complaintAdd', me ? 'member:' + me.id : clientIp, 20, 3600 * 1000))
          return res.status(429).json({ error: 'Too many complaints/demands sent. Please wait some time and try again.' });
        const complaint = { id: uid(), type, name, batch, shift, designation, memberId: me ? me.id : '', machine, detail, phone, status: 'pending', createdAt: new Date().toISOString() };
        if (image) complaint.image = image;
        s.complaints.unshift(complaint);
        s.complaints = s.complaints.slice(0, 200);
        notify('complaint', type === 'demand' ? 'New demand received' : 'New complaint received',
          'A member ' + type + ' about ' + machine + ' is waiting in the Admin Panel.');
        break;
      }
      case 'complaintImage': {
        if (needAdmin()) return;
        const c = (s.complaints || []).find(x => x.id === b.id);
        if (!c || !c.image) return res.status(404).json({ error: 'Photo not found.' });
        return res.status(200).json({ ok: true, image: c.image });
      }
      case 'complaintApprove': case 'complaintReject': {
        if (needAdmin()) return;
        if (!Array.isArray(s.complaints)) s.complaints = [];
        const c = s.complaints.find(x => x.id === b.id && x.status === 'pending');
        if (!c) return res.status(400).json({ error: 'Complaint / demand not found.' });
        const typeLabel = c.type === 'demand' ? 'Demand' : 'Complaint';
        const decidedAt = logAdmin(typeLabel + (b.action === 'complaintApprove' ? ' approved: ' : ' rejected: ') + c.machine);
        c.status = b.action === 'complaintApprove' ? 'approved' : 'rejected';
        c.decidedBy = adminName(); c.decidedAt = decidedAt;
        if (b.action === 'complaintApprove') {
          if (!Array.isArray(s.maintenance)) s.maintenance = [];
          const entry = { id: uid(), complaintId: c.id, type: c.type || 'complaint', title: c.machine, description: c.detail, status: 'Pending', cost: 0,
            date: dayIST(c.createdAt), createdAt: c.createdAt, reportedBy: c.name, phone: c.phone || '',
            approvedBy: adminName(), approvedAt: decidedAt };
          if (c.image) entry.image = c.image;
          s.maintenance.unshift(entry);
        }
        break;
      }
      case 'complaintDelete': {
        if (needAdmin()) return;
        if (!Array.isArray(s.complaints)) s.complaints = [];
        const idx = s.complaints.findIndex(x => x.id === b.id);
        if (idx < 0) return res.status(400).json({ error: 'Complaint / demand not found.' });
        const c = s.complaints[idx];
        const typeLabel = c.type === 'demand' ? 'Demand' : 'Complaint';
        s.complaints.splice(idx, 1);
        // Approved complaint ki Maintenance entry bhi saath delete ho,
        // warna list mein wohi cheez bachi rahegi (purani entry mein
        // complaintId nahi hai, isliye exact match se bhi dhoondho).
        if (Array.isArray(s.maintenance)) {
          s.maintenance = s.maintenance.filter(m => !(m.complaintId === c.id ||
            (c.status === 'approved' && !m.complaintId && m.title === c.machine &&
             m.description === c.detail && m.reportedBy === c.name)));
        }
        logAdmin(typeLabel + ' deleted: ' + c.machine);
        break;
      }
      case 'feedbackAdd': {
        if (honeypotHit(b)) return res.status(200).json({ ok: true, state: publicState(s, me) });
        if (!Array.isArray(s.feedbacks)) s.feedbacks = [];
        if (s.feedbacks.length >= 200)
          return res.status(400).json({ error: 'Too much feedback is already waiting. Please tell the IC Gym Cell directly.' });
        if (String(b.name || '').length > 80 || String(b.message || '').length > 1000)
          return res.status(400).json({ error: 'Please keep your name and feedback shorter.' });
        const rating = Number(b.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5)
          return res.status(400).json({ error: 'Please choose a star rating (1 to 5 stars).' });
        const message = clean(b.message, 1000);
        if (!message) return res.status(400).json({ error: 'Please write your feedback.' });
        // Logged-in member: naam apne record se, dusre ka naam nahi chalega.
        const name = me ? me.name : clean(b.name, 80);
        if (!name) return res.status(400).json({ error: 'Your name is required.' });
        const dup = s.feedbacks.some(f => f.name === name && f.message === message &&
          Date.now() - Date.parse(f.createdAt) < 10 * 60 * 1000);
        if (dup) return res.status(400).json({ error: 'This feedback was already sent. Thank you!' });
        if (!publicRateOk(s, 'feedbackAdd', me ? 'member:' + me.id : clientIp, 20, 3600 * 1000))
          return res.status(429).json({ error: 'Too much feedback sent. Please wait some time and try again.' });
        s.feedbacks.unshift({ id: uid(), name, memberId: me ? me.id : '',
          batch: me ? (me.batch || '') : '', shift: me ? (me.shift || '') : '',
          rating, message, seen: false, createdAt: new Date().toISOString() });
        s.feedbacks = s.feedbacks.slice(0, 200);
        notify('feedback', 'New feedback received',
          name + ' gave ' + rating + '-star feedback. Open the Admin Panel to read it.');
        break;
      }
      case 'feedbackMarkSeen': {
        if (needAdmin()) return;
        if (!Array.isArray(s.feedbacks)) s.feedbacks = [];
        // Sirf jo feedback screen par dikhe wahi seen hon (ids), taaki
        // ek second baad aaya naya feedback badge mein saaf dikhe.
        const seenVal = b.seen === false ? false : true;
        if (Array.isArray(b.ids)) {
          const ids = new Set(b.ids.slice(0, 200).map(x => clean(x, 60)));
          for (const f of s.feedbacks) if (ids.has(f.id)) f.seen = seenVal;
        } else for (const f of s.feedbacks) f.seen = seenVal;
        await save(s);
        return res.status(200).json({ ok: true, feedbackUnread: feedbackUnreadCount(s) });
      }
      case 'feedbackReply': {
        if (needAdmin()) return;
        if (!Array.isArray(s.feedbacks)) s.feedbacks = [];
        const f = s.feedbacks.find(x => x.id === b.id);
        if (!f) return res.status(400).json({ error: 'Feedback not found.' });
        const reply = clean(b.reply, 1000);
        if (!reply) return res.status(400).json({ error: 'Please write a reply first.' });
        if (!f.memberId)
          return res.status(400).json({ error: 'This feedback was sent without login, so a reply cannot be sent to that person.' });
        f.reply = reply; f.replyBy = adminName();
        f.replyAt = new Date().toISOString(); f.replySeen = false;
        f.seen = true; // reply karne par feedback read mana jata hai
        logAdmin('Feedback reply sent to ' + f.name);
        await save(s);
        const pushed = await sendMemberFeedbackPush(s, f.memberId, f.replyBy);
        return res.status(200).json({ ok: true, feedbackUnread: feedbackUnreadCount(s), pushed });
      }
      case 'feedbackReplySeen': {
        if (!me) return res.status(403).json({ error: 'Please login first.' });
        for (const f of (s.feedbacks || []))
          if (f.memberId === me.id && f.reply) f.replySeen = true;
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'feedbackDelete': {
        if (needAdmin()) return;
        if (!Array.isArray(s.feedbacks)) s.feedbacks = [];
        const idx = s.feedbacks.findIndex(x => x.id === b.id);
        if (idx < 0) return res.status(400).json({ error: 'Feedback not found.' });
        const f = s.feedbacks[idx];
        s.feedbacks.splice(idx, 1);
        logAdmin('Feedback deleted: ' + f.name + ' (' + f.rating + ' stars)');
        break;
      }
      case 'bugAdd': {
        if (honeypotHit(b)) return res.status(200).json({ ok: true, state: publicState(s, me) });
        if (!Array.isArray(s.bugReports)) s.bugReports = [];
        if (String(b.description || '').length > 1500 || String(b.name || '').length > 80)
          return res.status(400).json({ error: 'Please keep your name and bug description shorter.' });
        const description = clean(b.description, 1500);
        if (!description) return res.status(400).json({ error: 'Please describe what went wrong.' });
        const clientId = clean(b.clientId, 80);
        const reporterKey = me ? 'member:' + me.id
          : 'anon:' + crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 24);
        const nowMs = Date.now();
        const dup = clientId && s.bugReports.find(r => r.clientId === clientId && r.reporterKey === reporterKey);
        if (dup) return res.status(200).json({ ok: true, duplicate: true, bugId: dup.id, state: publicState(s, me) });
        const recent = s.bugReports.filter(r => r.reporterKey === reporterKey && nowMs - Date.parse(r.createdAt) < 60 * 60 * 1000);
        const recentDay = s.bugReports.filter(r => r.reporterKey === reporterKey && nowMs - Date.parse(r.createdAt) < 24 * 60 * 60 * 1000);
        if (recent.length >= (me ? 5 : 3) || recentDay.length >= (me ? 12 : 6))
          return res.status(429).json({ error: 'Too many bug reports from this device. Please wait some time and try again.' });
        if (s.bugReports.length >= 200)
          return res.status(400).json({ error: 'Too many bug reports are already waiting. Please tell the IC Gym Cell directly.' });
        const sameText = s.bugReports.some(r => r.reporterKey === reporterKey && r.description === description &&
          nowMs - Date.parse(r.createdAt) < 10 * 60 * 1000);
        if (sameText) return res.status(400).json({ error: 'This bug report was already sent. Thank you!' });
        if (!publicRateOk(s, 'bugAdd', me ? 'member:' + me.id : clientIp, 10, 3600 * 1000))
          return res.status(429).json({ error: 'Too many bug reports sent. Please wait some time and try again.' });
        const shot = validNoticeImage(b.screenshot, 'Screenshot', 600 * 1024);
        if (shot.error) return res.status(400).json({ error: shot.error });
        const pages = { dashboard:'Dashboard', profile:'Profile', attendance:'Attendance', members:'Members',
          leaderboardTab:'Leaderboard', records:'Records', workout:'Workout', trainer:'My Trainer',
          maintenance:'Maintenance', equipment:'Equipment', notices:'Notices', more:'Feedback',
          gallery:'Gallery', chat:'Chat', admin:'Admin Panel', login:'Login' };
        const ctx = (b.context && typeof b.context === 'object') ? b.context : {};
        const page = pages[clean(ctx.page, 30)] || 'Feedback';
        const appVersion = /^[A-Za-z0-9 ._+\-]{1,40}$/.test(clean(ctx.appVersion, 40)) ? clean(ctx.appVersion, 40) : '';
        const device = clean(ctx.device, 80).replace(/[<>]/g, '');
        const screen = /^\d{2,5}\s*x\s*\d{2,5}$/.test(clean(ctx.screen, 20)) ? clean(ctx.screen, 20).replace(/\s+/g, '') : '';
        const language = ['en', 'hi'].includes(clean(ctx.language, 5)) ? clean(ctx.language, 5) : '';
        const id = uid();
        let screenshot = null;
        if (shot.image) {
          const ext = shot.type === 'image/png' ? 'png' : shot.type === 'image/webp' ? 'webp' : 'jpg';
          const path = 'gym-cell/bug-screenshots/' + id + '.' + ext;
          await put(path, shot.buf, { access: 'private', allowOverwrite: false, contentType: shot.type });
          screenshot = { path, type: shot.type, size: shot.buf.length };
        }
        const report = { id, clientId, reporterKey,
          name: me ? me.name : (clean(b.name, 80) || 'Guest'),
          memberId: me ? me.id : '', batch: me ? (me.batch || '') : '', shift: me ? (me.shift || '') : '',
          phone: me ? phone10(me.phone) : '', description, page, appVersion, device, screen, language,
          status: 'new', memberSeen: true, createdAt: new Date().toISOString() };
        if (screenshot) report.screenshot = screenshot;
        s.bugReports.unshift(report);
        notify('bug', 'New bug report received',
          'A bug report is waiting in the Admin Panel. Open it to see the details.');
        try {
          await save(s);
        } catch (e) {
          if (screenshot) { try { await del(screenshot.path); } catch {} }
          throw e;
        }
        if (await sendPushes(s, pendingPush)) await save(s);
        return res.status(200).json({ ok: true, bugId: id, state: publicState(s, me) });
      }
      case 'bugImage': {
        if (needAdmin()) return;
        const r = (s.bugReports || []).find(x => x.id === b.id);
        if (!r || !r.screenshot || !r.screenshot.path)
          return res.status(404).json({ error: 'Screenshot not found.' });
        const got = await get(r.screenshot.path, { access: 'private', useCache: false });
        if (!got || got.statusCode !== 200) return res.status(404).json({ error: 'Screenshot not found.' });
        const buf = Buffer.from(await new Response(got.stream).arrayBuffer());
        return res.status(200).json({ ok: true,
          image: 'data:' + (r.screenshot.type || 'image/jpeg') + ';base64,' + buf.toString('base64') });
      }
      case 'bugStatus': {
        if (needAdmin()) return;
        const r = (s.bugReports || []).find(x => x.id === b.id);
        if (!r) return res.status(400).json({ error: 'Bug report not found.' });
        const status = ['new', 'read', 'resolved'].includes(b.status) ? b.status : '';
        if (!status) return res.status(400).json({ error: 'Please choose a valid status.' });
        const wasResolved = r.status === 'resolved';
        r.status = status;
        if (status === 'resolved') {
          r.resolvedBy = adminName(); r.resolvedAt = new Date().toISOString();
          if (r.memberId) r.memberSeen = false;
          logAdmin('Bug report resolved: ' + r.name);
        } else { delete r.resolvedBy; delete r.resolvedAt; }
        await save(s);
        let pushed = 0;
        if (status === 'resolved' && !wasResolved && r.memberId)
          pushed = await sendMemberBugPush(s, r.memberId, adminName(), true);
        return res.status(200).json({ ok: true, bugUnread: bugUnreadCount(s), pushed });
      }
      case 'bugReply': {
        if (needAdmin()) return;
        const r = (s.bugReports || []).find(x => x.id === b.id);
        if (!r) return res.status(400).json({ error: 'Bug report not found.' });
        const reply = clean(b.reply, 1000);
        if (!reply) return res.status(400).json({ error: 'Please write a reply first.' });
        if (!r.memberId)
          return res.status(400).json({ error: 'This bug report was sent without login, so a reply cannot be sent to that person.' });
        r.reply = reply; r.replyBy = adminName(); r.replyAt = new Date().toISOString();
        r.memberSeen = false;
        if ((r.status || 'new') === 'new') r.status = 'read';
        logAdmin('Bug report reply sent to ' + r.name);
        await save(s);
        const pushed = await sendMemberBugPush(s, r.memberId, r.replyBy, false);
        return res.status(200).json({ ok: true, bugUnread: bugUnreadCount(s), pushed });
      }
      case 'bugReplySeen': {
        if (!me) return res.status(403).json({ error: 'Please login first.' });
        for (const r of (s.bugReports || []))
          if (r.memberId === me.id) r.memberSeen = true;
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'bugDelete': {
        if (needAdmin()) return;
        if (!Array.isArray(s.bugReports)) s.bugReports = [];
        const idx = s.bugReports.findIndex(x => x.id === b.id);
        if (idx < 0) return res.status(400).json({ error: 'Bug report not found.' });
        const r = s.bugReports[idx];
        s.bugReports.splice(idx, 1);
        if (r.screenshot && r.screenshot.path) { try { await del(r.screenshot.path); } catch {} }
        logAdmin('Bug report deleted: ' + r.name);
        break;
      }
      case 'adminPinAuth': {
        // PIN -> 30-minute token exchange (audit fix): the frontend can
        // stop resending/storing the PIN on every admin action. Wrong
        // PINs are counted by the ADMIN_ACTIONS pre-check above; the
        // chosen identity is bound into the session server-side.
        if (!adminPinOk(s, b.pin))
          return res.status(403).json({ error: 'Wrong admin PIN.' });
        upgradeAdminPinHash(s, b.pin);
        const identity = ADMIN_NAMES.includes(clean(b.adminName, 60)) ? clean(b.adminName, 60) : '';
        const rawAdmin = crypto.randomBytes(32).toString('hex');
        if (!Array.isArray(s.adminSessions)) s.adminSessions = [];
        s.adminSessions = s.adminSessions.filter(x => Date.parse(x.expiresAt) > Date.now()).slice(-19);
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        s.adminSessions.push({ tokenHash: tokenHashOf(rawAdmin), identity, via: 'pin', expiresAt });
        await save(s);
        return res.status(200).json({ ...adminStatePayload(s), adminToken: rawAdmin,
          adminName: identity, adminTokenExpiresAt: expiresAt });
      }
      case 'adminTokenRevoke': {
        if (b.adminToken) {
          const th = tokenHashOf(b.adminToken);
          s.adminSessions = (s.adminSessions || []).filter(x => x.tokenHash !== th);
          await save(s);
        }
        return res.status(200).json({ ok: true });
      }
      case 'adminBindIdentity': {
        if (!adminSession) return res.status(403).json({ error: 'Wrong admin PIN.' });
        const identity = ADMIN_NAMES.includes(clean(b.adminName, 60)) ? clean(b.adminName, 60) : '';
        if (!identity) return res.status(400).json({ error: 'Please choose who is in the Admin Panel.' });
        if (adminSession.identity && adminSession.identity !== identity)
          return res.status(403).json({ error: 'Admin identity is already set for this session. Lock and reopen the Admin Panel to change it.' });
        adminSession.identity = identity;
        await save(s);
        return res.status(200).json({ ok: true, adminName: identity });
      }
      case 'adminState': {
        if (needAdmin()) return;
        return res.status(200).json(adminStatePayload(s));
      }
      case 'adminAuthOptions': {
        // Fingerprint / Face ID sign-in options (no secrets in here).
        if (!Array.isArray(s.adminCreds)) s.adminCreds = [];
        if (!s.adminCreds.length) return res.status(200).json({ ok: true, hasCreds: false });
        const challenge = newChallenge(s, 'get');
        await save(s);
        return res.status(200).json({ ok: true, hasCreds: true, publicKey: {
          challenge, rpId: rpIdOf(req), timeout: 120000, userVerification: 'required', hints: ['client-device'],
          allowCredentials: s.adminCreds.map(c => ({ type: 'public-key', id: c.id }))
        } });
      }
      case 'adminAuthVerify': {
        const cred = b.credential || {};
        const stored = (s.adminCreds || []).find(c => c.id === cred.id);
        const fail = () => res.status(403).json({ error: 'Fingerprint / Face ID could not be verified. Please use your PIN.' });
        if (!stored || !cred.response) return fail();
        const cdJson = fromB64url(cred.response.clientDataJSON);
        const authData = fromB64url(cred.response.authenticatorData);
        const signature = fromB64url(cred.response.signature);
        let cd; try { cd = JSON.parse(cdJson.toString('utf8')); } catch { return fail(); }
        if (!takeChallenge(s, 'get', cd.challenge)) return fail();
        await save(s); // challenge is single-use even if verification fails
        if (!checkClientData(cdJson, 'webauthn.get', cd.challenge, rpIdOf(req))) return fail();
        if (authData.length < 37) return fail();
        const rpHash = crypto.createHash('sha256').update(rpIdOf(req)).digest();
        if (!crypto.timingSafeEqual(authData.subarray(0, 32), rpHash)) return fail();
        if (!(authData[32] & 0x01) || !(authData[32] & 0x04)) return fail(); // user presence + verification (Face ID/fingerprint)
        const signed = Buffer.concat([authData, crypto.createHash('sha256').update(cdJson).digest()]);
        let verified = false;
        try {
          const key = crypto.createPublicKey({ key: stored.jwk, format: 'jwk' });
          const verifier = crypto.createVerify('SHA256');
          verifier.update(signed); verifier.end();
          verified = stored.alg === -257
            ? verifier.verify({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, signature)
            : verifier.verify({ key, dsaEncoding: 'der' }, signature);
        } catch { verified = false; }
        if (!verified) return fail();
        const counter = authData.readUInt32BE(33);
        if (counter > (stored.counter || 0)) stored.counter = counter;
        const rawAdmin = crypto.randomBytes(32).toString('hex');
        if (!Array.isArray(s.adminSessions)) s.adminSessions = [];
        s.adminSessions = s.adminSessions.filter(x => Date.parse(x.expiresAt) > Date.now());
        s.adminSessions.push({ tokenHash: crypto.createHash('sha256').update(rawAdmin).digest('hex'),
          identity: ADMIN_NAMES.includes(clean(b.adminName, 60)) ? clean(b.adminName, 60) : '',
          via: 'webauthn', expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() });
        await save(s);
        return res.status(200).json({ ...adminStatePayload(s), adminToken: rawAdmin });
      }
      case 'adminRegOptions': {
        if (needAdmin()) return;
        const challenge = newChallenge(s, 'create');
        await save(s);
        return res.status(200).json({ ok: true, publicKey: {
          challenge,
          rp: { name: 'GYM CELL', id: rpIdOf(req) },
          user: { id: b64url(crypto.createHash('sha256').update('gymcell-admin').digest().subarray(0, 16)), name: 'gymcell-admin', displayName: 'GYM CELL Admin' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          timeout: 120000, attestation: 'none', hints: ['client-device'],
          authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', requireResidentKey: false, userVerification: 'required' },
          excludeCredentials: (s.adminCreds || []).map(c => ({ type: 'public-key', id: c.id }))
        } });
      }
      case 'adminRegVerify': {
        if (needAdmin()) return;
        const cred = b.credential || {};
        const fail = () => res.status(400).json({ error: 'Fingerprint / Face ID could not be set up on this device. Please try again.' });
        if (!cred.response || !cred.id) return fail();
        if ((s.adminCreds || []).some(c => c.id === cred.id))
          return res.status(400).json({ error: 'This device is already set up for Fingerprint / Face ID.' });
        const cdJson = fromB64url(cred.response.clientDataJSON);
        let cd; try { cd = JSON.parse(cdJson.toString('utf8')); } catch { return fail(); }
        if (!takeChallenge(s, 'create', cd.challenge)) return fail();
        await save(s); // challenge is single-use even if verification fails
        if (!checkClientData(cdJson, 'webauthn.create', cd.challenge, rpIdOf(req))) return fail();
        let authData;
        try {
          const [att] = cborDecode(fromB64url(cred.response.attestationObject));
          authData = att.get('authData');
        } catch { return fail(); }
        if (!authData || authData.length < 55) return fail();
        const rpHash = crypto.createHash('sha256').update(rpIdOf(req)).digest();
        if (!crypto.timingSafeEqual(authData.subarray(0, 32), rpHash)) return fail();
        if (!(authData[32] & 0x01) || !(authData[32] & 0x04) || !(authData[32] & 0x40)) return fail(); // UP + UV + attested data
        const credIdLen = authData.readUInt16BE(53);
        const credId = authData.subarray(55, 55 + credIdLen);
        if (b64url(credId) !== cred.id) return fail();
        let keyInfo;
        try { const [cose] = cborDecode(authData, 55 + credIdLen); keyInfo = coseToJwk(cose); }
        catch { return fail(); }
        if (!Array.isArray(s.adminCreds)) s.adminCreds = [];
        s.adminCreds.push({ id: cred.id, alg: keyInfo.alg, jwk: keyInfo.jwk,
          label: clean(b.label, 60) || 'Admin device', counter: authData.readUInt32BE(33),
          createdAt: new Date().toISOString() });
        break;
      }
      case 'adminCredDelete': {
        if (needAdmin()) return;
        s.adminCreds = (s.adminCreds || []).filter(c => c.id !== b.id);
        logAdmin('Biometric device removed');
        break;
      }

      case 'chatPreKey': {
        // Dusre member ki key na ho to sealed pre-key do, taaki
        // message band hokar server par rakha ja sake aur error na aaye.
        if (needMember()) return;
        const peer = s.members.find(m => m.id === clean(b.to, 60));
        if (!peer || peer.id === me.id)
          return res.status(400).json({ error: 'Please choose a member to chat with.' });
        if (peer.chatPubKey) return res.status(200).json({ ok: true, pubKey: peer.chatPubKey, sealed: false });
        if (peer.chatPrePub && peer.chatPrePrivWrapped)
          return res.status(200).json({ ok: true, pubKey: peer.chatPrePub, sealed: true });
        const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const pub = pair.publicKey.export({ format: 'jwk' });
        const priv = pair.privateKey.export({ format: 'jwk' });
        const wrapped = wrapChatPriv({ kty: 'EC', crv: 'P-256', x: priv.x, y: priv.y, d: priv.d });
        if (!wrapped) return res.status(503).json({ error: 'Chat is getting ready. Please try again in a moment.' });
        peer.chatPrePub = { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y };
        peer.chatPrePrivWrapped = wrapped;
        await save(s);
        return res.status(200).json({ ok: true, pubKey: peer.chatPrePub, sealed: true });
      }
      case 'chatKeyClaim': {
        // Member app khole to sealed pre-key ki private key uske
        // phone ko de do aur server se delete kar do.
        if (needMember()) return;
        if (!me.chatPrePrivWrapped || !me.chatPrePub)
          return res.status(200).json({ ok: true, none: true });
        const priv = unwrapChatPriv(me.chatPrePrivWrapped);
        const pub = me.chatPrePub;
        delete me.chatPrePrivWrapped; delete me.chatPrePub;
        if (!me.chatPubKey && priv) { me.chatPubKey = pub; me.chatKeyAt = new Date().toISOString(); }
        await save(s);
        if (!priv) return res.status(200).json({ ok: true, none: true });
        return res.status(200).json({ ok: true, priv, pub });
      }
      case 'chatKeySet': {
        if (needMember()) return;
        const k = b.pubKey || {};
        if (k.kty !== 'EC' || k.crv !== 'P-256' || !/^[A-Za-z0-9_-]{20,80}$/.test(String(k.x || '')) || !/^[A-Za-z0-9_-]{20,80}$/.test(String(k.y || '')))
          return res.status(400).json({ error: 'Chat key could not be saved. Please reopen the app.' });
        me.chatPubKey = { kty: 'EC', crv: 'P-256', x: String(k.x), y: String(k.y) };
        me.chatKeyAt = new Date().toISOString();
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'memberPushSubscribe': {
        if (needMember()) return;
        const sub = b.subscription || {};
        const endpoint = clean(sub.endpoint, 600);
        const p256dh = clean(sub.keys && sub.keys.p256dh, 200);
        const auth = clean(sub.keys && sub.keys.auth, 100);
        if (!validPushSub({ endpoint, keys: { p256dh, auth } }))
          return res.status(400).json({ error: 'Notifications could not be turned on on this phone.' });
        if (!Array.isArray(s.memberPushSubs)) s.memberPushSubs = [];
        s.memberPushSubs = s.memberPushSubs.filter(x => x.endpoint !== endpoint);
        s.memberPushSubs.push({ memberId: me.id, endpoint, keys: { p256dh, auth },
          sessionHash: authSess ? authSess.sess.tokenHash : '', createdAt: new Date().toISOString() });
        const mine = s.memberPushSubs.filter(x => x.memberId === me.id);
        if (mine.length > 5) { const drop = new Set(mine.slice(0, mine.length - 5).map(x => x.endpoint));
          s.memberPushSubs = s.memberPushSubs.filter(x => !drop.has(x.endpoint)); }
        await save(s);
        return res.status(200).json({ ok: true, devices: s.memberPushSubs.filter(x => x.memberId === me.id).length });
      }
      case 'memberPushUnsubscribe': {
        if (needMember()) return;
        const endpoint = clean(b.endpoint, 600);
        s.memberPushSubs = (s.memberPushSubs || []).filter(x => !(x.memberId === me.id && x.endpoint === endpoint));
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'chatAbuseReport': {
        // E2E chat: abusive check phone par hota hai, server ko sirf
        // count milta hai, message kabhi nahi (Dilip, 2026-12-30).
        if (needMember()) return;
        if (me.chatWarnings && me.chatWarnAt && Date.now() - Date.parse(me.chatWarnAt) > 30 * 24 * 3600 * 1000 && !me.chatBlocked)
          me.chatWarnings = 0;
        if (!me.chatBlocked) {
          me.chatWarnings = (me.chatWarnings || 0) + 1; me.chatWarnAt = new Date().toISOString();
          if (me.chatWarnings >= 2) me.chatBlocked = true;
          if (me.chatBlocked) notify('chat', 'Chat blocked', me.name + ' used abusive words again and their chat is now blocked.');
        }
        await save(s);
        if (await sendPushes(s, pendingPush)) await save(s);
        return res.status(200).json({ ok: true, warned: !me.chatBlocked, blocked: !!me.chatBlocked,
          message: me.chatBlocked
            ? 'Your chat is blocked. Please contact IC Gym Cell.'
            : '⚠️ Warning: Abusive words are not allowed. Next time your chat will be blocked.',
          state: publicState(s, me) });
      }
      case 'chatBlock': case 'chatUnblock': {
        // Member ka apna Block (Dilip, 2026-12-30) — Admin abusive
        // block se alag. Block ke baad wo member message/photo nahi
        // bhej payega; purani chat dikhti rahegi (WhatsApp jaisa).
        if (needMember()) return;
        const peer = s.members.find(m => m.id === clean(b.id, 60));
        if (!peer || peer.id === me.id)
          return res.status(400).json({ error: 'Please choose a member.' });
        if (!Array.isArray(me.blockedIds)) me.blockedIds = [];
        if (b.action === 'chatBlock') {
          if (!me.blockedIds.includes(peer.id)) me.blockedIds.push(peer.id);
        } else me.blockedIds = me.blockedIds.filter(x => x !== peer.id);
        await save(s);
        return res.status(200).json({ ok: true, blockedIds: me.blockedIds, state: publicState(s, me) });
      }
      case 'chatRequestDecide': {
        if (needMember()) return;
        const peer = s.members.find(m => m.id === clean(b.id, 60));
        if (!peer || peer.id === me.id)
          return res.status(400).json({ error: 'Please choose a member.' });
        const req = (s.chatRequests || []).find(r => r.from === peer.id && r.to === me.id && r.status === 'pending');
        if (!req) return res.status(400).json({ error: 'This message request is no longer pending.' });
        const decision = String(b.decision || '');
        if (!Array.isArray(s.chatAccepted)) s.chatAccepted = [];
        if (decision === 'accept') {
          req.status = 'accepted'; req.decidedAt = new Date().toISOString();
          const k = chatPair(me.id, peer.id);
          if (!s.chatAccepted.includes(k)) s.chatAccepted.push(k);
        } else if (decision === 'block' || decision === 'delete') {
          req.status = decision === 'block' ? 'blocked' : 'deleted';
          req.decidedAt = new Date().toISOString();
          if (decision === 'block') {
            if (!Array.isArray(me.blockedIds)) me.blockedIds = [];
            if (!me.blockedIds.includes(peer.id)) me.blockedIds.push(peer.id);
          }
          s.chats = (s.chats || []).filter(m => chatPair(m.from, m.to) !== chatPair(me.id, peer.id));
        } else return res.status(400).json({ error: 'Please choose Accept, Block or Delete.' });
        await save(s);
        return res.status(200).json({ ok: true, state: publicState(s, me) });
      }
      case 'chatSend': {
        if (needMember()) return;
        // End-to-end encrypted (Dilip, 2026-12-30): phone par encrypt
        // hua data hi aata hai, server/Admin message padh nahi sakta.
        const kind = b.kind === 'photo' ? 'photo' : 'text';
        const enc = String(b.enc || ''), iv = String(b.iv || '');
        if (!enc || !iv)
          return res.status(400).json({ error: 'Please update the app to send encrypted messages.' });
        if (!/^[A-Za-z0-9+/=]+$/.test(enc) || !/^[A-Za-z0-9+/=]+$/.test(iv) || iv.length > 40)
          return res.status(400).json({ error: 'Message could not be sent. Please try again.' });
        if (kind === 'text' && enc.length > 6000)
          return res.status(400).json({ error: 'Message is too long.' });
        if (kind === 'photo' && enc.length > 950000)
          return res.status(400).json({ error: 'Photo is too large. Please choose a smaller photo.' });
        const peer = s.members.find(m => m.id === clean(b.to, 60));
        if (!peer || peer.id === me.id)
          return res.status(400).json({ error: 'Please choose a member to chat with.' });
        const recentMine = (s.chats || []).filter(m => m.from === me.id && Date.now() - Date.parse(m.at) < 60000).length;
        if (recentMine >= 30)
          return res.status(429).json({ error: 'Too many messages in one minute. Please wait a little and try again.' });
        if (me.chatBlocked)
          return res.status(200).json({ ok: true, blocked: true,
            message: 'Your chat is blocked. Please contact IC Gym Cell.', state: publicState(s, me) });
        if ((me.blockedIds || []).includes(peer.id))
          return res.status(403).json({ error: 'You blocked this member. Unblock them first to send a message.' });
        if ((peer.blockedIds || []).includes(me.id))
          return res.status(403).json({ error: 'You cannot message this member.' });
        // Message request (Dilip, 2026-12-30): pehli baar message
        // request mein jata hai, Accept ke baad hi chat shuru hoti hai.
        if (!Array.isArray(s.chatRequests)) s.chatRequests = [];
        if (!Array.isArray(s.chatAccepted)) s.chatAccepted = [];
        const pairKey = chatPair(me.id, peer.id);
        let isRequest = false;
        if (!s.chatAccepted.includes(pairKey)) {
          const mine = s.chatRequests.find(r => r.from === me.id && r.to === peer.id && r.status === 'pending');
          const theirs = s.chatRequests.find(r => r.from === peer.id && r.to === me.id && r.status === 'pending');
          if (mine)
            return res.status(403).json({ error: 'Request sent. You can message again after they accept your request.' });
          if (theirs) { // reply karna matlab accept
            theirs.status = 'accepted'; theirs.decidedAt = new Date().toISOString();
            s.chatAccepted.push(pairKey);
          } else if ((s.chats || []).some(m => chatPair(m.from, m.to) === pairKey)) {
            s.chatAccepted.push(pairKey); // purani chal rahi chat, request nahi
          } else {
            s.chatRequests.push({ id: uid(), from: me.id, to: peer.id, status: 'pending', at: new Date().toISOString() });
            isRequest = true;
          }
        }
        if (!Array.isArray(s.chats)) s.chats = [];
        const msg = { id: uid(), from: me.id, to: peer.id, kind, enc, iv, at: new Date().toISOString(), deliveredAt: null, readAt: null };
        if (b.eph && validPubJwk(b.eph) && /^[A-Za-z0-9+/=]+$/.test(String(b.wk || '')) && String(b.wk).length < 300) {
          msg.eph = { kty: 'EC', crv: 'P-256', x: String(b.eph.x), y: String(b.eph.y) };
          msg.wk = String(b.wk); msg.wkIv = clean(b.wkIv, 40);
          msg.wkSelf = /^[A-Za-z0-9+/=]+$/.test(String(b.wkSelf || '')) ? String(b.wkSelf).slice(0, 300) : '';
          msg.wkSelfIv = clean(b.wkSelfIv, 40);
        }
        s.chats.push(msg);
        pruneChats(s);
        await save(s);
        await sendMemberChatPush(s, peer.id, me.name, kind, msg, isRequest);
        return res.status(200).json({ ok: true, message: { ...msg }, requestSent: isRequest,
          messages: chatThreadMsgs(s, me.id, peer.id), state: publicState(s, me) });
      }
      case 'chatThread': {
        if (needMember()) return;
        const peer = s.members.find(m => m.id === clean(b.with, 60));
        if (!peer || peer.id === me.id)
          return res.status(400).json({ error: 'Please choose a member to chat with.' });
        let changed = false;
        const nowIso = new Date().toISOString();
        // First unread message, so the app can put a "New messages"
        // tag between old read messages and the new ones.
        const pendingIn = (s.chatRequests || []).some(r => r.from === peer.id && r.to === me.id && r.status === 'pending');
        const pendingOut = (s.chatRequests || []).some(r => r.from === me.id && r.to === peer.id && r.status === 'pending');
        const firstUnread = pendingIn ? null : (s.chats || []).filter(m => m.from === peer.id && m.to === me.id && !m.readAt)
          .sort((a, b2) => a.at < b2.at ? -1 : 1)[0];
        if (!pendingIn) {
          for (const m of (s.chats || []))
            if (m.from === peer.id && m.to === me.id && !m.readAt) { m.readAt = nowIso; if (!m.deliveredAt) m.deliveredAt = nowIso; changed = true; }
        }
        if (markChatDelivered(s, me)) changed = true;
        if (changed) await save(s);
        return res.status(200).json({ ok: true, messages: chatThreadMsgs(s, me.id, peer.id),
          firstUnreadId: firstUnread ? firstUnread.id : null,
          request: pendingIn ? 'incoming' : (pendingOut ? 'sent' : ''),
          chat: chatSummary(s, me) });
      }
      case 'profileUpdateRequest': {
        // Member asks to change profile data. Nothing changes yet: the
        // request (old data -> new data) waits in the Admin Panel and
        // only an admin approval applies it (Dilip, 2026-12-30).
        if (needMember()) return;
        const { p, error } = validPerson(b);
        if (error) return res.status(400).json({ error });
        p.phone = phone10(p.phone);
        if (phoneTaken(s, p.phone, me.id))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        const old = { name: me.name, batch: me.batch || '', shift: me.shift,
          designation: me.designation || '', phone: phone10(me.phone) };
        const changed = ['name','batch','shift','designation','phone'].some(k => String(old[k] || '') !== String(p[k] || ''));
        if (!changed) return res.status(400).json({ error: 'Nothing is changed. Please edit a field first, then send the request.' });
        if (!Array.isArray(s.profileRequests)) s.profileRequests = [];
        const nowIso = new Date().toISOString();
        const existing = s.profileRequests.find(r => r.memberId === me.id && r.status === 'pending');
        if (existing) { existing.old = old; existing.new = p; existing.createdAt = nowIso; }
        else s.profileRequests.push({ id: uid(), memberId: me.id, old, new: p, status: 'pending', createdAt: nowIso });
        notify('profile', 'Profile update request', me.name + ' has requested a profile update. Open the Admin Panel to see the old and new details.');
        break;
      }
      case 'profileUpdateCancel': {
        if (needMember()) return;
        s.profileRequests = (s.profileRequests || []).filter(r => !(r.memberId === me.id && r.status === 'pending'));
        break;
      }
      case 'profileUpdateDecide': {
        if (needAdmin()) return;
        const r = (s.profileRequests || []).find(x => x.id === b.id && x.status === 'pending');
        if (!r) return res.status(400).json({ error: 'Profile update request not found.' });
        const m = s.members.find(x => x.id === r.memberId);
        if (!m) { r.status = 'rejected'; r.decidedBy = adminName(); r.decidedAt = logAdmin('Profile update rejected: ' + ((r.old && r.old.name) || 'Member')); break; }
        if (b.decision === 'approve') {
          const { p, error } = validPerson(r.new || {});
          if (error) return res.status(400).json({ error });
          p.phone = phone10(p.phone);
          if (phoneTaken(s, p.phone, m.id))
            return res.status(400).json({ error: 'This mobile number is already registered.' });
          const phoneChanged = phone10(m.phone) !== p.phone;
          Object.assign(m, p);
          if (phoneChanged) s.sessions = (s.sessions || []).filter(x => x.memberId !== m.id);
          for (const ph of (s.photos || [])) if (ph.memberId === m.id) ph.name = m.name;
          r.status = 'approved';
        } else r.status = 'rejected';
        r.decidedBy = adminName();
        r.decidedAt = logAdmin('Profile update ' + r.status + ': ' + m.name);
        // Keep the list small: pending requests + last 50 decided.
        const pending = s.profileRequests.filter(x => x.status === 'pending');
        const decided = s.profileRequests.filter(x => x.status !== 'pending').slice(-50);
        s.profileRequests = [...decided, ...pending];
        break;
      }
      case 'adminChatUnblock': {
        if (needAdmin()) return;
        const m = s.members.find(x => x.id === b.id);
        if (!m) return res.status(400).json({ error: 'Member not found.' });
        m.chatWarnings = 0; m.chatBlocked = false;
        m.chatUnblockedBy = adminName(); m.chatUnblockedAt = logAdmin('Chat unblocked: ' + m.name);
        break;
      }
      case 'editMemberPhone': {
        if (needAdmin()) return;
        const m = s.members.find(x => x.id === b.id);
        if (!m) return res.status(400).json({ error: 'Member not found.' });
        const ph = phone10(b.phone);
        if (!/^[6-9]\d{9}$/.test(ph)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number after +91 (starting with 6, 7, 8 or 9).' });
        if (phoneTaken(s, ph, m.id))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        m.phone = ph;
        s.sessions = (s.sessions || []).filter(x => x.memberId !== m.id);
        m.phoneEditedBy = adminName(); m.phoneEditedAt = logAdmin('Mobile number updated: ' + m.name);
        break;
      }
      case 'approve': case 'reject': {
        if (needAdmin()) return;
        const r = s.joinRequests.find(x => x.id === b.id && x.status === 'pending');
        if (!r) return res.status(400).json({ error: 'Request not found.' });
        r.status = b.action === 'approve' ? 'approved' : 'rejected';
        r.decidedBy = adminName();
        r.decidedAt = new Date().toISOString();
        if (b.action === 'approve' && s.members.some(m => phone10(m.phone) === phone10(r.phone)))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        r.decidedAt = logAdmin('Join request ' + r.status + ': ' + r.name);
        if (b.action === 'approve') s.members.push({ id: uid(), name: r.name, batch: r.batch, shift: r.shift, designation: r.designation, phone: phone10(r.phone),
          ...(r.pinHash ? { pinHash: r.pinHash, pinSalt: r.pinSalt } : {}), createdAt: new Date().toISOString(),
          approvedBy: adminName(), approvedAt: r.decidedAt });
        break;
      }
      case 'addMember': {
        if (needAdmin()) return;
        const { p, error } = validPerson(b);
        if (error) return res.status(400).json({ error });
        if (phoneTaken(s, p.phone))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        if (b.memberPin && !validPin(b.memberPin)) return res.status(400).json({ error: 'Member PIN must be 4 digits, or leave it blank.' });
        s.members.push({ id: uid(), ...p, ...(b.memberPin ? pinFields(String(b.memberPin)) : {}), createdAt: new Date().toISOString(),
          addedBy: adminName(), addedAt: logAdmin('Member added: ' + p.name) });
        break;
      }
      case 'deleteMember': {
        if (needAdmin()) return;
        const goneMember = s.members.find(m => m.id === b.id);
        const blobPaths = [];
        if (goneMember && goneMember.profilePic && goneMember.profilePic.path)
          blobPaths.push(goneMember.profilePic.path);
        for (const ph of s.photos || [])
          if (ph.memberId === b.id && ph.imagePath) blobPaths.push(ph.imagePath);
        s.members = s.members.filter(m => m.id !== b.id);
        if (goneMember) logAdmin('Member removed: ' + goneMember.name);
        // Orphan cleanup: nothing may keep pointing at a deleted member.
        s.profileRequests = (s.profileRequests || []).filter(r => r.memberId !== b.id);
        s.sessions = (s.sessions || []).filter(x => x.memberId !== b.id);
        s.chats = (s.chats || []).filter(m => m.from !== b.id && m.to !== b.id);
        s.chatRequests = (s.chatRequests || []).filter(r => r.from !== b.id && r.to !== b.id);
        s.chatAccepted = (s.chatAccepted || []).filter(k => !k.split('|').includes(b.id));
        s.memberPushSubs = (s.memberPushSubs || []).filter(x => x.memberId !== b.id);
        for (const m of s.members)
          if (Array.isArray(m.blockedIds)) m.blockedIds = m.blockedIds.filter(x => x !== b.id);
        s.visits = (s.visits || []).filter(v => v.memberId !== b.id);
        s.photos = (s.photos || []).filter(ph => ph.memberId !== b.id);
        s.pendingPhotos = (s.pendingPhotos || []).filter(ph => ph.memberId !== b.id);
        // Admin records stay for accountability, unlinked from the member.
        for (const listName of ['complaints', 'feedbacks', 'bugReports'])
          for (const x of s[listName] || []) if (x.memberId === b.id) x.memberId = '';
        if (s.trainer) delete s.trainer[b.id];
        await deleteBlobs(blobPaths);
        break;
      }
      case 'memberPinReset': {
        // Admin sets a NEW 4-digit PIN for the member (and tells the
        // member); old sessions are closed.
        if (needAdmin()) return;
        const m = s.members.find(x => x.id === b.id);
        if (!m) return res.status(400).json({ error: 'Member not found.' });
        if (!validPin(b.newPin)) return res.status(400).json({ error: 'Set a new 4-digit PIN for this member.' });
        Object.assign(m, pinFields(String(b.newPin)));
        s.sessions = (s.sessions || []).filter(x => x.memberId !== m.id);
        m.pinResetBy = adminName(); m.pinResetAt = logAdmin('PIN reset: ' + m.name);
        break;
      }
      case 'profilePicSet': {
        if (needMember()) return;
        const { image, error } = validNoticeImage(b.image, 'Profile photo', 600 * 1024);
        if (error || !image) return res.status(400).json({ error: error || 'Please choose a photo.' });
        const m = String(image).match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
        const buf = Buffer.from(m[2], 'base64');
        const path = 'gym-cell/profile/' + me.id + '.jpg';
        await put(path, buf, { access: 'private', allowOverwrite: true, contentType: 'image/' + m[1] });
        me.profilePic = { path, type: 'image/' + m[1], size: buf.length, updatedAt: new Date().toISOString() };
        break;
      }
      case 'profilePicRemove': {
        if (needMember()) return;
        if (me.profilePic && me.profilePic.path) { try { await del(me.profilePic.path); } catch {} }
        delete me.profilePic;
        break;
      }
      case 'noticeAdd': case 'noticeEdit': {
        if (needAdmin()) return;
        const title = clean(b.title, 140), message = clean(b.message, 2000), by = clean(b.adminName, 60) || clean(b.by, 60);
        if (!title || !message || !by) return res.status(400).json({ error: 'Title, message and posted-by are required.' });
        const hasImage = Object.prototype.hasOwnProperty.call(b, 'image');
        const hasPdf = Object.prototype.hasOwnProperty.call(b, 'pdf');
        let pdfDecoded = null;
        if (hasPdf && b.pdf) {
          pdfDecoded = decodeNoticePdf(b.pdf);
          if (pdfDecoded.error) return res.status(400).json({ error: pdfDecoded.error });
        }
        const { image, error: imageError } = validNoticeImage(hasImage ? b.image : undefined);
        if (imageError) return res.status(400).json({ error: imageError });
        if (b.action === 'noticeAdd') {
          // Client sends a stable id so a network retry cannot post the same notice twice.
          const clientId = clean(b.clientId, 60);
          if (!clientId || !s.notices.some(n => n.id === clientId)) {
            const notice = { id: clientId || uid(), title, message, by, postedBy: by,
              pinned: !!b.pinned, pinnedAt: b.pinned ? new Date().toISOString() : null,
              createdAt: logAdmin('Notice posted: ' + title) };
            if (image) notice.image = image;
            if (pdfDecoded) notice.pdf = await storeNoticePdf(notice.id, pdfDecoded);
            s.notices.unshift(notice);
            await save(s);
            return res.status(200).json({ ok: true, state: publicState(s, me) });
          }
          return res.status(200).json({ ok: true, state: publicState(s, me), duplicate: true });
        } else {
          const n = s.notices.find(x => x.id === b.id);
          if (!n) return res.status(400).json({ error: 'Notice not found.' });
          Object.assign(n, { title, message, by: n.by || by, updatedBy: adminName(),
            updatedAt: logAdmin('Notice updated: ' + title) });
          // image field present = change (new image) or remove (empty); absent = keep existing image
          if (hasImage) { if (image) n.image = image; else delete n.image; }
          if (hasPdf) {
            if (pdfDecoded) n.pdf = await storeNoticePdf(n.id, pdfDecoded);
            else { await deleteNoticePdf(n); delete n.pdf; }
          }
        }
        // The client already has the image it just uploaded; do not echo it back
        // in the response (halves the transfer on slow mobile networks).
        if (image) stripEchoImageId = b.action === 'noticeAdd' ? clean(b.clientId, 60) : b.id;
        break;
      }
      case 'noticePin': {
        if (needAdmin()) return;
        const n = s.notices.find(x => x.id === b.id);
        if (!n) return res.status(400).json({ error: 'Notice not found.' });
        n.pinned = !!b.pinned;
        n.pinnedAt = n.pinned ? new Date().toISOString() : null;
        logAdmin((n.pinned ? 'Notice pinned: ' : 'Notice unpinned: ') + n.title);
        break;
      }
      case 'noticeDelete': {
        if (needAdmin()) return;
        const goneNotice = s.notices.find(n => n.id === b.id);
        await deleteNoticePdf(goneNotice);
        s.notices = s.notices.filter(n => n.id !== b.id);
        if (goneNotice) logAdmin('Notice deleted: ' + goneNotice.title);
        break;
      }
      case 'maintenanceAdd': case 'maintenanceEdit': {
        if (needAdmin()) return;
        if (!Array.isArray(s.maintenance)) s.maintenance = [];
        const title = clean(b.title, 140), description = clean(b.description, 1000);
        const status = ['Pending', 'Done'].includes(b.status) ? b.status : 'Pending';
        const cost = Math.max(0, Math.min(10000000, Number(b.cost) || 0));
        const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') && !isNaN(Date.parse(b.date + 'T00:00:00Z'))
          && new Date(b.date + 'T00:00:00Z').toISOString().slice(0, 10) === b.date
          ? b.date : dayIST(new Date().toISOString());
        if (!title) return res.status(400).json({ error: 'Equipment / problem name is required.' });
        if (b.action === 'maintenanceAdd') {
          s.maintenance.unshift({ id: uid(), title, description, status, cost, date, createdAt: new Date().toISOString(),
            addedBy: adminName(), addedAt: logAdmin('Maintenance added: ' + title) });
        } else {
          const m = s.maintenance.find(x => x.id === b.id);
          if (!m) return res.status(400).json({ error: 'Maintenance entry not found.' });
          Object.assign(m, { title, description, status, cost, date, updatedBy: adminName(),
            updatedAt: logAdmin('Maintenance updated: ' + title) });
        }
        break;
      }
      case 'maintenanceDelete': {
        if (needAdmin()) return;
        const goneMaint = (s.maintenance || []).find(m => m.id === b.id);
        s.maintenance = (s.maintenance || []).filter(m => m.id !== b.id);
        if (goneMaint) logAdmin('Maintenance deleted: ' + goneMaint.title);
        break;
      }
      case 'equipmentAdd': case 'equipmentEdit': {
        if (needAdmin()) return;
        if (!Array.isArray(s.equipment)) s.equipment = [];
        const name = clean(b.name, 120), note = clean(b.note, 500);
        const quantity = Math.max(1, Math.min(10000, Math.round(Number(b.quantity) || 1)));
        const condition = ['Good', 'Needs Repair', 'Out of Order'].includes(b.condition) ? b.condition : 'Good';
        if (!name) return res.status(400).json({ error: 'Equipment name is required.' });
        if (b.action === 'equipmentAdd') {
          s.equipment.push({ id: uid(), name, quantity, condition, note, createdAt: new Date().toISOString(),
            addedBy: adminName(), addedAt: logAdmin('Equipment added: ' + name) });
        } else {
          const e = s.equipment.find(x => x.id === b.id);
          if (!e) return res.status(400).json({ error: 'Equipment not found.' });
          Object.assign(e, { name, quantity, condition, note, updatedBy: adminName(),
            updatedAt: logAdmin('Equipment updated: ' + name) });
        }
        break;
      }
      case 'equipmentDelete': {
        if (needAdmin()) return;
        const goneEquip = (s.equipment || []).find(e => e.id === b.id);
        s.equipment = (s.equipment || []).filter(e => e.id !== b.id);
        if (goneEquip) logAdmin('Equipment deleted: ' + goneEquip.name);
        break;
      }
      case 'workoutSave': {
        if (needAdmin()) return;
        const day = clean(b.day, 10);
        if (!WORKOUT_DAYS.includes(day)) return res.status(400).json({ error: 'Select a valid day.' });
        const title = clean(b.title, 80);
        if (!title) return res.status(400).json({ error: 'Workout title is required.' });
        const raw = Array.isArray(b.exercises) ? b.exercises : String(b.exercises || '').split('\n');
        const exercises = raw.map(x => clean(x, 120)).filter(Boolean);
        if (!exercises.length) return res.status(400).json({ error: 'Write at least one exercise, one per line.' });
        if (exercises.length > 12) return res.status(400).json({ error: 'Please keep at most 12 exercises for one day.' });
        if (!s.workout || typeof s.workout !== 'object') s.workout = {};
        s.workout[day] = { title, exercises };
        logAdmin('Workout plan saved: ' + day);
        break;
      }
      case 'workoutReset': {
        if (needAdmin()) return;
        const day = clean(b.day, 10);
        if (!WORKOUT_DAYS.includes(day)) return res.status(400).json({ error: 'Select a valid day.' });
        if (s.workout) delete s.workout[day];
        logAdmin('Workout plan reset: ' + day);
        break;
      }
      case 'photoAdd': {
        if (!Array.isArray(s.photos)) s.photos = [];
        if (String(b.name || '').length > 80 || String(b.caption || '').length > 140)
          return res.status(400).json({ error: 'Please keep your name and caption shorter.' });
        const caption = clean(b.caption, 140);
        // Only a logged-in approved member can post a pic, always under
        // their own name. No admin approval: the pic goes live at once
        // and disappears 24 hours after posting. The admin can view and
        // remove gallery photos from the Admin Panel.
        if (needMember()) return;
        const member = me;
        const name = member.name;
        if (s.photos.length >= 50)
          return res.status(400).json({ error: 'Gallery is full (50 photos). Please try again after some pics expire.' });
        if (s.photos.filter(ph => ph.memberId === member.id).length >= 5)
          return res.status(400).json({ error: 'You already have 5 live photos in the Gallery. Please wait for one to expire (24 hours) before posting more.' });
        const { image, error: imageError } = validNoticeImage(b.image, 'Photo', 300 * 1024);
        if (imageError) return res.status(400).json({ error: imageError });
        if (!image) return res.status(400).json({ error: 'Please choose a photo first.' });
        const now = new Date();
        // Gallery bytes go to private Blob storage, not the state JSON
        // (audit fix); state keeps only metadata + path. photoGet and
        // ?galleryImg= serve it back in the same shape as before.
        const photoId = uid();
        const imgMatch = String(image).match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
        const imgBuf = Buffer.from(imgMatch[2], 'base64');
        const ext = imgMatch[1] === 'png' ? 'png' : imgMatch[1] === 'webp' ? 'webp' : 'jpg';
        const imagePath = 'gym-cell/gallery/' + photoId + '.' + ext;
        await put(imagePath, imgBuf, { access: 'private', allowOverwrite: false,
          contentType: 'image/' + imgMatch[1], ttlDays: 2 });
        s.photos.unshift({ id: photoId, memberId: member.id, name, caption,
          imagePath, imageType: 'image/' + imgMatch[1], imageSize: imgBuf.length, likes: 0,
          createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + PHOTO_TTL_MS).toISOString() });
        notify('photo', 'New gallery photo', name + ' posted a photo in the Gallery.');
        break;
      }
      case 'photoDelete': {
        // Admin koi bhi photo hata sakta hai; member sirf APNI uploaded
        // photo (Dilip, 2027-01-01). Server-side enforce hota hai.
        const gonePhoto = (s.photos || []).find(x => x.id === b.id) ||
          (s.pendingPhotos || []).find(x => x.id === b.id);
        if (!gonePhoto) return res.status(404).json({ error: 'Photo not found.' });
        const isAdmin = admin();
        if (!isAdmin && !(me && gonePhoto.memberId === me.id))
          return res.status(403).json({ error: 'You can delete only your own gallery photo.' });
        s.photos = (s.photos || []).filter(x => x.id !== b.id);
        s.pendingPhotos = (s.pendingPhotos || []).filter(x => x.id !== b.id);
        if (gonePhoto.imagePath) await deleteBlobs([gonePhoto.imagePath]);
        if (isAdmin) logAdmin('Gallery photo removed: ' + gonePhoto.name);
        break;
      }
      case 'photoGet': {
        if (!me && !admin()) return res.status(403).json({ error: 'Members only. Please join and login first.' });
        const ph = (s.photos || []).find(x => x.id === b.id);
        if (!ph) return res.status(404).json({ error: 'Photo not found.' });
        if (ph.imagePath) {
          const r = await get(ph.imagePath, { access: 'private', useCache: false });
          if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'Photo not found.' });
          const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
          return res.status(200).json({ ok: true, id: ph.id,
            image: 'data:' + (ph.imageType || 'image/jpeg') + ';base64,' + buf.toString('base64') });
        }
        return res.status(200).json({ ok: true, id: ph.id, image: ph.image });
      }
      case 'photoLike': {
        if (needMember()) return;
        const ph = (s.photos || []).find(x => x.id === b.id);
        if (!ph) return res.status(400).json({ error: 'Photo not found.' });
        if (!Array.isArray(ph.likedBy)) ph.likedBy = [];
        const liked = ph.likedBy.includes(me.id);
        if (Number(b.delta) < 0) ph.likedBy = ph.likedBy.filter(x => x !== me.id);
        else if (!liked) ph.likedBy.push(me.id);
        ph.likes = ph.likedBy.length;
        await save(s);
        return res.status(200).json({ ok: true, id: ph.id, likes: ph.likes, liked: ph.likedBy.includes(me.id) });
      }
      case 'setJoinWindow': {
        if (needAdmin()) return;
        if (typeof b.open !== 'boolean')
          return res.status(400).json({ error: 'Please choose ON or OFF for the Join Window.' });
        if (!s.settings || typeof s.settings !== 'object') s.settings = { whatsappLink: '' };
        s.settings.joinOpen = b.open;
        s.settings.joinChangedBy = adminName();
        s.settings.joinChangedAt = logAdmin(b.open ? 'Join window opened' : 'Join window closed');
        break;
      }
      case 'setWhatsapp': {
        if (needAdmin()) return;
        const link = clean(b.link, 300);
        if (link && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(link)) return res.status(400).json({ error: 'Enter a valid WhatsApp group link.' });
        s.settings.whatsappLink = link;
        logAdmin('WhatsApp group link updated');
        break;
      }
      case 'notifMarkRead': {
        if (needAdmin()) return;
        if (!Array.isArray(s.notifications)) s.notifications = [];
        if (Array.isArray(b.ids)) { // seen on opening the Notifications section
          const ids = new Set(b.ids.slice(0, 50).map(x => clean(x, 60)));
          for (const n of s.notifications) if (ids.has(n.id)) n.read = true;
        }
        else if (b.id) { const n = s.notifications.find(x => x.id === b.id); if (n) n.read = true; }
        else for (const n of s.notifications) n.read = true;
        await save(s);
        return res.status(200).json({ ok: true, notifUnread: unreadCount(s), notifications: s.notifications.slice(0, 50) });
      }
      case 'pushSubscribe': {
        // Only after Admin PIN / Face ID — nobody else can subscribe.
        if (needAdmin()) return;
        const sub = b.subscription || {};
        const endpoint = clean(sub.endpoint, 600);
        const p256dh = clean(sub.keys && sub.keys.p256dh, 200);
        const auth = clean(sub.keys && sub.keys.auth, 100);
        if (!validPushSub({ endpoint, keys: { p256dh, auth } }))
          return res.status(400).json({ error: 'Notifications could not be enabled on this device. Please try again.' });
        if (!Array.isArray(s.pushSubs)) s.pushSubs = [];
        s.pushSubs = s.pushSubs.filter(x => x.endpoint !== endpoint);
        s.pushSubs.push({ endpoint, keys: { p256dh, auth }, label: clean(b.label, 60) || 'Admin device', createdAt: new Date().toISOString() });
        s.pushSubs = s.pushSubs.slice(-10);
        await save(s);
        return res.status(200).json({ ok: true, devices: s.pushSubs.length });
      }
      case 'pushUnsubscribe': {
        if (needAdmin()) return;
        const endpoint = clean(b.endpoint, 600);
        s.pushSubs = (s.pushSubs || []).filter(x => x.endpoint !== endpoint);
        await save(s);
        return res.status(200).json({ ok: true, devices: s.pushSubs.length });
      }
      case 'pushTest': {
        if (needAdmin()) return;
        if (!(s.pushSubs || []).length)
          return res.status(400).json({ error: 'No device has notifications enabled yet. Tap Enable notifications first.' });
        const test = { type: 'test', title: 'Test notification', body: 'Notifications are working. New join requests and complaints will alert you here.' };
        await sendPushes(s, [test]);
        return res.status(200).json({ ok: true, devices: s.pushSubs.length });
      }
      case 'adminEmailTest': {
        if (needAdmin()) return;
        if (!emailProvider())
          return res.status(503).json({ error: 'Email code is not set up yet. Please add the email service key in Vercel settings, then try again.' });
        const tr = await sendTestEmail();
        if (!tr.ok)
          return res.status(502).json({ error: 'Test email could not be sent. Please check the email service setup and try again.' });
        return res.status(200).json({ ok: true });
      }
      case 'adminPinChangeRequest': {
        if (needAdmin()) return;
        if (!adminPinOk(s, b.oldPin))
          return res.status(403).json({ error: 'Old Admin PIN is incorrect.' });
        if (!emailProvider())
          return res.status(503).json({ error: 'Email code is not set up yet. Please add the email service key in Vercel settings, then try again. Your PIN has not changed.' });
        const nowMs = Date.now();
        const prev = s.pinChange || {};
        if (prev.lastSentAt && nowMs - prev.lastSentAt < 60 * 1000)
          return res.status(429).json({ error: 'Please wait 1 minute before asking for a new code.' });
        if (prev.day === new Date().toISOString().slice(0, 10) && (prev.count || 0) >= 5)
          return res.status(429).json({ error: 'Too many codes today. Please try again tomorrow.' });
        const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        const codeFields = pinFields(code);
        s.pinChange = { codeHash: codeFields.pinHash, salt: codeFields.pinSalt, expiresAt: nowMs + 10 * 60 * 1000,
          attempts: 0, lastSentAt: nowMs, day: new Date().toISOString().slice(0, 10),
          count: prev.day === new Date().toISOString().slice(0, 10) ? (prev.count || 0) + 1 : 1 };
        const mailRes = await sendPinCodeEmail(code); const mailOk = !!(mailRes && mailRes.ok);
        if (!mailOk) {
          s.pinChange = { ...prev, lastSentAt: nowMs };
          await save(s);
          return res.status(502).json({ error: 'The code email could not be sent. Please check the email service setup and try again. Your PIN has not changed.' });
        }
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'adminPinChangeConfirm': {
        if (needAdmin()) return;
        const pc = s.pinChange;
        if (!pc || !pc.codeHash || Date.now() > pc.expiresAt)
          return res.status(400).json({ error: 'This code has expired. Please ask for a new code.' });
        if ((pc.attempts || 0) >= 5) {
          s.pinChange = null; await save(s);
          return res.status(429).json({ error: 'Too many wrong codes. Please ask for a new code.' });
        }
        if (!pinOk({ pinHash: pc.codeHash, pinSalt: pc.salt }, b.code)) {
          pc.attempts = (pc.attempts || 0) + 1;
          if (pc.attempts >= 5) s.pinChange = null;
          await save(s);
          return res.status(403).json({ error: 'Incorrect code. Please check the email and try again.' });
        }
        const newPin = String(b.newPin || '');
        if (!/^\d{6}$/.test(newPin))
          return res.status(400).json({ error: 'New Admin PIN must be exactly 6 digits.' });
        if (newPin !== String(b.confirmNewPin || ''))
          return res.status(400).json({ error: 'New PIN and confirm PIN do not match.' });
        if (adminPinOk(s, newPin))
          return res.status(400).json({ error: 'New PIN is the same as the old PIN. Please choose a different PIN.' });
        const f = pinFields(newPin);
        s.adminPinHash = f.pinHash; s.adminPinSalt = f.pinSalt;
        s.pinChange = null; s.adminSessions = [];
        s.adminLog = [{ id: uid(), text: 'Admin PIN changed', by: adminName(), at: new Date().toISOString() }, ...(s.adminLog || [])].slice(0, 50);
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'adminPinForgotRequest': {
        // Forgot Admin PIN (Dilip, 2026-12-30): no PIN needed to ASK,
        // the code goes only to sir's email. Rate limited so nobody
        // can spam sir's inbox: 1 code/minute, max 5/day.
        if (!emailProvider())
          return res.status(503).json({ error: 'Email code is not set up yet. Please add the email service key in Vercel settings, then try again. Your PIN has not changed.' });
        const nowMs = Date.now();
        const prev = s.pinForgot || {};
        if (prev.lastSentAt && nowMs - prev.lastSentAt < 60 * 1000)
          return res.status(429).json({ error: 'Please wait 1 minute before asking for a new code.' });
        if (prev.day === new Date().toISOString().slice(0, 10) && (prev.count || 0) >= 5)
          return res.status(429).json({ error: 'Too many codes today. Please try again tomorrow.' });
        const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        const codeFields = pinFields(code);
        const mailRes = await sendPinForgotEmail(code);
        if (!mailRes || !mailRes.ok) {
          s.pinForgot = { ...prev, lastSentAt: nowMs };
          await save(s);
          return res.status(502).json({ error: 'The code email could not be sent. Please check the email service setup and try again. Your PIN has not changed.' });
        }
        s.pinForgot = { codeHash: codeFields.pinHash, salt: codeFields.pinSalt, expiresAt: nowMs + 10 * 60 * 1000,
          attempts: 0, lastSentAt: nowMs, day: new Date().toISOString().slice(0, 10),
          count: prev.day === new Date().toISOString().slice(0, 10) ? (prev.count || 0) + 1 : 1 };
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'adminPinForgotConfirm': {
        const pc = s.pinForgot;
        if (!pc || !pc.codeHash || Date.now() > pc.expiresAt)
          return res.status(400).json({ error: 'This code has expired. Please tap Forgot PIN and ask for a new code.' });
        if ((pc.attempts || 0) >= 5) {
          s.pinForgot = { ...pc, codeHash: '', salt: '' }; await save(s);
          return res.status(429).json({ error: 'Too many wrong codes. Please ask for a new code.' });
        }
        if (!pinOk({ pinHash: pc.codeHash, pinSalt: pc.salt }, b.code)) {
          pc.attempts = (pc.attempts || 0) + 1;
          if (pc.attempts >= 5) { pc.codeHash = ''; pc.salt = ''; }
          await save(s);
          return res.status(403).json({ error: 'Incorrect code. Please check the email and try again.' });
        }
        const newPin = String(b.newPin || '');
        if (!/^\d{6}$/.test(newPin))
          return res.status(400).json({ error: 'New Admin PIN must be exactly 6 digits.' });
        if (newPin !== String(b.confirmNewPin || ''))
          return res.status(400).json({ error: 'New PIN and confirm PIN do not match.' });
        if (adminPinOk(s, newPin))
          return res.status(400).json({ error: 'New PIN is the same as the old PIN. Please choose a different PIN.' });
        const f = pinFields(newPin);
        s.adminPinHash = f.pinHash; s.adminPinSalt = f.pinSalt;
        s.pinForgot = null; s.pinChange = null; s.adminSessions = [];
        // Face ID credentials (adminCreds) are untouched.
        s.adminLog = [{ id: uid(), text: 'Admin PIN reset by email code (Forgot PIN)', by: 'Admin', at: new Date().toISOString() }, ...(s.adminLog || [])].slice(0, 50);
        await save(s);
        return res.status(200).json({ ok: true });
      }
      case 'dangerView': {
        if (needAdmin()) return;
        // Danger Zone View (Dilip, 2026-12-30: "Delete krne se pahle
        // view ka bhi option aana chahiye ki kya kya delete ho rha
        // hai"): read-only list of exactly what that one delete would
        // remove. Admin only (mobile numbers included), nothing is
        // deleted here, chat message text is never shown.
        const cat = String(b.category || '');
        const nameOf = id => { const m = (s.members || []).find(x => x.id === id); return m ? m.name : 'Old member'; };
        const when = v => v ? new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
        const batchShift = x => [(x.batch ? 'Batch ' + x.batch : 'No batch'), x.shift || ''].filter(Boolean).join(' • ');
        let items = null;
        if (cat === 'attendance')
          items = [...(s.visits || [])].sort((a, b2) => String(b2.inAt).localeCompare(String(a.inAt)))
            .map(v => ({ title: nameOf(v.memberId), detail: 'In: ' + when(v.inAt) + ' • Out: ' + (v.outAt ? when(v.outAt) : 'still inside') }));
        else if (cat === 'members')
          items = (s.members || []).map(m => ({ title: m.name, detail: [batchShift(m), m.designation || '', m.phone ? '+91 ' + phone10(m.phone) : ''].filter(Boolean).join(' • ') }));
        else if (cat === 'joinRequests')
          items = [...(s.joinRequests || [])].sort((a, b2) => String(b2.createdAt || '').localeCompare(String(a.createdAt || '')))
            .map(r => ({ title: r.name, detail: [batchShift(r), r.designation || '', r.phone ? '+91 ' + phone10(r.phone) : '', 'Status: ' + (r.status || 'pending'), when(r.createdAt)].filter(Boolean).join(' • ') }));
        else if (cat === 'notices')
          items = (s.notices || []).map(n => ({ title: n.title, detail: ['By ' + (n.postedBy || n.by || 'Admin'), when(n.createdAt), n.pinned ? '📌 Pinned' : '', n.image ? 'Photo attached' : '', n.pdf ? 'PDF attached' : ''].filter(Boolean).join(' • ') }));
        else if (cat === 'gallery')
          items = (s.photos || []).map(ph => ({ title: ph.name, detail: [ph.caption || '', 'Posted: ' + when(ph.createdAt), '❤️ ' + ((ph.likedBy || []).length || ph.likes || 0), 'Deletes itself: ' + when(ph.expiresAt)].filter(Boolean).join(' • ') }));
        else if (cat === 'chat') {
          const pairs = {};
          for (const m of (s.chats || [])) {
            const k = chatPair(m.from, m.to);
            const e = pairs[k] || (pairs[k] = { a: m.from, b: m.to, n: 0, last: '' });
            e.n++; if (String(m.at) > e.last) e.last = m.at;
          }
          items = Object.values(pairs).sort((x, y) => String(y.last).localeCompare(String(x.last)))
            .map(e => ({ title: nameOf(e.a) + ' ↔ ' + nameOf(e.b), detail: e.n + ' message' + (e.n === 1 ? '' : 's') + ' • Last: ' + when(e.last) }));
        }
        else if (cat === 'complaints')
          items = (s.complaints || []).map(c => ({ title: (c.type === 'demand' ? 'Demand' : 'Complaint') + ': ' + (c.machine || ''), detail: [c.name || '', batchShift(c), c.detail || '', 'Status: ' + (c.status || 'pending'), c.phone ? '+91 ' + phone10(c.phone) : '', when(c.createdAt)].filter(Boolean).join(' • ') }));
        else if (cat === 'feedback')
          items = (s.feedbacks || []).map(f => ({ title: f.name, detail: ['⭐'.repeat(Math.max(1, Math.min(5, f.rating || 5))), f.message || '', when(f.createdAt)].filter(Boolean).join(' • ') }));
        else if (cat === 'maintenance')
          items = (s.maintenance || []).map(m => ({ title: m.title, detail: [m.status || '', m.date || '', m.description || '', m.reportedBy ? 'Reported by ' + m.reportedBy : '', m.cost ? 'Cost ₹' + m.cost : ''].filter(Boolean).join(' • ') }));
        else if (cat === 'equipment')
          items = (s.equipment || []).map(e => ({ title: e.name, detail: ['Qty ' + (e.quantity || 1), e.condition || '', e.note || ''].filter(Boolean).join(' • ') }));
        else if (cat === 'bugReports')
          items = (s.bugReports || []).map(r => ({ title: r.name || 'Guest', detail: [r.description || '', 'Page: ' + (r.page || ''), 'Status: ' + (r.status || 'new'), r.screenshot ? 'Screenshot attached' : '', r.phone ? '+91 ' + phone10(r.phone) : '', when(r.createdAt)].filter(Boolean).join(' • ') }));
        else if (cat === 'notifications')
          items = (s.notifications || []).map(n => ({ title: n.title, detail: [n.body || '', when(n.createdAt), n.read ? 'Seen' : 'New'].filter(Boolean).join(' • ') }));
        else return res.status(400).json({ error: 'Please choose one thing to view.' });
        const total = cat === 'chat' ? (s.chats || []).length : items.length;
        return res.status(200).json({ ok: true, category: cat, total, shown: Math.min(items.length, 300),
          truncated: items.length > 300, items: items.slice(0, 300) });
      }
      case 'dangerDelete': {
        if (needAdmin()) return;
        // Danger Zone: ONE category at a time only (Dilip, 2026-12-30:
        // "jo delete krna h ek ek ka option aaye sab ek sath delete na ho").
        // There is no delete-everything action any more. The Admin PIN
        // must be entered again; a Face ID session alone is not enough.
        if (!adminPinOk(s, b.confirmPin))
          return res.status(403).json({ error: 'Incorrect Admin PIN. Danger Zone action cancelled — nothing was deleted.' });
        upgradeAdminPinHash(s, b.confirmPin);
        const cat = String(b.category || '');
        let label = '';
        if (cat === 'attendance') { s.visits = []; label = 'Attendance records deleted'; }
        else if (cat === 'members') {
          // Dependent records/blobs go too, or they would be orphans
          // pointing at members who no longer exist.
          const blobPaths = [];
          for (const m of (s.members || []))
            if (m.profilePic && m.profilePic.path) blobPaths.push(m.profilePic.path);
          for (const ph of [...(s.photos || []), ...(s.pendingPhotos || [])])
            if (ph.imagePath) blobPaths.push(ph.imagePath);
          await deleteBlobs(blobPaths);
          s.members = []; s.sessions = []; s.profileRequests = [];
          s.trainer = {}; s.memberPushSubs = []; s.chatRequests = []; s.chatAccepted = [];
          s.chats = []; s.visits = []; s.photos = []; s.pendingPhotos = [];
          for (const listName of ['complaints', 'feedbacks', 'bugReports'])
            for (const x of s[listName] || []) x.memberId = '';
          label = 'All members deleted';
        }
        else if (cat === 'joinRequests') { s.joinRequests = []; label = 'Join requests deleted'; }
        else if (cat === 'notices') {
          for (const n of (s.notices || [])) await deleteNoticePdf(n);
          s.notices = []; label = 'All notices deleted';
        }
        else if (cat === 'gallery') {
          await deleteBlobs([...(s.photos || []), ...(s.pendingPhotos || [])].map(ph => ph.imagePath));
          s.photos = []; s.pendingPhotos = []; label = 'Gallery photos deleted';
        }
        else if (cat === 'chat') {
          s.chats = []; s.chatRequests = []; s.chatAccepted = [];
          label = 'Chat messages deleted';
        }
        else if (cat === 'complaints') {
          const goneIds = new Set((s.complaints || []).map(c => c.id));
          s.maintenance = (s.maintenance || []).filter(m => !m.complaintId || !goneIds.has(m.complaintId));
          s.complaints = []; label = 'Complaints & demands deleted';
        }
        else if (cat === 'feedback') { s.feedbacks = []; label = 'Feedback deleted'; }
        else if (cat === 'maintenance') { s.maintenance = []; label = 'Maintenance entries deleted'; }
        else if (cat === 'equipment') { s.equipment = []; label = 'Equipment list deleted'; }
        else if (cat === 'bugReports') {
          for (const r of (s.bugReports || []))
            if (r.screenshot && r.screenshot.path) { try { await del(r.screenshot.path); } catch {} }
          s.bugReports = []; label = 'Bug reports deleted';
        }
        else if (cat === 'notifications') { s.notifications = []; label = 'Admin notifications deleted'; }
        else return res.status(400).json({ error: 'Please choose one thing to delete.' });
        s.adminLog = [{ id: uid(), text: label, by: adminName(), at: new Date().toISOString() }, ...(s.adminLog || [])].slice(0, 50);
        await save(s);
        return res.status(200).json({ ok: true, state: publicState(s) });
      }
      case 'trainerSetAdd': case 'trainerSetDelete': case 'trainerBodySave': case 'trainerWater':
      case 'trainerLevel': case 'trainerTaskStart': case 'trainerTaskDone': {
        // MY TRAINER: login member ka apna record, dusre ka kabhi nahi.
        if (needMember()) return;
        const t = trainerOf(s, me.id);
        if (b.action === 'trainerSetAdd') {
          const ex = clean(b.ex, 80);
          const weight = Number(b.weight), reps = Math.round(Number(b.reps));
          if (!ex) return res.status(400).json({ error: 'Please choose an exercise first.' });
          if (!(weight >= 0 && weight <= 500)) return res.status(400).json({ error: 'Enter the weight in kg (0 for bodyweight).' });
          if (!(reps >= 1 && reps <= 200)) return res.status(400).json({ error: 'Enter how many reps you did.' });
          t.sets.push({ id: uid(), ex, weight, reps, date: dayIST(new Date().toISOString()), at: new Date().toISOString() });
          t.sets = t.sets.slice(-300);
        } else if (b.action === 'trainerSetDelete') {
          t.sets = t.sets.filter(x => x.id !== String(b.id || ''));
        } else if (b.action === 'trainerBodySave') {
          const height = Number(b.height), weight = Number(b.weight);
          if (!(height >= 100 && height <= 250)) return res.status(400).json({ error: 'Enter your height in cm, like 170.' });
          if (!(weight >= 25 && weight <= 300)) return res.status(400).json({ error: 'Enter your weight in kg, like 65.' });
          t.body = { height, weight, updatedAt: new Date().toISOString() };
        } else if (b.action === 'trainerLevel' || b.action === 'trainerTaskStart' || b.action === 'trainerTaskDone') {
          // Level + aaj ke task Done marking timing ke saath — sirf apna record.
          const level = ['beginner', 'intermediate', 'expert'].includes(b.level) ? b.level : t.level;
          t.level = level;
          const today = dayIST(new Date().toISOString());
          let day = t.taskDays.find(d => d.date === today && d.level === level);
          if (!day) {
            day = { date: today, level, startedAt: null, finishedAt: null, done: {} };
            t.taskDays.push(day);
          }
          if (!day.done || typeof day.done !== 'object') day.done = {};
          if (b.action === 'trainerTaskStart') {
            if (!day.startedAt) day.startedAt = new Date().toISOString();
          } else if (b.action === 'trainerTaskDone') {
            const ex = clean(b.ex, 80);
            if (!ex) return res.status(400).json({ error: 'Please choose an exercise first.' });
            if (b.done) {
              if (!day.startedAt) day.startedAt = new Date().toISOString();
              if (!day.done[ex]) day.done[ex] = new Date().toISOString();
            } else delete day.done[ex];
            const total = Math.max(1, Math.min(20, Math.round(Number(b.total) || 0)));
            day.finishedAt = Object.keys(day.done).length >= total ? new Date().toISOString() : null;
          }
          t.taskDays = t.taskDays.slice(-31);
        } else {
          const today = dayIST(new Date().toISOString());
          if (!t.water || t.water.date !== today) t.water = { date: today, glasses: 0 };
          // Optimistic client sends the final count after rapid taps;
          // delta remains supported for older installed copies.
          t.water.glasses = Number.isFinite(Number(b.glasses))
            ? Math.max(0, Math.min(30, Math.round(Number(b.glasses))))
            : Math.max(0, Math.min(30, (t.water.glasses || 0) + (Number(b.delta) > 0 ? 1 : -1)));
        }
        await save(s);
        return res.status(200).json({ ok: true, trainer: trainerPayload(s, me) });
      }
      default: return res.status(400).json({ error: 'Unknown action.' });
    }
    await save(s);
    if (await sendPushes(s, pendingPush)) await save(s);
    const out = publicState(s, me);
    if (stripEchoImageId) out.notices = out.notices.map(n => n.id === stripEchoImageId ? { ...n, image: '' } : n);
    return res.status(200).json({ ok: true, state: out });
  } catch (e) {
    if (e && e.code === 'STATE_CONFLICT')
      return res.status(409).json({ error: 'Data changed at the same time. Please try again.', code: 'STATE_CONFLICT', retryable: true });
    console.error('GYM CELL server error', e && e.message);
    return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  }
}
