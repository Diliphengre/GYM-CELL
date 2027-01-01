// GYM CELL server helpers — state.js se alag file (2026-12-31) taaki
// dono files deploy upload limit ke andar rahein. Behaviour bilkul
// wahi hai jo pehle state.js ke andar tha; koi logic nahi badla.
import { get, put, list, del } from '@vercel/blob';
import crypto from 'node:crypto';
import { PIN_CODE_TO, emailProvider } from './_email.js';
import { competitionBreakdown, competitionGaps, monthlyCompetition } from './_competition.js';

export function createHelpers({ PATH, GYM, uid, dayIST, prevDay }) {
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
const empty = () => ({ _version: 0, adminPinHash: '', adminPinSalt: '', pinChange: null, pinForgot: null, publicRate: {}, adminFails: {}, members: [], visits: [], joinRequests: [], notices: [], maintenance: [], equipment: [], complaints: [], feedbacks: [], bugReports: [], workout: {}, photos: [], pendingPhotos: [], settings: { whatsappLink: '', joinOpen: false, joinChangedBy: '', joinChangedAt: '' }, sessions: [], loginFails: {}, adminCreds: [], adminSessions: [], webauthnChallenges: [], notifications: [], pushSubs: [], profileRequests: [], adminLog: [], chats: [], memberPushSubs: [], chatRequests: [], chatAccepted: [], trainer: {} });

// --- State load/save with optimistic concurrency (audit fix) ---
// @vercel/blob put() supports ifMatch (ETag conditional write) in the
// 2.x SDK line package.json allows (^2.0.0, no lockfile, so deploys get
// the current 2.x). load() remembers the ETag + a base snapshot; save()
// writes conditionally. On a precondition failure another request saved
// first: instead of clobbering it (the old behaviour) we three-way
// merge base/ours/theirs and retry, so concurrent appends (attendance,
// chat, join, complaints) from two phones both survive. Deletions of
// sessions/admin sessions/members win over a concurrent edit of the
// same record; other delete-vs-edit keeps the edited copy (data first).
// If an old SDK without ETags is ever installed, save() falls back to
// re-reading and comparing before writing (smaller race window, still
// merged, never a blind overwrite when a change is seen).
const cloneJson = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const eqJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const normalizeEtag = v => {
  if (!v) return null;
  let x = String(v).trim();
  if (/^W\//i.test(x)) x = x.slice(2).trim();
  if (x.length >= 2 && x.startsWith('"') && x.endsWith('"')) x = x.slice(1, -1);
  return x || null;
};
function setStateMeta(state, etag, base, exists, baseVersion) {
  const meta = { __etag: normalizeEtag(etag), __base: base, __exists: !!exists,
    __baseVersion: Number(baseVersion ?? (base && typeof base === 'object' ? base._version : 0)) || 0 };
  for (const [k, v] of Object.entries(meta))
    Object.defineProperty(state, k, { value: v, writable: true, configurable: true, enumerable: false });
}
const itemKey = item => {
  if (!item || typeof item !== 'object') return null;
  if (item.id !== undefined) return 'id:' + item.id;
  if (item.tokenHash) return 'tok:' + item.tokenHash;
  if (item.endpoint) return 'ep:' + item.endpoint + '|' + (item.memberId || '');
  if (item.challenge) return 'ch:' + item.challenge;
  if (item.date && item.level) return 'day:' + item.date + '|' + item.level;
  return null;
};
const DELETE_WINS = new Set(['sessions', 'adminSessions', 'webauthnChallenges', 'members']);
function mergeState3(base, ours, theirs, path = '') {
  if (eqJson(ours, base)) return cloneJson(theirs);
  if (eqJson(theirs, base)) return cloneJson(ours);
  if (eqJson(ours, theirs)) return cloneJson(ours);
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  if (plain(ours) && plain(theirs) && (plain(base) || base === undefined)) {
    const out = {};
    const keys = new Set([...Object.keys(base || {}), ...Object.keys(ours), ...Object.keys(theirs)]);
    for (const k of keys) {
      const inB = plain(base) && k in base, inO = k in ours, inT = k in theirs;
      if (inO && inT) out[k] = mergeState3(inB ? base[k] : undefined, ours[k], theirs[k], k);
      else if (inO) { if (!inB || !eqJson(base[k], ours[k])) out[k] = cloneJson(ours[k]); }
      else if (inT) { if (!inB || !eqJson(base[k], theirs[k])) out[k] = cloneJson(theirs[k]); }
    }
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(theirs) && (Array.isArray(base) || base === undefined)) {
    const bArr = Array.isArray(base) ? base : [];
    const allPrim = [...bArr, ...ours, ...theirs].every(x => x === null || typeof x !== 'object');
    if (allPrim) {
      const bSet = new Set(bArr), oSet = new Set(ours), tSet = new Set(theirs);
      return [...new Set([...ours.filter(x => tSet.has(x) || !bSet.has(x)),
        ...theirs.filter(x => !bSet.has(x))])];
    }
    const keyed = arr => arr.every(x => itemKey(x) !== null);
    if (keyed(bArr) && keyed(ours) && keyed(theirs)) {
      const bMap = new Map(bArr.map(x => [itemKey(x), x]));
      const oMap = new Map(ours.map(x => [itemKey(x), x]));
      const tMap = new Map(theirs.map(x => [itemKey(x), x]));
      const kept = new Map();
      for (const k of new Set([...bMap.keys(), ...oMap.keys(), ...tMap.keys()])) {
        const inB = bMap.has(k), inO = oMap.has(k), inT = tMap.has(k);
        if (inO && inT) kept.set(k, mergeState3(inB ? bMap.get(k) : undefined, oMap.get(k), tMap.get(k), path));
        else if (inO) { if (!inB || (!eqJson(bMap.get(k), oMap.get(k)) && !DELETE_WINS.has(path))) kept.set(k, cloneJson(oMap.get(k))); }
        else if (inT) { if (!inB || (!eqJson(bMap.get(k), tMap.get(k)) && !DELETE_WINS.has(path))) kept.set(k, cloneJson(tMap.get(k))); }
      }
      const theirsOrder = theirs.map(itemKey).filter(k => kept.has(k));
      const oursOnly = ours.map(itemKey).filter(k => kept.has(k) && !tMap.has(k));
      // Newest-first lists (notices/notifications) unshift additions;
      // chronological lists (visits/chats) append. Mirror where our
      // additions sat relative to the first pre-existing item.
      const firstBaseIdx = ours.findIndex(x => bMap.has(itemKey(x)));
      const firstAddIdx = ours.findIndex(x => oursOnly.includes(itemKey(x)));
      const order = (oursOnly.length && (firstBaseIdx === -1 || firstAddIdx < firstBaseIdx))
        ? [...oursOnly, ...theirsOrder] : [...theirsOrder, ...oursOnly];
      return order.map(k => kept.get(k));
    }
  }
  return cloneJson(ours); // scalar conflict: the later request wins
}
async function deleteBlobs(paths) {
  const clean = [...new Set((paths || []).filter(x => typeof x === 'string' && x))];
  if (!clean.length) return;
  try { await del(clean); }
  catch { await Promise.allSettled(clean.map(x => del(x))); }
}
// Sanitized daily backup (audit fix): recoverable core only. Gallery /
// profile / complaint / notice / maintenance / bug images, chat
// ciphertext + wrapped keys, session tokens, push endpoints and
// one-time codes never enter a backup. Chat text is end-to-end
// encrypted and intentionally NOT recoverable from backup; gallery
// photos expire in 24 h anyway. PIN hashes (scrypt) stay so a restore
// does not lock every member/admin out.
function sanitizeBackup(state) {
  const s = cloneJson(state) || {};
  s._backup = { sanitized: true, createdAt: new Date().toISOString(),
    excludes: ['gallery/profile/complaint/notice/maintenance/bug images', 'chat ciphertext',
      'session tokens', 'push endpoints', 'one-time email codes'] };
  s.sessions = []; s.adminSessions = []; s.webauthnChallenges = [];
  s.pushSubs = []; s.memberPushSubs = []; s.notifications = [];
  s.pinChange = null; s.pinForgot = null;
  s.loginFails = {}; s.adminFails = {}; s.publicRate = {};
  for (const m of s.members || []) {
    m.hasPic = !!m.profilePic; delete m.profilePic;
    delete m.chatPrePrivWrapped; delete m.chatPrePub; delete m.deviceHash;
  }
  for (const listName of ['photos', 'pendingPhotos'])
    for (const ph of s[listName] || []) { ph.hasImage = !!(ph.image || ph.imagePath); delete ph.image; delete ph.imagePath; }
  s.chats = (s.chats || []).map(m => ({ id: m.id, from: m.from, to: m.to, kind: m.kind || 'text',
    at: m.at, deliveredAt: m.deliveredAt || null, readAt: m.readAt || null }));
  for (const listName of ['complaints', 'maintenance', 'notices'])
    for (const x of s[listName] || []) {
      x.hasImage = !!x.image; delete x.image;
      if (x.pdf) x.pdf = { name: x.pdf.name || '', size: x.pdf.size || 0 };
    }
  for (const r of s.bugReports || []) {
    r.hasScreenshot = !!(r.screenshot && r.screenshot.path);
    delete r.screenshot; delete r.reporterKey; delete r.clientId;
  }
  return s;
}
let lastBackupDay = '';
async function maybeDailyBackup(state) {
  const day = dayIST(new Date().toISOString());
  if (lastBackupDay === day) return;
  try {
    const bk = 'gym-cell/backup-' + day + '.json';
    const existingPage = await list({ prefix: bk, limit: 1 }).catch(() => null);
    const existing = existingPage && (existingPage.blobs || []).some(b => b.pathname === bk);
    if (!existing) {
      await put(bk, JSON.stringify(sanitizeBackup(state)),
        { access: 'private', allowOverwrite: false, contentType: 'application/json', ttlDays: 14 });
      // Retention: delete backups older than 14 days (best-effort).
      // NOTE: backups written before this fix hold full state; they age
      // out under this rule, or can be purged manually in Blob storage.
      const cutoff = Date.now() - 14 * 24 * 3600 * 1000;
      let cursor;
      do {
        const page = await list({ prefix: 'gym-cell/backup-', limit: 1000, cursor });
        const old = (page.blobs || []).filter(b => {
          const m = String(b.pathname).match(/backup-(\d{4}-\d{2}-\d{2})\.json$/);
          const when = m ? Date.parse(m[1] + 'T00:00:00Z') : Date.parse(b.uploadedAt);
          return Number.isFinite(when) && when < cutoff;
        }).map(b => b.pathname);
        if (old.length) await deleteBlobs(old);
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
    }
    lastBackupDay = day;
  } catch { /* backup is best-effort, never block the real save */ }
}
async function loadRaw() {
  // get() returns null only when the state file does not exist yet (first run).
  // Any other failure (auth, network, corrupt JSON) must throw so the caller
  // returns an error instead of saving an empty state over the real data.
  const r = await get(PATH, { access: 'private', useCache: false });
  if (!r) return { state: empty(), etag: null, exists: false };
  if (r.statusCode !== 200) throw new Error('Saved data could not be read. Please try again.');
  const text = await new Response(r.stream).text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Saved data could not be read. Please try again.'); }
  const state = { ...empty(), ...parsed };
  // Join Window (Dilip, 2026-12-30): shuruaat mein OFF — purane data
  // mein joinOpen na ho to band hi rahega, Admin ON kare tab khulega.
  state.settings = { whatsappLink: '', joinOpen: false, joinChangedBy: '', joinChangedAt: '', ...(parsed.settings || {}) };
  return { state, etag: (r.blob && r.blob.etag) || null, exists: true, text };
}
async function load() {
  const { state, etag, exists, text } = await loadRaw();
  setStateMeta(state, etag, text || JSON.stringify(state), exists, state._version);
  const pruned = prunePhotos(state);
  if (pruned.changed) await save(state);
  if (pruned.paths.length) await deleteBlobs(pruned.paths);
  return state;
}
const PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
function prunePhotos(s) {
  // Snapchat-style: pics are never stored beyond 24 hours from posting.
  // No admin approval (Dilip, 2026-12-30): a member's pic goes live at
  // once; the admin can only view and remove gallery photos. Any old
  // pending pics from the approval days go live here (still expiring
  // 24h after they were posted) instead of being lost. New pics live in
  // private Blob storage (imagePath); legacy inline `image` still works
  // until it expires. Expired blob paths are returned for deletion.
  const now = Date.now();
  const paths = [];
  const before = (s.photos || []).length + (s.pendingPhotos || []).length;
  const hadPending = (s.pendingPhotos || []).length > 0;
  if (hadPending) {
    for (const ph of s.pendingPhotos) {
      const created = Date.parse(ph.createdAt);
      if (isFinite(created) && created + PHOTO_TTL_MS > now &&
          !(s.photos || []).some(x => x.id === ph.id)) {
        s.photos = s.photos || [];
        const promoted = { id: ph.id, memberId: ph.memberId, name: ph.name, caption: ph.caption,
          likes: 0, createdAt: ph.createdAt,
          expiresAt: new Date(created + PHOTO_TTL_MS).toISOString() };
        if (ph.imagePath) { promoted.imagePath = ph.imagePath; promoted.imageType = ph.imageType || 'image/jpeg'; }
        else promoted.image = ph.image;
        s.photos.push(promoted);
      } else if (ph.imagePath) paths.push(ph.imagePath);
    }
    s.pendingPhotos = [];
    s.photos.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }
  s.photos = (s.photos || []).filter(ph => {
    const exp = ph.expiresAt ? Date.parse(ph.expiresAt) : Date.parse(ph.createdAt) + PHOTO_TTL_MS;
    const keep = isFinite(exp) && exp > now;
    if (!keep && ph.imagePath) paths.push(ph.imagePath);
    return keep;
  });
  return { changed: hadPending || s.photos.length !== before, paths };
}
const isConflictError = e => !!e && (e.name === 'BlobPreconditionFailedError' ||
  e.status === 412 || e.statusCode === 412 ||
  /precondition|if-?match|etag/i.test(String(e.message || '')));
async function save(state) {
  await maybeDailyBackup(state);
  for (let attempt = 0; attempt < 10; attempt++) {
    const baseVersion = Number(state.__baseVersion) || 0;
    state._version = baseVersion + 1;
    const body = JSON.stringify(state);
    const opts = { access: 'private', allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 0 };
    if (state.__etag) opts.ifMatch = state.__etag;
    else if (!state.__exists) opts.allowOverwrite = false;
    else {
      // No ETag available (old SDK): re-read and merge if it changed.
      const fresh = await loadRaw();
      if (JSON.stringify(fresh.state) !== state.__base) {
        if (attempt === 9) break;
        const merged = mergeState3(state.__base ? JSON.parse(state.__base) : empty(), cloneJson(state), fresh.state);
        for (const k of Object.keys(state)) delete state[k];
        Object.assign(state, merged);
        setStateMeta(state, fresh.etag, fresh.text || JSON.stringify(fresh.state), fresh.exists, fresh.state._version);
        continue;
      }
    }
    try {
      let result;
      try { result = await put(PATH, body, opts); }
      catch (e) {
        if (isConflictError(e) || !state.__exists) throw e;
        result = await put(PATH, body, opts); // one transient retry
      }
      setStateMeta(state, (result && result.etag) || state.__etag, body, true, state._version);
      return state;
    } catch (e) {
      const alreadyExists = !state.__exists && /already exists|overwrite/i.test(String(e && e.message || ''));
      if (!isConflictError(e) && !alreadyExists) throw e;
      if (attempt === 9) break;
      await new Promise(r => setTimeout(r, 40 + Math.floor(Math.random() * 160)));
      const fresh = await loadRaw();
      const merged = mergeState3(state.__base ? JSON.parse(state.__base) : empty(), cloneJson(state), fresh.state);
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, merged);
      setStateMeta(state, fresh.etag, fresh.text || JSON.stringify(fresh.state), fresh.exists, fresh.state._version);
    }
  }
  const err = new Error('Data changed at the same time. Please try again.');
  err.code = 'STATE_CONFLICT';
  throw err;
}
function distM(a, b, c, d) {
  const R = 6371000, p = Math.PI / 180;
  const x = (c - a) * p, y = (d - b) * p;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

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
function adminSessionOf(s, token) {
  if (!token) return null;
  const th = crypto.createHash('sha256').update(String(token)).digest('hex');
  const now = Date.now();
  s.adminSessions = (s.adminSessions || []).filter(x => Date.parse(x.expiresAt) > now);
  return s.adminSessions.find(x => x.tokenHash === th) || null;
}
function adminTokenOk(s, token) { return !!adminSessionOf(s, token); }
// Web Push endpoint allowlist (audit fix): only real browser push
// services, so a stored subscription can never point the server at an
// internal/arbitrary URL (SSRF). Keys must be real P-256/auth material.
const PUSH_HOSTS = new Set(['fcm.googleapis.com', 'android.googleapis.com',
  'updates.push.services.mozilla.com', 'web.push.apple.com']);
const PUSH_SUFFIXES = ['.notify.windows.com', '.push.services.mozilla.com', '.push.apple.com'];
function validPushSub(sub) {
  try {
    if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 600) return false;
    const u = new URL(sub.endpoint);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (u.port && u.port !== '443') return false;
    const host = u.hostname.toLowerCase();
    if (!PUSH_HOSTS.has(host) && !PUSH_SUFFIXES.some(sfx => host.endsWith(sfx))) return false;
    const p256dh = String((sub.keys && sub.keys.p256dh) || '');
    const auth = String((sub.keys && sub.keys.auth) || '');
    if (!/^[A-Za-z0-9_-]+={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]+={0,2}$/.test(auth)) return false;
    const pub = fromB64url(p256dh), secret = fromB64url(auth);
    return pub.length === 65 && pub[0] === 0x04 && secret.length >= 16 && secret.length <= 64;
  } catch { return false; }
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
const bugUnreadCount = s => (s.bugReports || []).filter(r => (r.status || 'new') === 'new').length;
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
  const validSubs = s.pushSubs.filter(validPushSub);
  if (validSubs.length !== s.pushSubs.length) { s.pushSubs = validSubs; changed = true; }
  if (!s.pushSubs.length) return changed;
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
  const subs = (s.memberPushSubs || []).filter(x => x.memberId === memberId && validPushSub(x));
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
  const subs = (s.memberPushSubs || []).filter(x => x.memberId === memberId && validPushSub(x));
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
// Bug report reply/status push: no report text or screenshot in payload.
async function sendMemberBugPush(s, memberId, by, resolved) {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return 0;
  const subs = (s.memberPushSubs || []).filter(x => x.memberId === memberId && validPushSub(x));
  if (!subs.length) return 0;
  const payload = JSON.stringify({ title: resolved ? 'GYM CELL — Bug fixed' : 'GYM CELL — Bug report reply',
    body: resolved ? 'Your reported bug is marked resolved. Tap to see the update.' : ((by || 'IC Gym Cell') + ' replied to your bug report. Tap to read it.'),
    url: '/#more', tag: 'gymcell-bug-report' });
  let sent = 0, changed = false;
  for (const sub of subs) {
    try {
      const aud = new URL(sub.endpoint).origin;
      const res = await fetch(sub.endpoint, { method: 'POST', headers: {
        Authorization: 'vapid t=' + vapidJwt(aud) + ', k=' + process.env.VAPID_PUBLIC_KEY,
        'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream'
      }, body: encryptPush(sub, payload) });
      if (res.status === 404 || res.status === 410) {
        s.memberPushSubs = s.memberPushSubs.filter(x => x.endpoint !== sub.endpoint); changed = true;
      } else if (res.status >= 200 && res.status < 300) sent++;
    } catch { /* push offline — update app mein dikhega */ }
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
    bugReports: [...(s.bugReports || [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 100)
      .map(({ screenshot, clientId, reporterKey, ...r }) => ({ ...r, hasScreenshot: !!(screenshot && screenshot.path) })),
    members: s.members.map(({ pinHash, pinSalt, deviceHash, profilePic, email, chatPrePrivWrapped, chatPrePub, ...m }) => ({ ...m, hasPin: !!pinHash, hasPic: !!profilePic,
      chatWarnings: m.chatWarnings || 0, chatBlocked: !!m.chatBlocked })),
    adminCreds: (s.adminCreds || []).map(c => ({ id: c.id, label: c.label, createdAt: c.createdAt })),
    maintenance: (s.maintenance || []).map(({ image, ...m }) => ({ ...m, hasImage: !!image })),
    equipment: s.equipment || [],
    visits: s.visits,
    workout: workoutPlan(s),
    photos: (s.photos || []).map(({ image, imagePath, likedBy, ...ph }) => ({ ...ph, hasImage: !!(image || imagePath), likes: (likedBy || []).length || ph.likes || 0 })),
    notifications: (s.notifications || []).slice(0, 50),
    adminLog: (s.adminLog || []).slice(0, 50),
    notifUnread: unreadCount(s),
    feedbackUnread: feedbackUnreadCount(s),
    bugUnread: bugUnreadCount(s),
    push: { vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '', devices: (s.pushSubs || []).length },
    memberStats: memberStats(s),
    dangerCounts: { attendance: (s.visits||[]).length, members: (s.members||[]).length,
      joinRequests: (s.joinRequests||[]).length, notices: (s.notices||[]).length,
      gallery: (s.photos||[]).length, chat: (s.chats||[]).length,
      complaints: (s.complaints||[]).length, feedback: (s.feedbacks||[]).length, bugReports: (s.bugReports||[]).length,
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
      settings: publicSettings(s), gym: GYM, pendingCount: 0, myFeedbacks: [], myBugReports: []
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
    photos: (s.photos || []).map(({ image, imagePath, likedBy, ...ph }) => ({ ...ph,
      hasImage: !!(image || imagePath),
      likes: (likedBy || []).length || ph.likes || 0, likedByMe: (likedBy || []).includes(me.id) })),
    settings: publicSettings(s),
    gym: GYM, trainer: trainerPayload(s, me),
    pendingCount: s.joinRequests.filter(r => r.status === 'pending').length,
    myFeedbacks: (s.feedbacks || []).filter(f => f.memberId === me.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20)
      .map(f => ({ id: f.id, rating: f.rating, message: f.message, createdAt: f.createdAt,
        reply: f.reply || '', replyBy: f.replyBy || '', replyAt: f.replyAt || '', replySeen: !!f.replySeen })),
    myBugReports: (s.bugReports || []).filter(r => r.memberId === me.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20)
      .map(r => ({ id: r.id, description: r.description, page: r.page || '', status: r.status || 'new',
        hasScreenshot: !!(r.screenshot && r.screenshot.path), createdAt: r.createdAt,
        reply: r.reply || '', replyBy: r.replyBy || '', replyAt: r.replyAt || '',
        resolvedBy: r.resolvedBy || '', resolvedAt: r.resolvedAt || '', memberSeen: r.memberSeen !== false }))
  };
}

return { DEFAULT_WORKOUT, WORKOUT_DAYS, workoutPlan, empty, load, PHOTO_TTL_MS, prunePhotos, save, distM, streakOf, bestStreakOf, nextDay, weekOf, memberStats, currentCompetition, leaderboard, myCompetition, streakChampions, ABUSIVE, squeeze, abusiveHit, b64url, fromB64url, cborDecode, coseToJwk, rpIdOf, checkClientData, takeChallenge, newChallenge, adminTokenOk, adminSessionOf, validPushSub, sanitizeBackup, mergeState3, deleteBlobs, addNotification, unreadCount, feedbackUnreadCount, bugUnreadCount, hkdfExpand, hkdfExtract, vapidJwt, encryptPush, sendPushes, sendMemberChatPush, sendMemberFeedbackPush, sendMemberBugPush, joinWindowOpen, publicSettings, adminStatePayload, counts, chatPair, chatWrapKey, wrapChatPriv, unwrapChatPriv, validPubJwk, chatSummary, chatThreadMsgs, markChatDelivered, pruneChats, sortedNotices, escHtml, trainerOf, trainerPayload, publicState };
}
