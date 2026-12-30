// MY TRAINER — alag highlighted option (Dilip, 2026-12-30).
// Sab kuch isi file + index ke trainer card/section + style ke aakhiri
// hisse + api/state.js ke trainer actions mein hai, taaki sir kahein to
// ek baar mein undo ho jaye, baki app na bigde. Naam, text aur design
// apna original hai — kisi dusri app ki copy nahi.
let trainerOpenEx = null;      // guide khula hua exercise naam
let trainerTimer = null;       // rest timer interval
let trainerTimerLeft = 0;      // bache hue second
let trainerTimerTotal = 0;

const TRAINER_GUIDES = [
  [/push-?up/i, 'Chest, shoulders, triceps', 'Hands under your shoulders, body in one straight line. Bend the elbows to lower your chest towards the floor, then push the floor away. Keep your stomach tight and do not let your hips drop.'],
  [/bench press|chest press/i, 'Chest, shoulders, triceps', 'Lie flat with feet on the floor. Lower the weight slowly to chest level, elbows a little below the shoulders, then press it up without locking your elbows hard.'],
  [/incline.*press/i, 'Upper chest, shoulders', 'On a slightly inclined bench, press the weights up above your upper chest. Lower them slowly with control on every rep.'],
  [/fly/i, 'Chest', 'Keep a soft bend in the elbows and open your arms wide like a big hug, then bring the weights together above your chest. Move slowly, do not swing.'],
  [/triceps pushdown/i, 'Triceps', 'Elbows stay close to your body. Push the handle down until your arms are straight, then let it come up slowly. Only the forearms move.'],
  [/overhead.*extension|bench dips/i, 'Triceps', 'Keep your elbows pointing forward and close to your head. Lower slowly, then straighten the arms fully. Start light until the movement feels smooth.'],
  [/lat pulldown|pulldown/i, 'Back (lats), biceps', 'Sit tall, hold the bar wide. Pull it down to your upper chest while squeezing your shoulder blades together, then let it rise slowly.'],
  [/row/i, 'Back, biceps', 'Keep your back flat and chest up. Pull the weight towards your stomach, squeeze your back for a second, then return slowly.'],
  [/curl/i, 'Biceps', 'Elbows stay beside your body. Curl the weight up without swinging your back, then lower it slowly all the way down.'],
  [/squat/i, 'Legs, glutes', 'Feet shoulder-width apart. Sit your hips back and down like sitting on a chair, knees following your toes, then stand up pushing through your heels.'],
  [/leg press/i, 'Legs, glutes', 'Feet flat on the plate. Lower the plate until your knees bend comfortably, then push it away without locking your knees.'],
  [/lunge/i, 'Legs, glutes, balance', 'Take a long step, lower your body straight down, front knee above the ankle. Push back up and change the leg. Hold support if balance is hard.'],
  [/leg extension/i, 'Front thigh (quads)', 'Sit with the pad on your lower legs. Straighten your knees slowly, pause at the top, then lower with control.'],
  [/leg curl/i, 'Back thigh (hamstrings)', 'Curl your heels towards your hips slowly, squeeze at the top, then return the weight with control.'],
  [/calf/i, 'Calves', 'Stand tall and rise up on your toes as high as you can, pause, then lower your heels slowly below the starting point.'],
  [/shoulder press/i, 'Shoulders, triceps', 'Press the weights overhead until your arms are almost straight. Lower them to ear level slowly. Keep your stomach tight, do not arch your back.'],
  [/lateral raise|front raise|reverse fly/i, 'Shoulders', 'Use a light weight. Raise your arms slowly to shoulder height with a soft elbow bend, then lower with control. No swinging.'],
  [/plank/i, 'Core, shoulders', 'Forearms on the floor, body in one straight line from head to heels. Breathe normally and stop when your hips start to drop.'],
  [/crunch/i, 'Abs', 'Lie on your back, knees bent. Curl your shoulders off the floor using your stomach, not your neck, then lower slowly.'],
  [/deadlift/i, 'Back, glutes, legs', 'Hinge from the hips with a flat back, weights close to your legs. Stand up by pushing the floor away and squeezing your glutes. Keep the weight light while learning.'],
  [/treadmill|walk|cycling|cardio/i, 'Heart, legs, stamina', 'Keep a pace where you can still speak in short sentences. Stand tall, swing your arms naturally, and slow down for the last minute.'],
  [/stretch|breathing/i, 'Recovery, flexibility', 'Move gently until you feel a mild stretch, never pain. Hold each position and breathe slowly through your nose.'],
];
function trainerGuide(name) {
  for (const [re, muscle, how] of TRAINER_GUIDES)
    if (re.test(name)) return { muscle, how };
  return { muscle: 'Full body', how: 'Start with a light weight. Move slowly, keep your form clean on every rep, and stop the set when your form breaks. Ask the IC Gym Cell if you are unsure.' };
}
function trainerData() {
  return (S && S.trainer) || { sets: [], body: null, water: { date: '', glasses: 0 } };
}
function trainerTodayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}
function openTrainer() {
  showSection('trainer');
  $('trainer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  renderTrainer();
}
function trainerLastSet(name) {
  const sets = trainerData().sets.filter(x => x.ex === name);
  return sets.length ? sets[sets.length - 1] : null;
}
function renderTrainer() {
  const box = $('trainerBox');
  if (!box || !S) return;
  // Typing ke beech 25s refresh form na udaye.
  const ae = document.activeElement;
  if (ae && box.contains(ae) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
  const today = todayKeyIST();
  const day = (S.workout || {})[today] || { title: 'Workout', exercises: [] };
  const dayName = (WO_DAYS.find(d => d[0] === today) || [])[1] || '';
  const logged = !!me();
  const d = trainerData();
  const todaySets = d.sets.filter(x => x.date === trainerTodayIST());
  const water = d.water && d.water.date === trainerTodayIST() ? d.water.glasses : 0;
  const body = d.body || {};
  let bmiHtml = '';
  if (body.height && body.weight) {
    const m = body.height / 100, bmi = body.weight / (m * m);
    const label = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy range' : bmi < 30 ? 'Overweight' : 'Obese range';
    bmiHtml = `<div class="tr-bmi"><b>${bmi.toFixed(1)}</b><span>BMI — ${label}</span></div>`;
  }
  const progress = [...d.sets].reverse().slice(0, 12);
  box.innerHTML = `
  <p class="muted">Your personal training corner. Follow today's plan, write your sets, rest with the timer, and watch your own progress. Only you can see your record.</p>
  <div class="card tr-plan">
    <div class="wo-day">${esc(dayName)} • Today's workout</div>
    <div class="wo-title">${esc(day.title)}</div>
    ${(day.exercises || []).map((ex, i) => {
      const parts = String(ex).split('—');
      const name = parts[0].trim();
      const setsText = parts.slice(1).join('—').trim();
      const g = trainerGuide(name);
      const last = trainerLastSet(name);
      const doneToday = todaySets.filter(x => x.ex === name).length;
      const open = trainerOpenEx === name;
      return `<div class="tr-ex">
        <button class="tr-ex-head" onclick="trainerToggleGuide('${esc(name).replace(/'/g, "\\'")}')" aria-expanded="${open}">
          <span class="ex-num">${i + 1}</span>
          <span class="tr-ex-name">${esc(name)}<small>${esc(g.muscle)}${setsText ? ' • ' + esc(setsText) : ''}${doneToday ? ' • ' + doneToday + ' set' + (doneToday > 1 ? 's' : '') + ' done today' : ''}</small></span>
          <span class="tr-chev">${open ? '−' : '+'}</span>
        </button>
        ${open ? `<div class="tr-guide">
          <p><b>Muscle:</b> ${esc(g.muscle)}</p>
          <p><b>How to do it:</b> ${esc(g.how)}</p>
          ${last ? `<p class="muted">Last time: ${esc(last.weight)} kg × ${esc(last.reps)} reps (${esc(last.date)})</p>` : ''}
          ${logged ? `<div class="tr-set-row">
            <input id="trW" inputmode="decimal" placeholder="Weight (kg)" value="${last ? esc(last.weight) : ''}">
            <input id="trR" inputmode="numeric" placeholder="Reps" value="${last ? esc(last.reps) : ''}">
            <button class="btn small" onclick="trainerSaveSet('${esc(name).replace(/'/g, "\\'")}')">Save set</button>
          </div>` : '<p class="muted">Login from the Profile tab to write your sets and see your progress.</p>'}
        </div>` : ''}
      </div>`;
    }).join('')}
  </div>
  <div class="card">
    <h3 style="margin-top:0">Rest timer</h3>
    <div class="tr-timer" id="trTimerText">${trainerTimerLeft > 0 ? trainerFmtTime(trainerTimerLeft) : '0:00'}</div>
    <div class="tr-timer-row">
      <button class="btn small" onclick="trainerStartTimer(60)">60 sec</button>
      <button class="btn small" onclick="trainerStartTimer(90)">90 sec</button>
      <button class="btn small grey" onclick="trainerStopTimer()">Stop</button>
    </div>
    <p class="muted">Rest 60–90 seconds between sets. The phone will buzz and beep when the rest is over.</p>
  </div>
  ${logged ? `
  <div class="card">
    <h3 style="margin-top:0">Water today</h3>
    <div class="tr-water">
      <button class="btn small grey" onclick="trainerWater(-1)" aria-label="One glass less">−</button>
      <div class="tr-water-n"><b>${water}</b><span>glass${water === 1 ? '' : 'es'} today</span></div>
      <button class="btn small" onclick="trainerWater(1)" aria-label="One glass more">+</button>
    </div>
    <p class="muted">Aim for about 8 glasses a day. Tap + after every glass.</p>
  </div>
  <div class="card">
    <h3 style="margin-top:0">My BMI</h3>
    ${bmiHtml}
    <div class="tr-set-row">
      <input id="trHeight" inputmode="decimal" placeholder="Height (cm)" value="${body.height ? esc(body.height) : ''}">
      <input id="trWeight" inputmode="decimal" placeholder="Weight (kg)" value="${body.weight ? esc(body.weight) : ''}">
      <button class="btn small" onclick="trainerSaveBody()">Save</button>
    </div>
    <p class="muted">BMI is only a rough guide. For personal advice, talk to the IC Gym Cell.</p>
  </div>
  <div class="card">
    <h3 style="margin-top:0">My progress</h3>
    ${progress.length ? progress.map(x => `<div class="tr-prog"><span><b>${esc(x.ex)}</b><small>${esc(x.date)}</small></span><span>${esc(x.weight)} kg × ${esc(x.reps)}</span><button class="tr-del" onclick="trainerDeleteSet('${esc(x.id)}')" aria-label="Delete this set">✕</button></div>`).join('')
      : '<p class="muted">No sets written yet. Open an exercise above and save your first set.</p>'}
  </div>` : `
  <div class="card"><p class="muted" style="margin:0">Login from the Profile tab to write sets, count water, save your BMI and see your progress. The exercise guide above is open for everyone.</p>
  <button class="btn" onclick="goJoinLogin()">Join / Login</button></div>`}`;
}
function trainerToggleGuide(name) {
  trainerOpenEx = trainerOpenEx === name ? null : name;
  renderTrainer();
}
async function trainerSaveSet(name) {
  const weight = parseFloat($('trW').value), reps = parseInt($('trR').value, 10);
  if (!(weight >= 0 && weight <= 500)) return show('Enter the weight in kg (0 for bodyweight).', false);
  if (!(reps >= 1 && reps <= 200)) return show('Enter how many reps you did.', false);
  try {
    const d = await api({ action: 'trainerSetAdd', ex: name, weight, reps });
    if (d.trainer) S.trainer = d.trainer;
    renderTrainer();
    show('Set saved. Rest well, then next set.');
  } catch (e) { show(e.message, false); }
}
async function trainerDeleteSet(id) {
  try {
    const d = await api({ action: 'trainerSetDelete', id });
    if (d.trainer) S.trainer = d.trainer;
    renderTrainer();
  } catch (e) { show(e.message, false); }
}
async function trainerSaveBody() {
  const height = parseFloat($('trHeight').value), weight = parseFloat($('trWeight').value);
  if (!(height >= 100 && height <= 250)) return show('Enter your height in cm, like 170.', false);
  if (!(weight >= 25 && weight <= 300)) return show('Enter your weight in kg, like 65.', false);
  try {
    const d = await api({ action: 'trainerBodySave', height, weight });
    if (d.trainer) S.trainer = d.trainer;
    renderTrainer();
    show('BMI saved.');
  } catch (e) { show(e.message, false); }
}
async function trainerWater(delta) {
  try {
    const d = await api({ action: 'trainerWater', delta });
    if (d.trainer) S.trainer = d.trainer;
    renderTrainer();
  } catch (e) { show(e.message, false); }
}
function trainerFmtTime(sec) {
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function trainerStartTimer(sec) {
  trainerStopTimer();
  trainerTimerTotal = trainerTimerLeft = sec;
  const el = $('trTimerText');
  if (el) el.textContent = trainerFmtTime(sec);
  buzzTick();
  trainerTimer = setInterval(() => {
    trainerTimerLeft--;
    const t = $('trTimerText');
    if (t) t.textContent = trainerFmtTime(Math.max(0, trainerTimerLeft));
    if (trainerTimerLeft <= 0) {
      trainerStopTimer();
      buzz([200, 100, 200, 100, 300]);
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain();
          o.connect(g); g.connect(ctx.destination);
          o.frequency.value = 880; g.gain.value = 0.15;
          o.start(); o.stop(ctx.currentTime + 0.5);
        }
      } catch (e) {}
      show('Rest over. Next set!');
    }
  }, 1000);
}
function trainerStopTimer() {
  if (trainerTimer) clearInterval(trainerTimer);
  trainerTimer = null;
}
