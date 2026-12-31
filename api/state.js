import { get, put, del } from '@vercel/blob';
import crypto from 'node:crypto';
import { PIN_CODE_TO, emailProvider, sendPinCodeEmail, sendPinForgotEmail, sendTestEmail } from './_email.js';
import { attendanceShiftStatus } from './_attendance-shift.js';
import { competitionBreakdown, competitionGaps, monthlyCompetition } from './_competition.js';

const PATH = 'gym-cell/state.json';
const GYM = { lat: 25.8279574, lng: 71.4003976, radius: 50 };

// Default weekly workout plan (admin can edit each day from the Admin tab;
// edits are stored in state.workout and merged over these defaults).
const DEFAULT_WORKOUT = {
  mon: { title: 'Chest + Triceps', exercises: ['Push-ups — 3 sets × 10–12 reps', 'Dumbbell Bench Press — 3 sets × 10 reps', 'Incline Dumbbell Press — 3 sets × 10 reps', 'Dumbbell Fly — 3 sets × 12 reps', 'Triceps Pushdown — 3 sets × 12 reps', 'Overhead Dumbbell Extension — 2 sets × 12 reps'] },
  tue: { title: 'Back + Biceps', exercises: ['Lat Pulldown — 3 sets × 10 reps', 'Seated Cable Row — 3 sets × 10 reps', 'One-Arm Dumbbell Row — 3 sets × 10 reps each side', 'Straight-Arm Pulldown — 2 sets × 12 reps', 'Dumbbell Curl — 3 sets × 12 reps', 'Hammer Curl — 2 sets × 12 reps'] },
  wed: { title: 'Legs', exercises: ['Bodyweight Squats — 3 sets × 15 reps', 'Leg Press — 3 sets × 12 reps', 'Dumbbell Lunges — 2 sets × 10 reps each leg', 'Leg Extension — 3 sets × 12 reps', 'Lying Leg Curl — 3 sets × 12 reps', 'Standing Calf Raise — 3 sets × 15 reps'] },
  thu: { title: 'Shoulders + Abs', exercises: ['Dumbbell Shoulder Press — 3 sets × 10 reps', 'Lateral Raise — 3 sets × 12 reps', 'Front Raise — 2 sets × 12 reps', 'Reverse Fly — 2 sets × 12 reps', 'Plank — 3 sets × 30 seconds', 'Crunches — 3 sets × 15 reps'] },
  fri: { title: 'Arms + Chest (Light)', exercises: ['Incline Push-ups — 3 sets × 12 reps', 'Machine Chest Press — 3 sets × 12 reps', 'Barbell Curl — 3 sets × 10 reps', 'Triceps Pushdown — 3 sets × 12 reps', 'Incline Dumbbell Curl — 2 sets × 12 reps', 'Bench Dips — 2 sets × 10 reps'] },
  sat: { title: 'Full Body + Cardio', exercises: ['Treadmill Walk — 10 minutes', 'Goblet Squat — 3 sets × 12 reps', 'Push-ups — 3 sets × 10 reps', 'Lat Pulldown — 3 sets × 10 reps', 'Dumbbell Deadlift — 3 sets × 10 reps', 'Cycling — 10 minutes'] },
  sun: { title: 'Rest / Recovery', exercises: ['Easy Walk — 20–30 minutes', 'Full-Body Stretching — 10 minutes', 'Neck & Shoulder Stretch — 2 minutes', 'Hip & Hamstring Stretch — 2 minutes', 'Deep Breathing — 5 minutes'] }
};
const WORKOUT_DAYS = Object.keys(DEFAULT_WORKOUT);
function workoutPlan(s) {
  const plan = {};
  for (const d of WORKOUT_DAYS) {
    const saved = s.workout && s.workout[d];
    plan[d] = saved && saved.title && Array.isArray(saved.exercises) && saved.exercises.length
      ? { title: saved.title, exercises: saved.exercises }
      : DEFAULT_WORKOUT[d];
  }
  return plan;
}
const empty = () => ({ adminPinHash: '', adminPinSalt: '', pinChange: null, pinForgot: null, members: [], visits: [], joinRequests: [], notices: [], maintenance: [], equipment: [], complaints: [], feedbacks: [], workout: {}, photos: [], pendingPhotos: [], settings: { whatsappLink: '', joinOpen: false, joinChangedBy: '', joinChangedAt: '' }, sessions: [], loginFails: {}, adminCreds: [], adminSessions: [], webauthnChallenges: [], notifications: [], pushSubs: [], profileRequests: [], adminLog: [], chats: [], memberPushSubs: [], chatRequests: [], chatAccepted: [], trainer: {} });

async function load() {
  // get() returns null only when the state file does not exist yet (first run).
  // Any other failure (auth, network, corrupt JSON) must throw so the caller
  // returns an error instead of saving an empty state over the real data.
  const r = await get(PATH, { access: 'private', useCache: false });
  if (!r) return empty();
  if (r.statusCode !== 200) throw new Error('Saved data could not be read. Please try again.');
  const text = await new Response(r.stream).text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Saved data could not be read. Please try again.'); }
  const state = { ...empty(), ...parsed };
  // Join Window (Dilip, 2026-12-30): shuruaat mein OFF — purane data
  // mein joinOpen na ho to band hi rahega, Admin ON kare tab khulega.
  state.settings = { whatsappLink: '', joinOpen: false, joinChangedBy: '', joinChangedAt: '', ...(parsed.settings || {}) };
  if (prunePhotos(state)) await save(state);
  return state;
}
const PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
function prunePhotos(s) {
  // Snapchat-style: pics are never stored beyond 24 hours from posting.
  // No admin approval (Dilip, 2026-12-30): a member's pic goes live at
  // once; the admin can only view and remove gallery photos. Any old
  // pending pics from the approval days go live here (still expiring
  // 24h after they were posted) instead of being lost.
  const now = Date.now();
  const before = (s.photos || []).length + (s.pendingPhotos || []).length;
  const hadPending = (s.pendingPhotos || []).length > 0;
  if (hadPending) {
    for (const ph of s.pendingPhotos) {
      const created = Date.parse(ph.createdAt);
      if (isFinite(created) && created + PHOTO_TTL_MS > now &&
          !(s.photos || []).some(x => x.id === ph.id)) {
        s.photos = s.photos || [];
        s.photos.push({ id: ph.id, memberId: ph.memberId, name: ph.name, caption: ph.caption,
          image: ph.image, likes: 0, createdAt: ph.createdAt,
          expiresAt: new Date(created + PHOTO_TTL_MS).toISOString() });
      }
    }
    s.pendingPhotos = [];
    s.photos.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }
  s.photos = (s.photos || []).filter(ph => {
    const exp = ph.expiresAt ? Date.parse(ph.expiresAt) : Date.parse(ph.createdAt) + PHOTO_TTL_MS;
    return isFinite(exp) && exp > now;
  });
  return hadPending || s.photos.length !== before;
}
async function save(state) {
  const body = JSON.stringify(state);
  // Daily backup snapshot (review fix 2026-12-30): first write of each
  // IST day also keeps a copy, so a bad overwrite/reset is recoverable.
  try {
    const bk = 'gym-cell/backup-' + dayIST(new Date().toISOString()) + '.json';
    const existing = await get(bk, { access: 'private', useCache: false }).catch(() => null);
    if (!existing) await put(bk, body, { access: 'private', allowOverwrite: false, contentType: 'application/json' });
  } catch { /* backup is best-effort, never block the real save */ }
  try {
    await put(PATH, body, { access: 'private', allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 0 });
  } catch {
    // One retry for a transient Blob/network failure before giving up.
    await put(PATH, body, { access: 'private', allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 0 });
  }
}
function distM(a, b, c, d) {
  const R = 6371000, p = Math.PI / 180;
  const x = (c - a) * p, y = (d - b) * p;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const clean = (v, n = 120) => String(v ?? '').trim().slice(0, n);
const dayIST = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const prevDay = day => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
function streakOf(daySet) {
  // Consecutive IST visit days ending today, or yesterday if today has no
  // visit yet (streak stays alive until a full day is missed).
  const today = dayIST(new Date().toISOString());
  let cur = daySet.has(today) ? today : prevDay(today);
  if (!daySet.has(cur)) return 0;
  let streak = 0;
  while (daySet.has(cur)) { streak++; cur = prevDay(cur); }
  return streak;
}
function bestStreakOf(daySet) {
  let best = 0;
  for (const day of daySet) {
    if (daySet.has(prevDay(day))) continue; // only count from a run's first day
    let run = 0, cur = day;
    while (daySet.has(cur)) { run++; cur = nextDay(cur); }
    if (run > best) best = run;
  }
  return best;
}
const nextDay = day => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
function weekOf(daySet) {
  // Current IST week, Monday..Sunday: true where the member visited.
  const today = dayIST(new Date().toISOString());
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; // Mon=0
  let monday = today;
  for (let i = 0; i < dow; i++) monday = prevDay(monday);
  const week = [];
  let cur = monday;
  for (let i = 0; i < 7; i++) { week.push(daySet.has(cur)); cur = nextDay(cur); }
  return { week, todayIndex: dow, todayDone: daySet.has(today) };
}
function memberStats(s) {
  const stats = {};
  for (const m of s.members) stats[m.id] = { days: 0, totalVisits: 0, lastVisit: null, streak: 0, bestStreak: 0, week: [false,false,false,false,false,false,false], todayIndex: 0, todayDone: false, _days: new Set() };
  for (const v of s.visits) {
    const st = stats[v.memberId];
    if (!st) continue;
    st.totalVisits++;
    st._days.add(dayIST(v.inAt));
    if (!st.lastVisit || v.inAt > st.lastVisit) st.lastVisit = v.inAt;
  }
  for (const id of Object.keys(stats)) {
    const st = stats[id];
    st.days = st._days.size;
    st.streak = streakOf(st._days);
    st.bestStreak = bestStreakOf(st._days);
    const w = weekOf(st._days);
    st.week = w.week; st.todayIndex = w.todayIndex; st.todayDone = w.todayDone;
    delete st._days;
  }
  return stats;
}
function currentCompetition(s) {
  const month = dayIST(new Date().toISOString()).slice(0, 7);
  return { month, ranked: monthlyCompetition(s.members, s.visits, month, dayIST, bestStreakOf) };
}
function leaderboard(s, stats, competition = currentCompetition(s)) {
  // Monthly Championship Points: rank 1-10, including everyone tied at
  // rank 10. Ranking is points, then days, then longest monthly streak;
  // all three equal means a shared rank. No phone numbers.
  return competition.ranked.filter(x => x.rank <= 10).map(x => ({
    ...x,
    currentStreak: (stats[x.memberId] || {}).streak || 0,
  }));
}
function myCompetition(s, me, competition = currentCompetition(s)) {
  const row = competition.ranked.find(x => x.memberId === me.id) || null;
  const breakdown = row ? row.breakdown : competitionBreakdown(0, 0);
  return {
    ym: competition.month,
    rank: row ? row.rank : 0,
    days: row ? row.days : 0,
    entries: row ? row.entries : 0,
    longestStreak: row ? row.longestStreak : 0,
    points: breakdown.points,
    breakdown,
    certificateType: row ? row.certificateType : 'none',
    eligible: !!(row && row.eligible),
    ...competitionGaps(competition.ranked, row),
  };
}
function streakChampions(s, stats) {
  // Top 5 current streaks (consecutive IST visit days), no phone numbers.
  return s.members
    .map(m => ({ memberId: m.id, name: m.name, batch: m.batch || '', shift: m.shift,
      streak: (stats[m.id] || {}).streak || 0, bestStreak: (stats[m.id] || {}).bestStreak || 0, days: (stats[m.id] || {}).days || 0 }))
    .filter(x => x.streak > 0)
    .sort((a, b) => b.streak - a.streak || b.days - a.days || a.name.localeCompare(b.name))
    .slice(0, 5);
}

// Member login: 4-digit PIN hashed with a random salt (never stored/shown in
// plain text), session tokens hashed with a 30-day expiry.
const phone10 = v => String(v || '').replace(/\D/g, '').slice(-10);
const hashPin = (pin, salt) => crypto.createHash('sha256').update(salt + ':' + pin).digest('hex');
function pinFields(pin) {
  const salt = crypto.randomBytes(12).toString('hex');
  return { pinSalt: salt, pinHash: hashPin(pin, salt) };
}
function pinOk(person, pin) {
  if (!person || !person.pinHash || !person.pinSalt) return false;
  const a = Buffer.from(hashPin(String(pin || ''), person.pinSalt));
  const b = Buffer.from(person.pinHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// Admin PIN: env var until changed in-app, then salted hash in state
// (Dilip, 2026-12-30 — change needs old PIN + emailed code).
function adminPinOk(s, pin) {
  if (s && s.adminPinHash && s.adminPinSalt)
    return pinOk({ pinHash: s.adminPinHash, pinSalt: s.adminPinSalt }, pin);
  return !!(process.env.ADMIN_PIN && String(pin || '') === process.env.ADMIN_PIN);
}
const validPin = pin => /^\d{4}$/.test(String(pin || ''));
function authMember(s, token) {
  if (!token) return null;
  const th = crypto.createHash('sha256').update(String(token)).digest('hex');
  const now = Date.now();
  s.sessions = (s.sessions || []).filter(x => Date.parse(x.expiresAt) > now);
  const sess = s.sessions.find(x => x.tokenHash === th);
  if (!sess) return null;
  return s.members.find(m => m.id === sess.memberId) || null;
}
// No device lock (sir, 2026-12-30): a member can login from any phone with
// mobile number + PIN. Any old deviceHash left in stored data is ignored.
function authSession(s, token) {
  if (!token) return null;
  const th = crypto.createHash('sha256').update(String(token)).digest('hex');
  const now = Date.now();
  s.sessions = (s.sessions || []).filter(x => Date.parse(x.expiresAt) > now);
  const sess = s.sessions.find(x => x.tokenHash === th);
  if (!sess) return null;
  const member = s.members.find(m => m.id === sess.memberId) || null;
  if (!member) return null;
  return { sess, member };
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
const ABUSIVE = ['fuck','fucking','fucker','motherfucker','bitch','bastard','asshole','dickhead','pussy','cunt','whore','slut',
  'madarchod','behenchod','bhenchod','bhosdike','bhosdi','chutiya','chutiye','gaandu','gandu','randi','harami','chodu','laude','lawde','gaand'];
const squeeze = w => w.replace(/(.)\1+/g, '$1');
function abusiveHit(text) {
  const norm = String(text || '').toLowerCase()
    .replace(/[@4]/g, 'a').replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e')
    .replace(/5/g, 's').replace(/7/g, 't').replace(/\$/g, 's').replace(/\*/g, '');
  const tokens = norm.split(/[^a-z]+/).filter(Boolean);
  const forms = new Set();
  for (const t of tokens) { forms.add(t); forms.add(squeeze(t)); }
  // Join runs of short tokens: "f u c k", "m a d a r c h o d", "fu ck"
  let run = '';
  for (const t of tokens) {
    if (t.length <= 2) { run += t; forms.add(run); forms.add(squeeze(run)); }
    else run = '';
  }
  // Distinctive long words also inside a joined string ("madarchodhai")
  const collapsed = tokens.join('');
  for (const w of ABUSIVE) {
    if (forms.has(w) || forms.has(squeeze(w))) return true;
    if (w.length >= 7 && collapsed.includes(w)) return true;
  }
  return false;
}
// --- WebAuthn (admin fingerprint / Face ID) ---
// Only the credential public key is stored. Challenges are single-use and
// expire in 5 minutes; origin, RP id hash, user-presence flag and the
// signature are all verified server-side before the panel opens.
const b64url = buf => Buffer.from(buf).toString('base64url');
const fromB64url = v => Buffer.from(String(v || ''), 'base64url');
function cborDecode(buf, off = 0) {
  const first = buf[off]; const major = first >> 5; let ai = first & 31; off++;
  let len;
  if (ai < 24) len = ai;
  else if (ai === 24) { len = buf[off]; off += 1; }
  else if (ai === 25) { len = buf.readUInt16BE(off); off += 2; }
  else if (ai === 26) { len = buf.readUInt32BE(off); off += 4; }
  else if (ai === 27) { len = Number(buf.readBigUInt64BE(off)); off += 8; }
  else throw new Error('bad cbor');
  if (major === 0) return [len, off];
  if (major === 1) return [-1 - len, off];
  if (major === 2) return [buf.subarray(off, off + len), off + len];
  if (major === 3) return [buf.toString('utf8', off, off + len), off + len];
  if (major === 4) { const a = []; for (let i = 0; i < len; i++) { const [v, o] = cborDecode(buf, off); a.push(v); off = o; } return [a, off]; }
  if (major === 5) { const m = new Map(); for (let i = 0; i < len; i++) { const [k, o1] = cborDecode(buf, off); const [v, o2] = cborDecode(buf, o1); m.set(k, v); off = o2; } return [m, off]; }
  if (major === 7) return [ai === 20 ? false : ai === 21 ? true : ai === 22 ? null : len, off];
  throw new Error('bad cbor');
}
function coseToJwk(cose) {
  const kty = cose.get(1), alg = cose.get(3);
  if (kty === 2) { // EC2
    const crv = cose.get(-1), x = cose.get(-2), y = cose.get(-3);
    if (crv !== 1 || !x || !y) throw new Error('unsupported key');
    return { alg: alg || -7, jwk: { kty: 'EC', crv: 'P-256', x: b64url(x), y: b64url(y) } };
  }
  if (kty === 3) { // RSA
    const n = cose.get(-1), e = cose.get(-2);
    if (!n || !e) throw new Error('unsupported key');
    return { alg: alg || -257, jwk: { kty: 'RSA', n: b64url(n), e: b64url(e) } };
  }
  throw new Error('unsupported key');
}
function rpIdOf(req) { return String(req.headers.host || '').split(':')[0].toLowerCase(); }
function checkClientData(cdJson, expectType, challenge, rpId) {
  let cd;
  try { cd = JSON.parse(cdJson.toString('utf8')); } catch { return false; }
  if (cd.type !== expectType) return false;
  if (cd.challenge !== challenge) return false;
  let originHost = '';
  try { originHost = new URL(cd.origin).hostname.toLowerCase(); } catch { return false; }
  return originHost === rpId;
}
function takeChallenge(s, type, challenge) {
  const now = Date.now();
  s.webauthnChallenges = (s.webauthnChallenges || []).filter(c => c.expiresAt > now);
  const i = s.webauthnChallenges.findIndex(c => c.type === type && c.challenge === challenge);
  if (i < 0) return false;
  s.webauthnChallenges.splice(i, 1); // single use
  return true;
}
function newChallenge(s, type) {
  const challenge = b64url(crypto.randomBytes(32));
  if (!Array.isArray(s.webauthnChallenges)) s.webauthnChallenges = [];
  s.webauthnChallenges = s.webauthnChallenges.filter(c => c.expiresAt > Date.now()).slice(-20);
  s.webauthnChallenges.push({ type, challenge, expiresAt: Date.now() + 5 * 60 * 1000 });
  return challenge;
}
function adminTokenOk(s, token) {
  if (!token) return false;
  const th = crypto.createHash('sha256').update(String(token)).digest('hex');
  const now = Date.now();
  s.adminSessions = (s.adminSessions || []).filter(x => Date.parse(x.expiresAt) > now);
  return s.adminSessions.some(x => x.tokenHash === th);
}

// --- Admin notifications + Web Push alerts ---
// Every important update (join request, complaint, gallery photo, chat
// block) is stored as a notification (last 50) for the Admin Panel list
// and pushed to the admin phones that enabled alerts. Push payloads carry
// no private detail (no mobile numbers) — just a short English line.
function addNotification(s, type, title, body) {
  if (!Array.isArray(s.notifications)) s.notifications = [];
  const n = { id: uid(), type, title, body, createdAt: new Date().toISOString(), read: false };
  s.notifications.unshift(n);
  s.notifications = s.notifications.slice(0, 50);
  return n;
}
const unreadCount = s => (s.notifications || []).filter(n => !n.read).length;
// Feedback badge (Dilip, 2026-12-30): badge sirf naye (na dekhe hue)
// feedback ki ginti hai. Admin Feedback section khol kar dekh le to
// seen server par save ho jata hai aur badge hat jata hai, taaki naya
// feedback aane par badge saaf dikhe. Purane feedback (seen field nahi
// hai) na dekhe hue mane jate hain, pehli baar dekhne par badge hatega.
const feedbackUnreadCount = s => (s.feedbacks || []).filter(f => !f.seen).length;
function hkdfExpand(prk, info, len) {
  const out = []; let t = Buffer.alloc(0), counter = 1;
  while (Buffer.concat(out).length < len) {
    t = crypto.createHmac('sha256', prk).update(Buffer.concat([t, info, Buffer.from([counter++])])).digest();
    out.push(t);
  }
  return Buffer.concat(out).subarray(0, len);
}
const hkdfExtract = (salt, ikm) => crypto.createHmac('sha256', salt).update(ikm).digest();
function vapidJwt(aud) {
  const pub = Buffer.from(process.env.VAPID_PUBLIC_KEY, 'base64url');
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)), d: process.env.VAPID_PRIVATE_KEY };
  const head = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64url(Buffer.from(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.VAPID_SUBJECT || 'mailto:admin@example.com' })));
  const signer = crypto.createSign('SHA256');
  signer.update(head + '.' + body); signer.end();
  const sig = signer.sign({ key: crypto.createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return head + '.' + body + '.' + b64url(sig);
}
function encryptPush(sub, payload) {
  // RFC 8291 aes128gcm content encoding.
  const uaPublic = fromB64url(sub.keys.p256dh);
  const authSecret = fromB64url(sub.keys.auth);
  const ecdh = crypto.createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const ecdhSecret = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hkdfExpand(hkdfExtract(authSecret, ecdhSecret), keyInfo, 32);
  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, ct]);
}
async function sendPushes(s, notifs) {
  // Best-effort: a failed push never fails the member's action.
  if (!notifs.length || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return false;
  if (!Array.isArray(s.pushSubs) || !s.pushSubs.length) return false;
  let changed = false;
  for (const n of notifs) {
    const payload = JSON.stringify({ title: 'GYM CELL — ' + n.title, body: n.body, url: '/#admin', tag: 'gymcell-' + n.type });
    for (const sub of [...s.pushSubs]) {
      try {
        const aud = new URL(sub.endpoint).origin;
        const res = await fetch(sub.endpoint, { method: 'POST', headers: {
          Authorization: 'vapid t=' + vapidJwt(aud) + ', k=' + process.env.VAPID_PUBLIC_KEY,
          TTL: '86400', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream'
        }, body: encryptPush(sub, payload) });
        if (res.status === 404 || res.status === 410) { // subscription gone
          s.pushSubs = s.pushSubs.filter(x => x.endpoint !== sub.endpoint); changed = true;
        }
      } catch { /* offline push service — notification list still has it */ }
    }
  }
  return changed;
}
// Member chat push (Dilip, 2026-12-30): chat message par member ke
// phone par notification, app band ho tab bhi. Message end-to-end
// encrypted hai, isliye notification mein message ka text nahi ja
// sakta — sirf bhejne wale ka naam aur "New message / Photo".
// Push service ne accept kar liya to delivered mana jata hai.
async function sendMemberChatPush(s, memberId, senderName, kind, msg, isRequest) {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return 0;
  const subs = (s.memberPushSubs || []).filter(x => x.memberId === memberId);
  if (!subs.length) return 0;
  const payload = JSON.stringify({ title: senderName,
    body: isRequest ? 'Message request bheji hai — Accept ya Block karo' : (kind === 'photo' ? 'Photo bheji hai — GYM CELL chat kholo' : 'New encrypted message — GYM CELL chat kholo'),
    url: '/#chat-' + msg.from, tag: 'gymcell-chat-' + msg.from });
  let sent = 0, changed = false;
  for (const sub of subs) {
    try {
      const aud = new URL(sub.endpoint).origin;
      const res = await fetch(sub.endpoint, { method: 'POST', headers: {
        Authorization: 'vapid t=' + vapidJwt(aud) + ', k=' + process.env.VAPID_PUBLIC_KEY,
        TTL: '86400', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream'
      }, body: encryptPush(sub, payload) });
      if (res.status === 404 || res.status === 410) {
        s.memberPushSubs = s.memberPushSubs.filter(x => x.endpoint !== sub.endpoint); changed = true;
      } else if (res.status >= 200 && res.status < 300) sent++;
    } catch { /* push service offline — delivered app khulne par lagega */ }
  }
  if (sent && !msg.deliveredAt) { msg.deliveredAt = new Date().toISOString(); changed = true; }
  if (changed) await save(s);
  return sent;
}
// Feedback reply push (Dilip, 2026-12-30): Admin reply kare to jis
// member ne feedback diya uske phone par notification, app band ho
// tab bhi (permission ho to). Tap par Feedback tab khulta hai.
async function sendMemberFeedbackPush(s, memberId, replyBy) {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return 0;
  const subs = (s.memberPushSubs || []).filter(x => x.memberId === memberId);
  if (!subs.length) return 0;
  const payload = JSON.stringify({ title: 'GYM CELL — Feedback reply',
    body: (replyBy || 'IC Gym Cell') + ' replied to your feedback. Tap to read it.',
    url: '/#more', tag: 'gymcell-feedback-reply' });
  let sent = 0, changed = false;
  for (const sub of subs) {
    try {
      const aud = new URL(sub.endpoint).origin;
      const res = await fetch(sub.endpoint, { method: 'POST', headers: {
        Authorization: 'vapid t=' + vapidJwt(aud) + ', k=' + process.env.VAPID_PUBLIC_KEY, TTL: '86400', Urgency: 'high',
        'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream'
      }, body: encryptPush(sub, payload) });
      if (res.status === 404 || res.status === 410) {
        s.memberPushSubs = s.memberPushSubs.filter(x => x.endpoint !== sub.endpoint); changed = true;
      } else if (res.status >= 200 && res.status < 300) sent++;
    } catch { /* push offline — reply app mein dikhega */ }
  }
  if (changed) await save(s);
  return sent;
}
// Join Window (Dilip, 2026-12-30): Admin Panel se ON/OFF. ON ho tab
// hi naye member join request bhej sakte hain; OFF ho to form ki jagah
// "Join window is closed" dikhta hai aur server bhi request rokta hai.
// Login wale member par koi asar nahi.
const joinWindowOpen = s => !!(s.settings && s.settings.joinOpen === true);
const publicSettings = s => ({ whatsappLink: (s.settings && s.settings.whatsappLink) || '',
  joinOpen: joinWindowOpen(s),
  joinChangedBy: (s.settings && s.settings.joinChangedBy) || '',
  joinChangedAt: (s.settings && s.settings.joinChangedAt) || '' });
function adminStatePayload(s) {
  return {
    ok: true,
    joinRequests: s.joinRequests.filter(r => r.status === 'pending').map(({ pinHash, pinSalt, email, ...r }) => r),
    complaints: [...(s.complaints || [])].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100)
      .map(({ image, ...c }) => ({ ...c, hasImage: !!image })),
    profileRequests: (s.profileRequests || []).filter(r => r.status === 'pending'),
    feedbacks: [...(s.feedbacks || [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100),
    members: s.members.map(({ pinHash, pinSalt, deviceHash, profilePic, email, chatPrePrivWrapped, chatPrePub, ...m }) => ({ ...m, hasPin: !!pinHash, hasPic: !!profilePic,
      chatWarnings: m.chatWarnings || 0, chatBlocked: !!m.chatBlocked })),
    adminCreds: (s.adminCreds || []).map(c => ({ id: c.id, label: c.label, createdAt: c.createdAt })),
    maintenance: (s.maintenance || []).map(({ image, ...m }) => ({ ...m, hasImage: !!image })),
    equipment: s.equipment || [],
    visits: s.visits,
    workout: workoutPlan(s),
    photos: (s.photos || []).map(({ image, likedBy, ...ph }) => ({ ...ph, likes: (likedBy || []).length || ph.likes || 0 })),
    notifications: (s.notifications || []).slice(0, 50),
    adminLog: (s.adminLog || []).slice(0, 50),
    notifUnread: unreadCount(s),
    feedbackUnread: feedbackUnreadCount(s),
    push: { vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '', devices: (s.pushSubs || []).length },
    memberStats: memberStats(s),
    dangerCounts: { attendance: (s.visits||[]).length, members: (s.members||[]).length,
      joinRequests: (s.joinRequests||[]).length, notices: (s.notices||[]).length,
      gallery: (s.photos||[]).length, chat: (s.chats||[]).length,
      complaints: (s.complaints||[]).length, feedback: (s.feedbacks||[]).length,
      maintenance: (s.maintenance||[]).length, equipment: (s.equipment||[]).length,
      notifications: (s.notifications||[]).length },
    settings: publicSettings(s),
    emailSetup: { configured: !!emailProvider(), provider: emailProvider(), to: PIN_CODE_TO }
  };
}
function counts(s) {
  const today = dayIST(new Date().toISOString());
  const tv = s.visits.filter(v => dayIST(v.inAt) === today);
  return { totalMembers: s.members.length,
    inside: s.visits.filter(v => !v.outAt && dayIST(v.inAt) === today).length,
    entriesToday: tv.length,
    exitsToday: s.visits.filter(v => v.outAt && dayIST(v.outAt) === today).length };
}

// --- 1-to-1 chat (live, Dilip 2026-12-30) ---
// Private between two members: admin never sees messages (only the
// blocked/warned list). Each pair keeps its last 200 messages.
const chatPair = (a, b) => [a, b].sort().join('|');
// Sealed pre-key (Dilip, 2026-12-30: "Jo kabhi chat me gya hi nhi to
// ise kese msg kr skte hai?") — jis member ki chat key abhi bani hi
// nahi, uske liye server ek pre-key banata hai. Message usi public
// key se band hokar server par rehta hai; private key server par
// env secret se band (wrapped) rehti hai, Admin Panel mein kabhi
// nahi dikhti. Member app kholte hi private key uske phone ko mil
// jati hai aur server se delete ho jati hai — uske baad pure E2E.
function chatWrapKey() {
  const secret = process.env.VAPID_PRIVATE_KEY || process.env.ADMIN_PIN || '';
  if (!secret) return null;
  return crypto.createHash('sha256').update('gymcell-chat-prekey:' + secret).digest();
}
function wrapChatPriv(privJwk) {
  const key = chatWrapKey(); if (!key) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(privJwk), 'utf8'), c.final()]);
  return { iv: iv.toString('base64url'), tag: c.getAuthTag().toString('base64url'), data: data.toString('base64url') };
}
function unwrapChatPriv(w) {
  const key = chatWrapKey(); if (!key || !w) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(w.iv, 'base64url'));
    d.setAuthTag(Buffer.from(w.tag, 'base64url'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(w.data, 'base64url')), d.final()]).toString('utf8'));
  } catch { return null; }
}
const validPubJwk = k => k && k.kty === 'EC' && k.crv === 'P-256' &&
  /^[A-Za-z0-9_-]{20,80}$/.test(String(k.x || '')) && /^[A-Za-z0-9_-]{20,80}$/.test(String(k.y || ''));

function chatSummary(s, me) {
  const peers = {}; let unread = 0;
  const reqs = s.chatRequests || [];
  const pendingIn = new Set(reqs.filter(r => r.to === me.id && r.status === 'pending').map(r => r.from));
  const requests = reqs.filter(r => r.to === me.id && r.status === 'pending')
    .map(r => ({ from: r.from, at: r.at }));
  const sentRequests = reqs.filter(r => r.from === me.id && r.status === 'pending').map(r => r.to);
  const accepted = (s.chatAccepted || []).filter(k => k.split('|').includes(me.id))
    .map(k => k.split('|').find(x => x !== me.id));
  for (const m of (s.chats || [])) {
    if (m.from !== me.id && m.to !== me.id) continue;
    const peer = m.from === me.id ? m.to : m.from;
    const e = peers[peer] || (peers[peer] = { unread: 0, lastText: '', lastAt: '', lastFrom: '', lastDeliveredAt: null, lastReadAt: null, lastKind: '', lastEnc: '', lastIv: '' });
    if (!e.lastAt || m.at > e.lastAt) { e.lastText = m.text || ''; e.lastAt = m.at; e.lastFrom = m.from; e.lastDeliveredAt = m.deliveredAt || null; e.lastReadAt = m.readAt || null; e.lastKind = m.kind || 'text'; e.lastEnc = m.kind === 'photo' ? '' : (m.enc || ''); e.lastIv = m.kind === 'photo' ? '' : (m.iv || ''); e.lastEph = m.eph || null; e.lastWk = m.wk || ''; e.lastWkIv = m.wkIv || ''; e.lastWkSelf = m.wkSelf || ''; e.lastWkSelfIv = m.wkSelfIv || ''; }
    if (m.to === me.id && !m.readAt && !pendingIn.has(m.from)) { e.unread++; unread++; }
  }
  return { unread, peers, requests, sentRequests, accepted };
}
function chatThreadMsgs(s, meId, peerId) {
  return (s.chats || []).filter(m => chatPair(m.from, m.to) === chatPair(meId, peerId))
    .sort((a, b) => a.at < b.at ? -1 : 1).slice(-200)
    .map(m => ({ id: m.id, from: m.from, to: m.to, kind: m.kind || 'text', text: m.text || '', enc: m.enc || '', iv: m.iv || '', eph: m.eph || null, wk: m.wk || '', wkIv: m.wkIv || '', wkSelf: m.wkSelf || '', wkSelfIv: m.wkSelfIv || '', at: m.at, deliveredAt: m.deliveredAt || m.readAt || null, readAt: m.readAt || null }));
}
// Delivered (Dilip, 2026-12-30: single tick Sent, double tick
// Delivered, green double tick Seen): a message counts as delivered
// when the receiver's app next reaches the server (app open / 25s
// auto-refresh), and seen when they open that chat (readAt).
function markChatDelivered(s, member) {
  if (!member) return false;
  let changed = false;
  const nowIso = new Date().toISOString();
  for (const m of (s.chats || []))
    if (m.to === member.id && !m.deliveredAt) { m.deliveredAt = m.readAt || nowIso; changed = true; }
  return changed;
}
function pruneChats(s) {
  // Keep last 200 per pair, and a hard overall cap so state stays light.
  if (!Array.isArray(s.chats)) { s.chats = []; return; }
  const byPair = {};
  for (const m of s.chats) (byPair[chatPair(m.from, m.to)] ||= []).push(m);
  let kept = [];
  for (const k of Object.keys(byPair)) kept = kept.concat(byPair[k].sort((a, b) => a.at < b.at ? -1 : 1).slice(-200));
  s.chats = kept.sort((a, b) => a.at < b.at ? -1 : 1).slice(-5000);
}
// Notices: pinned first (newest pinned on top), then the rest by date.
function sortedNotices(s) {
  return [...(s.notices || [])].sort((a, b) =>
    (!!b.pinned - !!a.pinned) ||
    String(b.pinnedAt || b.createdAt || '').localeCompare(String(a.pinnedAt || a.createdAt || '')) ||
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .map(n => { const { image, pdf, ...rest } = n;
      return { ...rest, by: n.by === 'NOIC Gym Cell' ? 'IC Gym Cell' : n.by, pinned: !!n.pinned,
        hasImage: !!image, pdf: pdf ? { name: pdf.name, size: pdf.size } : null }; });
}
const escHtml = v => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// MY TRAINER (Dilip, 2026-12-30): member ka apna training record —
// sets, BMI height/weight, paani. Sirf usi member ko jata hai, Admin
// state mein kabhi nahi. Alag option hai, undo par ye hissa hat jayega.
function trainerOf(s, memberId) {
  if (!s.trainer || typeof s.trainer !== 'object') s.trainer = {};
  const t = s.trainer[memberId] || (s.trainer[memberId] = { sets: [], body: null, water: { date: '', glasses: 0 } });
  if (!Array.isArray(t.sets)) t.sets = [];
  if (!['beginner', 'intermediate', 'expert'].includes(t.level)) t.level = 'beginner';
  if (!Array.isArray(t.taskDays)) t.taskDays = [];
  if (!t.water || typeof t.water !== 'object') t.water = { date: '', glasses: 0 };
  return t;
}
function trainerPayload(s, me) {
  if (!me) return null;
  const t = (s.trainer || {})[me.id] || { sets: [], body: null, water: { date: '', glasses: 0 } };
  const today = dayIST(new Date().toISOString());
  return { sets: (t.sets || []).slice(-300), body: t.body || null,
    level: ['beginner', 'intermediate', 'expert'].includes(t.level) ? t.level : 'beginner',
    taskDay: (t.taskDays || []).find(d => d.date === today && d.level === (['beginner','intermediate','expert'].includes(t.level) ? t.level : 'beginner')) || null,
    water: t.water && t.water.date === dayIST(new Date().toISOString()) ? t.water : { date: dayIST(new Date().toISOString()), glasses: 0 } };
}
function publicState(s, me = null) {
  const stats = memberStats(s);
  if (!me) {
    // Privacy: without a member login NO member data leaves the server —
    // no names, visits, streaks, gallery pics or chat list. Only public
    // sections and plain header counts.
    return {
      me: null, counts: counts(s),
      members: [], visits: [],
      notices: sortedNotices(s), chat: { unread: 0, peers: {}, requests: [], sentRequests: [], accepted: [] },
      maintenance: (s.maintenance || []).map(({ cost, phone, reportedBy, image, ...m }) => ({ ...m, hasImage: false })),
      equipment: s.equipment || [],
      memberStats: {}, leaderboard: [], competition: null, streakChampions: [],
      workout: workoutPlan(s), photos: [], trainer: null,
      settings: publicSettings(s), gym: GYM, pendingCount: 0, notifUnread: unreadCount(s), myFeedbacks: []
    };
  }
  const competition = currentCompetition(s);
  return {
    me: { id: me.id, name: me.name, batch: me.batch || '', shift: me.shift, designation: me.designation || '',
      phone: me.phone || '', createdAt: me.createdAt || null, approvedBy: me.approvedBy || me.addedBy || '',
      chatBlocked: !!me.chatBlocked, chatWarnings: me.chatWarnings || 0, chatPubKey: me.chatPubKey || null,
      pushKey: process.env.VAPID_PUBLIC_KEY || '', blockedIds: me.blockedIds || [], hasPic: !!me.profilePic, picUpdatedAt: me.profilePic ? me.profilePic.updatedAt : null,
      profileRequest: (() => { const mine = (s.profileRequests || []).filter(r => r.memberId === me.id);
        return mine.length ? mine[mine.length - 1] : null; })() },
    counts: counts(s),
    members: s.members.map(m => ({ id: m.id, name: m.name, batch: m.batch || '', shift: m.shift,
      designation: m.designation || '', createdAt: m.createdAt || null, chatPubKey: m.chatPubKey || null,
      hasPic: !!m.profilePic, picUpdatedAt: m.profilePic ? m.profilePic.updatedAt : null })),
    // Always include still-open visits, even if older than the last 500,
    // so an IN member always sees their EXIT button.
    visits: (() => { const recent = s.visits.slice(-500); const ids = new Set(recent.map(v => v.id));
      return [...s.visits.filter(v => !v.outAt && !ids.has(v.id)), ...recent]; })(),
    notices: sortedNotices(s), chat: chatSummary(s, me),
    maintenance: (s.maintenance || []).map(({ cost, phone, image, ...m }) => ({ ...m, hasImage: !!image })),
    equipment: s.equipment || [],
    memberStats: stats,
    leaderboard: leaderboard(s, stats, competition),
    competition: myCompetition(s, me, competition),
    streakChampions: streakChampions(s, stats),
    workout: workoutPlan(s),
    photos: (s.photos || []).map(({ image, likedBy, ...ph }) => ({ ...ph,
      likes: (likedBy || []).length || ph.likes || 0, likedByMe: (likedBy || []).includes(me.id) })),
    settings: publicSettings(s),
    gym: GYM, trainer: trainerPayload(s, me),
    pendingCount: s.joinRequests.filter(r => r.status === 'pending').length,
    notifUnread: unreadCount(s),
    myFeedbacks: (s.feedbacks || []).filter(f => f.memberId === me.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20)
      .map(f => ({ id: f.id, rating: f.rating, message: f.message, createdAt: f.createdAt,
        reply: f.reply || '', replyBy: f.replyBy || '', replyAt: f.replyAt || '', replySeen: !!f.replySeen }))
  };
}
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
  return { image: v };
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
      const picId = req.query && req.query.pic;
      if (picId) {
        const tok2 = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        if (!authSession(s0, tok2)) return res.status(403).json({ error: 'Members only.' });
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
        const tokM = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        if (!authSession(s0, tokM)) return res.status(403).json({ error: 'Members only.' });
        const entry = (s0.maintenance || []).find(m => m.id === String(maintImgId));
        if (!entry || !entry.image) return res.status(404).json({ error: 'Photo not found.' });
        return sendDataImage(entry.image);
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
      const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const sess0 = authSession(s0, tok);
      if (sess0 && markChatDelivered(s0, sess0.member)) await save(s0);
      return res.status(200).json(publicState(s0, sess0 ? sess0.member : null));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const s = await load();
    const admin = () => adminPinOk(s, b.pin) || adminTokenOk(s, b.adminToken);
    // Admin PIN rate limit on the server (review fix): the PIN pad lock
    // is only on the phone, direct API guesses must also stop.
    const clientIp = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim().slice(0, 60);
    if (!s.adminFails || typeof s.adminFails !== 'object') s.adminFails = {};
    const adminLockLeft = () => { const f = s.adminFails[clientIp];
      return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0; };
    const token = b.token || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const authSess = authSession(s, token);
    const me = authSess ? authSess.member : null;
    const needMember = () => { if (!me) { res.status(403).json({ error: 'Members only. Please join and login first.' }); return true; } return false; };
    const needAdmin = () => { if (!admin()) { res.status(403).json({ error: 'Wrong admin PIN.' }); return true; } return false; };
    let stripEchoImageId = '';
    const pendingPush = [];
    const notify = (type, title, body) => pendingPush.push(addNotification(s, type, title, body));
    // Who is in the Admin Panel (asked at every admin login, Dilip
    // 2026-12-30): every approve/reject/action is stamped with that
    // name + time on the item itself, in Recent admin actions, and in
    // Notifications (no push for your own action).
    const ADMIN_NAMES = ['Dilip Hengre', 'Dr. Anoop Singh Gurjar', 'Dr. Yog Prakash Bairwa'];
    const adminName = () => ADMIN_NAMES.includes(clean(b.adminName, 60)) ? clean(b.adminName, 60) : 'Admin';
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
      'adminRegOptions','adminRegVerify','adminCredDelete','profileUpdateDecide','chatUnblock',
      'editMemberPhone','approve','reject','addMember','deleteMember','memberPinReset','noticeAdd',
      'noticeEdit','noticePin','noticeDelete','maintenanceAdd','maintenanceEdit','maintenanceDelete',
      'equipmentAdd','equipmentEdit','equipmentDelete','workoutSave','workoutReset','photoDelete',
      'setWhatsapp','setJoinWindow','notifMarkRead','pushSubscribe','pushUnsubscribe','pushTest','adminEmailTest',
      'adminPinChangeRequest','adminPinChangeConfirm','dangerDelete','dangerView','photoGet','complaintDelete','feedbackDelete','feedbackMarkSeen','feedbackReply']);
    if (ADMIN_ACTIONS.has(b.action) && b.pin && !adminTokenOk(s, b.adminToken)) {
      const left = adminLockLeft();
      if (left) return res.status(429).json({ error: 'Too many wrong PIN tries. Please wait ' + left + ' seconds and try again.' });
      if (!adminPinOk(s, b.pin)) {
        const f = s.adminFails[clientIp] || { n: 0, until: 0, level: 0 };
        f.n = (f.n || 0) + 1;
        if (f.n >= 5) { f.level = (f.level || 0) + 1; f.n = 0;
          f.until = Date.now() + Math.min(30, 5 * f.level) * 60 * 1000; }
        f.at = Date.now(); s.adminFails[clientIp] = f;
        const keys = Object.keys(s.adminFails);
        if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete s.adminFails[k];
        await save(s);
        return res.status(403).json({ error: 'Wrong admin PIN.' });
      }
      if (s.adminFails[clientIp]) delete s.adminFails[clientIp];
    }
    switch (b.action) {
      case 'join': {
        if (!joinWindowOpen(s))
          return res.status(403).json({ error: 'Join window is closed. New join requests are not being accepted right now.' });
        if (s.joinRequests.filter(r => r.status === 'pending').length >= 100)
          return res.status(400).json({ error: 'Too many join requests are already pending. Please tell the IC Gym Cell directly.' });
        const { p, error } = validPerson(b);
        if (error) return res.status(400).json({ error });
        if (phoneTaken(s, p.phone))
          return res.status(400).json({ error: 'This mobile number is already registered.' });
        if (!validPin(b.memberPin)) return res.status(400).json({ error: 'Create a 4-digit PIN (numbers only). You will use it with your mobile number to login.' });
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
        const fail = s.loginFails[ph];
        if (fail && fail.until > Date.now())
          return res.status(429).json({ error: 'Too many wrong tries. Please wait ' + Math.ceil((fail.until - Date.now()) / 1000) + ' seconds and try again.' });
        const member = s.members.find(m => phone10(m.phone) === ph);
        if (!member) return res.status(403).json({ error: 'This mobile number is not an approved member yet. Please send a Join request first.' });
        if (!member.pinHash) return res.status(403).json({ error: 'Your PIN is not set yet. Please contact IC Gym Cell to set your PIN.' });
        if (!pinOk(member, String(b.memberPin))) {
          const f = s.loginFails[ph] || { n: 0, until: 0, level: 0 };
          f.n = (f.n || 0) + 1;
          if (f.n >= 5) { f.level = (f.level || 0) + 1; f.n = 0;
            f.until = Date.now() + Math.min(30, 5 * f.level) * 60 * 1000; }
          s.loginFails[ph] = f;
          await save(s);
          return res.status(403).json({ error: 'Incorrect PIN. Please try again.' });
        }
        delete member.deviceHash; // clear any old device binding
        delete s.loginFails[ph];
        const raw = crypto.randomBytes(32).toString('hex');
        if (!Array.isArray(s.sessions)) s.sessions = [];
        s.sessions = s.sessions.filter(x => Date.parse(x.expiresAt) > Date.now());
        s.sessions.push({ tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
          memberId: member.id, expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString() });
        const mineSess = s.sessions.filter(x => x.memberId === member.id);
        if (mineSess.length > 10) { const drop = new Set(mineSess.slice(0, mineSess.length - 10));
          s.sessions = s.sessions.filter(x => !drop.has(x)); }
        await save(s);
        return res.status(200).json({ ok: true, token: raw, state: publicState(s, member) });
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
        const hasLoc = isFinite(lat) && isFinite(lng);
        const d = hasLoc ? Math.round(distM(lat, lng, GYM.lat, GYM.lng)) : null;
        if (open) {
          // EXIT: no location condition at all (Dilip, 2026-12-30) — a
          // member who has left can always mark out, from anywhere.
          // b.auto marks the app's automatic exit on leaving the area.
          open.outAt = now;
          if (d !== null) open.outDistance = d;
          if (b.auto) open.autoOut = true;
          await save(s);
          return res.status(200).json({ ok: true, type: b.auto ? 'auto-out' : 'out', member: member.name, distance: d, state: publicState(s, me) });
        }
        // IN: only in the member's own shift window (IST), checked here
        // on the server. EXIT above is never blocked by shift timing.
        const shiftStatus = attendanceShiftStatus(member.shift, new Date(now));
        if (!shiftStatus.allowed) return res.status(400).json({ error: shiftStatus.message });
        // IN: only within the gym radius, checked here on the server.
        if (!hasLoc) return res.status(400).json({ error: 'Location is required to mark IN. Please allow location and try again.' });
        if (d > GYM.radius) return res.status(400).json({ error: `You are ${d} m from the gym. IN can be marked only within ${GYM.radius} m of the gym location.` });
        s.visits.push({ id: uid(), memberId: member.id, inAt: now, outAt: null, inDistance: d });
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
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() });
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
        if (!/^https:\/\//.test(endpoint) || !p256dh || !auth)
          return res.status(400).json({ error: 'Notifications could not be turned on on this phone.' });
        if (!Array.isArray(s.memberPushSubs)) s.memberPushSubs = [];
        s.memberPushSubs = s.memberPushSubs.filter(x => x.endpoint !== endpoint);
        s.memberPushSubs.push({ memberId: me.id, endpoint, keys: { p256dh, auth }, createdAt: new Date().toISOString() });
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
      case 'chatUnblock': {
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
        s.members = s.members.filter(m => m.id !== b.id);
        if (goneMember) logAdmin('Member removed: ' + goneMember.name);
        s.profileRequests = (s.profileRequests || []).filter(r => r.memberId !== b.id);
        s.sessions = (s.sessions || []).filter(x => x.memberId !== b.id);
        s.chats = (s.chats || []).filter(m => m.from !== b.id && m.to !== b.id);
        s.visits = (s.visits || []).filter(v => v.memberId !== b.id);
        s.photos = (s.photos || []).filter(ph => ph.memberId !== b.id);
        if (s.trainer) delete s.trainer[b.id];
        if (goneMember && goneMember.profilePic && goneMember.profilePic.path)
          { try { await del(goneMember.profilePic.path); } catch {} }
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
        s.photos.unshift({ id: uid(), memberId: member.id, name, caption, image, likes: 0,
          createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + PHOTO_TTL_MS).toISOString() });
        notify('photo', 'New gallery photo', name + ' posted a photo in the Gallery.');
        break;
      }
      case 'photoDelete': {
        if (needAdmin()) return;
        const gonePhoto = (s.photos || []).find(x => x.id === b.id);
        s.photos = (s.photos || []).filter(x => x.id !== b.id);
        s.pendingPhotos = (s.pendingPhotos || []).filter(x => x.id !== b.id);
        if (gonePhoto) logAdmin('Gallery photo removed: ' + gonePhoto.name);
        break;
      }
      case 'photoGet': {
        if (!me && !admin()) return res.status(403).json({ error: 'Members only. Please join and login first.' });
        const ph = (s.photos || []).find(x => x.id === b.id);
        if (!ph) return res.status(404).json({ error: 'Photo not found.' });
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
        let okSub = false;
        try { okSub = new URL(endpoint).protocol === 'https:' && fromB64url(p256dh).length === 65 && fromB64url(auth).length >= 16; } catch { okSub = false; }
        if (!okSub) return res.status(400).json({ error: 'Notifications could not be enabled on this device. Please try again.' });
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
        const salt = crypto.randomBytes(12).toString('hex');
        s.pinChange = { codeHash: hashPin(code, salt), salt, expiresAt: nowMs + 10 * 60 * 1000,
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
        const salt = crypto.randomBytes(12).toString('hex');
        const mailRes = await sendPinForgotEmail(code);
        if (!mailRes || !mailRes.ok) {
          s.pinForgot = { ...prev, lastSentAt: nowMs };
          await save(s);
          return res.status(502).json({ error: 'The code email could not be sent. Please check the email service setup and try again. Your PIN has not changed.' });
        }
        s.pinForgot = { codeHash: hashPin(code, salt), salt, expiresAt: nowMs + 10 * 60 * 1000,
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
        const cat = String(b.category || '');
        let label = '';
        if (cat === 'attendance') { s.visits = []; label = 'Attendance records deleted'; }
        else if (cat === 'members') {
          for (const m of (s.members || []))
            if (m.profilePic && m.profilePic.path) { try { await del(m.profilePic.path); } catch {} }
          s.members = []; s.sessions = []; s.profileRequests = [];
          label = 'All members deleted';
        }
        else if (cat === 'joinRequests') { s.joinRequests = []; label = 'Join requests deleted'; }
        else if (cat === 'notices') {
          for (const n of (s.notices || [])) await deleteNoticePdf(n);
          s.notices = []; label = 'All notices deleted';
        }
        else if (cat === 'gallery') { s.photos = []; s.pendingPhotos = []; label = 'Gallery photos deleted'; }
        else if (cat === 'chat') { s.chats = []; label = 'Chat messages deleted'; }
        else if (cat === 'complaints') { s.complaints = []; label = 'Complaints & demands deleted'; }
        else if (cat === 'feedback') { s.feedbacks = []; label = 'Feedback deleted'; }
        else if (cat === 'maintenance') { s.maintenance = []; label = 'Maintenance entries deleted'; }
        else if (cat === 'equipment') { s.equipment = []; label = 'Equipment list deleted'; }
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
          t.water.glasses = Math.max(0, Math.min(30, (t.water.glasses || 0) + (Number(b.delta) > 0 ? 1 : -1)));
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
    console.error('GYM CELL server error', e && e.message);
    return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  }
}
