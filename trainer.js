// MY TRAINER — alag highlighted option (Dilip, 2026-12-30).
// Sab kuch isi file + index ke trainer card/section + style ke aakhiri
// hisse + api/state.js ke trainer actions mein hai, taaki sir kahein to
// ek baar mein undo ho jaye, baki app na bigde. Naam, text aur design
// apna original hai — kisi dusri app ki copy nahi.
let trainerOpenEx = null;      // guide khula hua exercise naam
let trainerTimer = null;       // rest timer interval
let trainerTimerLeft = 0;      // bache hue second
let trainerTimerTotal = 0;

// HD trainer animation (Dilip, 2026-12-30: "Gif proper nhi h kuchh hisse
// gayab ho rhe h body se or clear and HD nhi h gif") — dobara saaf
// chroma-key (body solid, kinare saaf, green fringe nahi), 336px animated
// WebP 8fps transparent. Deploy connector badi binary nahi bhej sakta,
// isliye file 10 static chunks (trainer-hd-*.bin) mein hai; yahan jod kar
// blob se chalti hai. Poster pehle dikhta hai, HD aate hi badal jata hai.
// Chunk fail ho to poster hi rahega, toota nishan kabhi nahi.
(function loadTrainerHd(){
  try{
    var img=document.getElementById('trainerGif'); if(!img) return;
    var parts=[]; for(var i=0;i<10;i++) parts.push('trainer-hd-'+i+'.bin?v=45');
    Promise.all(parts.map(function(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();});}))
      .then(function(bufs){
        var url=URL.createObjectURL(new Blob(bufs,{type:'image/webp'}));
        var probe=new Image();
        probe.onload=function(){ img.src=url; };
        probe.src=url;
      }).catch(function(){});
  }catch(e){}
})();

// Original, locally hosted 3D guide clips. Exact exercise names only;
// do not substitute a similar-looking movement for a different machine.
const TRAINER_VIDEO_NAMES = new Set([
  'bodyweight-squat','push-up','lat-pulldown','dumbbell-curl','plank',
  'treadmill-walk','crunch','calf-raise','stretching','leg-press',
  'chest-press','seated-row','shoulder-press','leg-curl','cycling','leg-extension'
]);
const TRAINER_DAYS = [['mon','Mon'],['tue','Tue'],['wed','Wed'],['thu','Thu'],['fri','Fri'],['sat','Sat'],['sun','Sun']];
let trainerSelectedDay = null;
function trainerVideoSlug(name) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return TRAINER_VIDEO_NAMES.has(slug) ? slug : null;
}
function trainerPickDay(day) {
  if (!TRAINER_DAYS.some(([k]) => k === day)) return;
  trainerSelectedDay = day === todayKeyIST() ? null : day;
  trainerOpenEx = null;
  renderTrainer();
}
function trainerIsToday() { return !trainerSelectedDay || trainerSelectedDay === todayKeyIST(); }
function trainerVideoSpeed(rate) {
  const video = document.getElementById('trVideo');
  if (!video) return;
  video.playbackRate = rate;
  document.querySelectorAll('[data-tr-speed]').forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.trSpeed) === rate)));
}
function trainerReplay() {
  const video = document.getElementById('trVideo');
  if (video) { video.currentTime = 0; video.play().catch(() => {}); }
}
function trainerVideoFailure(video) {
  video.hidden = true;
  const failure = document.getElementById('trVideoFailure');
  if (failure) failure.hidden = false;
}
function trainerRetryVideo() {
  const video = document.getElementById('trVideo');
  const failure = document.getElementById('trVideoFailure');
  if (!video) return;
  video.hidden = false;
  if (failure) failure.hidden = true;
  video.load();
}
function trainerVideoMarkup(name) {
  const slug = trainerVideoSlug(name);
  if (!slug) return `<div class="tr-anim-wrap">
    <canvas id="trAnimCanvas" class="tr-anim" width="320" height="190" aria-label="Illustrated movement guide"></canvas>
    <div class="tr-anim-bar"><span>Illustrated guide</span><button id="trAnimBtn" class="tr-anim-btn" onclick="trainerToggleAnim()">Pause</button></div>
  </div>`;
  return `<div class="tr-video-wrap">
    <div class="tr-video-head"><span>3D exercise guide</span><span class="tr-video-quality">HD · 720p</span></div>
    <video class="tr-video" id="trVideo" data-exercise="${slug}" src="trainer-videos/${slug}.mp4?v=1" controls playsinline muted loop preload="metadata" aria-label="${esc(name)} 3D demonstration" onerror="trainerVideoFailure(this)"></video>
    <div id="trVideoFailure" class="tr-video-failure" hidden><p>Video unavailable. Follow the instructions below or try again.</p><button class="tr-video-button" onclick="trainerRetryVideo()">Retry video</button></div>
    <div class="tr-video-tools"><span class="tr-speed-label">Speed</span>
      <button class="tr-video-button" data-tr-speed="0.5" aria-pressed="false" onclick="trainerVideoSpeed(0.5)">0.5×</button>
      <button class="tr-video-button" data-tr-speed="1" aria-pressed="true" onclick="trainerVideoSpeed(1)">1×</button>
      <button class="tr-video-button tr-replay" onclick="trainerReplay()">↻ Replay</button>
    </div>
    <p class="tr-video-caption"><span class="tr-muscle-dot"></span> Red areas indicate the approximate working region.</p>
  </div>`;
}

const TRAINER_GUIDES = [
  [/push-?up/i, 'Chest, shoulders, triceps', 'Hands under your shoulders, body in one straight line. Bend the elbows to lower your chest towards the floor, then push the floor away. Keep your stomach tight and do not let your hips drop.'],
  [/chest press/i, 'Chest, shoulders, triceps', 'Adjust the seat so the handles are at mid-chest height. Keep your back supported. Press forward smoothly, then return without letting the weight slam.'],
  [/bench press/i, 'Chest, shoulders, triceps', 'Lie flat with feet on the floor. Lower the weight slowly to chest level, elbows a little below the shoulders, then press it up without locking your elbows hard.'],
  [/incline.*press/i, 'Upper chest, shoulders', 'On a slightly inclined bench, press the weights up above your upper chest. Lower them slowly with control on every rep.'],
  [/fly/i, 'Chest', 'Keep a soft bend in the elbows and open your arms wide like a big hug, then bring the weights together above your chest. Move slowly, do not swing.'],
  [/triceps pushdown/i, 'Triceps', 'Elbows stay close to your body. Push the handle down until your arms are straight, then let it come up slowly. Only the forearms move.'],
  [/overhead.*extension|bench dips/i, 'Triceps', 'Keep your elbows pointing forward and close to your head. Lower slowly, then straighten the arms fully. Start light until the movement feels smooth.'],
  [/lat pulldown|pulldown/i, 'Back (lats), biceps', 'Sit tall, hold the bar wide. Pull it down to your upper chest while squeezing your shoulder blades together, then let it rise slowly.'],
  [/seated row/i, 'Back, biceps', 'Sit tall with feet supported. Pull the handle towards your lower ribs without leaning back, then straighten your arms slowly.'],
  [/row/i, 'Back, biceps', 'Keep your back flat and chest up. Pull the weight towards your stomach, squeeze your back for a second, then return slowly.'],
  [/^(?!.*leg).*curl/i, 'Biceps', 'Elbows stay beside your body. Curl the weight up without swinging your back, then lower it slowly all the way down.'],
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
  [/cycling/i, 'Heart, legs, stamina', 'Set the saddle so your knee stays slightly bent at the bottom of the pedal stroke. Pedal at an easy, steady pace.'],
  [/treadmill|walk|cardio/i, 'Heart, legs, stamina', 'Keep a pace where you can still speak in short sentences. Stand tall, swing your arms naturally, and slow down for the last minute.'],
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
  trainerSelectedDay = null;
  trainerOpenEx = null;
  showSection('trainer');
  $('trainer').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  renderTrainer();
}
function trainerLastSet(name) {
  const sets = trainerData().sets.filter(x => x.ex === name);
  return sets.length ? sets[sets.length - 1] : null;
}

// ---- Level task plans (Beginner / Intermediate / Expert) ----
// Har level ka apna plan, din ke hisaab se. Naam apne hain, guide aur
// animated figure neeche apni taraf se banta hai — koi video copy nahi.
const TRAINER_LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Expert']];
const TRAINER_PLANS = {
  beginner: {
    mon: ['Full Body A', [['Bodyweight Squat', '3 × 10'], ['Push-up', '3 × 8'], ['Lat Pulldown', '3 × 10'], ['Dumbbell Curl', '2 × 12'], ['Plank', '3 × 20 sec']]],
    tue: ['Walk + Core', [['Treadmill Walk', '15 min'], ['Crunch', '3 × 12'], ['Calf Raise', '3 × 12'], ['Stretching', '5 min']]],
    wed: ['Full Body B', [['Leg Press', '3 × 10'], ['Chest Press', '3 × 10'], ['Seated Row', '3 × 10'], ['Shoulder Press', '2 × 10'], ['Plank', '3 × 20 sec']]],
    thu: ['Light Recovery', [['Treadmill Walk', '20 min'], ['Stretching', '8 min'], ['Crunch', '2 × 12']]],
    fri: ['Full Body C', [['Bodyweight Squat', '3 × 12'], ['Push-up', '3 × 10'], ['Lat Pulldown', '3 × 12'], ['Leg Curl', '2 × 12'], ['Dumbbell Curl', '2 × 12']]],
    sat: ['Cardio + Legs', [['Cycling', '15 min'], ['Leg Extension', '2 × 12'], ['Calf Raise', '3 × 15'], ['Plank', '3 × 30 sec']]],
    sun: ['Rest / Recovery', [['Stretching', '10 min'], ['Treadmill Walk', '15 min']]],
  },
  intermediate: {
    mon: ['Chest + Triceps', [['Bench Press', '4 × 10'], ['Incline Dumbbell Press', '3 × 10'], ['Chest Fly', '3 × 12'], ['Triceps Pushdown', '3 × 12'], ['Push-up', '2 × 15']]],
    tue: ['Back + Biceps', [['Lat Pulldown', '4 × 10'], ['Seated Row', '4 × 10'], ['Deadlift', '3 × 8'], ['Dumbbell Curl', '3 × 12'], ['Plank', '3 × 40 sec']]],
    wed: ['Legs', [['Squat', '4 × 10'], ['Leg Press', '3 × 12'], ['Walking Lunge', '3 × 10 each leg'], ['Leg Curl', '3 × 12'], ['Calf Raise', '4 × 15']]],
    thu: ['Shoulders + Abs', [['Shoulder Press', '4 × 10'], ['Lateral Raise', '3 × 12'], ['Reverse Fly', '3 × 12'], ['Crunch', '3 × 15'], ['Plank', '3 × 45 sec']]],
    fri: ['Arms + Chest Light', [['Bench Press', '3 × 12'], ['Dumbbell Curl', '4 × 12'], ['Overhead Triceps Extension', '3 × 12'], ['Push-up', '3 × 15']]],
    sat: ['Full Body + Cardio', [['Squat', '3 × 12'], ['Lat Pulldown', '3 × 12'], ['Shoulder Press', '3 × 10'], ['Treadmill Walk', '20 min'], ['Crunch', '3 × 15']]],
    sun: ['Rest / Recovery', [['Stretching', '10 min'], ['Treadmill Walk', '20 min']]],
  },
  expert: {
    mon: ['Chest + Triceps Heavy', [['Bench Press', '5 × 6'], ['Incline Dumbbell Press', '4 × 8'], ['Chest Fly', '4 × 10'], ['Bench Dips', '4 × 15'], ['Triceps Pushdown', '4 × 12'], ['Push-up', '3 × 25']]],
    tue: ['Back + Biceps Heavy', [['Deadlift', '5 × 5'], ['Lat Pulldown', '4 × 8'], ['Barbell Row', '4 × 8'], ['Seated Row', '3 × 10'], ['Dumbbell Curl', '4 × 10'], ['Plank', '3 × 60 sec']]],
    wed: ['Legs Heavy', [['Squat', '5 × 6'], ['Leg Press', '4 × 10'], ['Walking Lunge', '4 × 12 each leg'], ['Leg Extension', '4 × 12'], ['Leg Curl', '4 × 12'], ['Calf Raise', '5 × 18']]],
    thu: ['Shoulders + Abs', [['Shoulder Press', '5 × 8'], ['Lateral Raise', '4 × 14'], ['Front Raise', '3 × 12'], ['Reverse Fly', '4 × 12'], ['Crunch', '4 × 20'], ['Plank', '3 × 75 sec']]],
    fri: ['Arms + Chest', [['Bench Press', '4 × 8'], ['Dumbbell Curl', '5 × 10'], ['Overhead Triceps Extension', '4 × 12'], ['Chest Fly', '3 × 12'], ['Push-up', '4 × 25']]],
    sat: ['Full Body Power', [['Deadlift', '4 × 6'], ['Squat', '4 × 8'], ['Bench Press', '4 × 8'], ['Lat Pulldown', '4 × 10'], ['Cycling', '20 min']]],
    sun: ['Rest / Recovery', [['Stretching', '12 min'], ['Treadmill Walk', '25 min']]],
  },
};
let trainerLevelLocal = 'beginner';
try { trainerLevelLocal = localStorage.getItem('gymcell-trainer-level') || 'beginner'; } catch (e) {}
function trainerLevel() {
  const d = trainerData();
  if (me() && d.level) return d.level;
  return TRAINER_LEVELS.some(l => l[0] === trainerLevelLocal) ? trainerLevelLocal : 'beginner';
}
function trainerPlanForDay(day = todayKeyIST()) {
  const lvl = trainerLevel();
  const plan = (TRAINER_PLANS[lvl] || TRAINER_PLANS.beginner)[day] ||
    ['Workout', []];
  return { level: lvl, title: plan[0], tasks: plan[1].map(t => ({ name: t[0], sets: t[1] })) };
}
function trainerPlanToday() { return trainerPlanForDay(todayKeyIST()); }
async function trainerPickLevel(level) {
  trainerLevelLocal = level;
  try { localStorage.setItem('gymcell-trainer-level', level); } catch (e) {}
  trainerOpenEx = null;
  if (me()) {
    try {
      const d = await api({ action: 'trainerLevel', level });
      if (d.trainer) S.trainer = d.trainer;
    } catch (e) { show(e.message, false); }
  }
  renderTrainer();
}
async function trainerStartWorkout() {
  if (!trainerIsToday()) return;
  try {
    const d = await api({ action: 'trainerTaskStart', level: trainerLevel() });
    if (d.trainer) S.trainer = d.trainer;
    renderTrainer();
    show('Workout started. All the best!');
  } catch (e) { show(e.message, false); }
}
async function trainerTaskDone(name, done) {
  if (!trainerIsToday()) return;
  const plan = trainerPlanToday();
  try {
    const d = await api({ action: 'trainerTaskDone', level: plan.level, ex: name, done, total: plan.tasks.length });
    if (d.trainer) S.trainer = d.trainer;
    buzzTick();
    renderTrainer();
    const td = trainerData().taskDay;
    if (done && td && td.finishedAt) show('Workout complete. Well done!');
    else if (done) show('Task done. Keep going!');
  } catch (e) { show(e.message, false); }
}
function trainerClock(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
}
function trainerDuration(fromIso, toIso) {
  if (!fromIso || !toIso) return '';
  const mins = Math.max(1, Math.round((new Date(toIso) - new Date(fromIso)) / 60000));
  return mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min';
}

// ---- Animated exercise guide (apna banaya hua figure, video nahi) ----
// Canvas par 3D-jaisa depth wala animated figure exercise ka movement
// dikhata hai. Play/pause hai, loop chalta hai.
function trainerMoveType(name) {
  const n = name.toLowerCase();
  if (/push-?up/.test(n)) return 'pushup';
  if (/bench dips|dips/.test(n)) return 'dips';
  if (/bench press|chest press/.test(n)) return 'bench';
  if (/incline/.test(n)) return 'bench';
  if (/fly/.test(n)) return 'fly';
  if (/pushdown/.test(n)) return 'pushdown';
  if (/overhead.*extension/.test(n)) return 'extension';
  if (/pulldown/.test(n)) return 'pulldown';
  if (/row/.test(n)) return 'row';
  if (/curl/.test(n) && !/leg/.test(n)) return 'curl';
  if (/squat/.test(n)) return 'squat';
  if (/leg press/.test(n)) return 'legpress';
  if (/lunge/.test(n)) return 'lunge';
  if (/leg extension/.test(n)) return 'legext';
  if (/leg curl/.test(n)) return 'legcurl';
  if (/calf/.test(n)) return 'calf';
  if (/shoulder press/.test(n)) return 'shoulder';
  if (/raise/.test(n)) return 'raise';
  if (/plank/.test(n)) return 'plank';
  if (/crunch/.test(n)) return 'crunch';
  if (/deadlift/.test(n)) return 'deadlift';
  if (/walk|cycling|cardio|treadmill/.test(n)) return 'walk';
  if (/stretch/.test(n)) return 'stretch';
  return 'squat';
}
// Pose: head, sho(ulder), elb(ow), hand, hip, knee, foot + prop/bench
const TR_POSES = {
  squat: { a: { head:[160,36], sho:[160,56], elb:[168,84], hand:[170,110], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[146,64], sho:[152,82], elb:[178,86], hand:[204,82], hip:[130,110], knee:[170,126], foot:[164,166] } },
  pushup: { a: { head:[86,74], sho:[104,84], elb:[104,118], hand:[104,166], hip:[178,100], knee:[228,122], foot:[270,148] },
            b: { head:[86,102], sho:[104,112], elb:[80,138], hand:[104,166], hip:[178,118], knee:[228,134], foot:[270,150] } },
  bench: { bench:1, prop:'barbell',
           a: { head:[82,94], sho:[104,98], elb:[104,72], hand:[104,46], hip:[168,102], knee:[198,130], foot:[200,166] },
           b: { head:[82,94], sho:[104,98], elb:[76,86], hand:[104,76], hip:[168,102], knee:[198,130], foot:[200,166] } },
  fly: { bench:1, prop:'dumbbell',
         a: { head:[82,94], sho:[104,98], elb:[106,72], hand:[108,46], hip:[168,102], knee:[198,130], foot:[200,166] },
         b: { head:[82,94], sho:[104,98], elb:[78,80], hand:[58,96], hip:[168,102], knee:[198,130], foot:[200,166] } },
  shoulder: { prop:'dumbbell',
           a: { head:[160,36], sho:[160,56], elb:[184,84], hand:[180,58], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[160,36], sho:[160,56], elb:[174,42], hand:[170,16], hip:[158,100], knee:[160,132], foot:[162,166] } },
  curl: { prop:'dumbbell',
           a: { head:[160,36], sho:[160,56], elb:[166,86], hand:[172,114], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[160,36], sho:[160,56], elb:[166,86], hand:[164,58], hip:[158,100], knee:[160,132], foot:[162,166] } },
  pushdown: { a: { head:[160,36], sho:[160,56], elb:[166,86], hand:[178,102], hip:[158,100], knee:[160,132], foot:[162,166] },
              b: { head:[160,36], sho:[160,56], elb:[166,86], hand:[180,136], hip:[158,100], knee:[160,132], foot:[162,166] } },
  extension: { prop:'dumbbell',
           a: { head:[160,40], sho:[160,58], elb:[150,34], hand:[128,44], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[160,40], sho:[160,58], elb:[154,30], hand:[162,8], hip:[158,100], knee:[160,132], foot:[162,166] } },
  row: { prop:'dumbbell',
           a: { head:[106,62], sho:[126,72], elb:[138,102], hand:[140,132], hip:[190,94], knee:[198,130], foot:[200,166] },
           b: { head:[106,62], sho:[126,72], elb:[170,92], hand:[162,110], hip:[190,94], knee:[198,130], foot:[200,166] } },
  pulldown: { seat:1, cable:1,
           a: { head:[158,52], sho:[158,70], elb:[146,44], hand:[138,18], hip:[158,116], knee:[190,120], foot:[192,166] },
           b: { head:[158,52], sho:[158,70], elb:[144,86], hand:[152,66], hip:[158,116], knee:[190,120], foot:[192,166] } },
  lunge: { a: { head:[160,36], sho:[160,56], elb:[168,84], hand:[170,110], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[152,58], sho:[152,78], elb:[162,104], hand:[164,128], hip:[148,116], knee:[188,130], foot:[200,166] } },
  legpress: { seat:1, plate:1,
           a: { head:[82,80], sho:[102,92], elb:[120,112], hand:[138,124], hip:[140,120], knee:[176,100], foot:[216,90] },
           b: { head:[82,80], sho:[102,92], elb:[120,112], hand:[138,124], hip:[140,120], knee:[190,116], foot:[216,90] } },
  legext: { seat:1,
           a: { head:[142,58], sho:[142,76], elb:[152,100], hand:[168,112], hip:[142,116], knee:[178,118], foot:[180,162] },
           b: { head:[142,58], sho:[142,76], elb:[152,100], hand:[168,112], hip:[142,116], knee:[178,118], foot:[216,116] } },
  legcurl: { seat:1,
           a: { head:[142,58], sho:[142,76], elb:[152,100], hand:[168,112], hip:[142,116], knee:[178,118], foot:[216,116] },
           b: { head:[142,58], sho:[142,76], elb:[152,100], hand:[168,112], hip:[142,116], knee:[178,118], foot:[180,162] } },
  calf: { a: { head:[160,40], sho:[160,60], elb:[168,88], hand:[170,114], hip:[158,104], knee:[160,136], foot:[162,166] },
          b: { head:[160,28], sho:[160,48], elb:[168,76], hand:[170,102], hip:[158,92], knee:[160,124], foot:[166,162] } },
  plank: { a: { head:[86,92], sho:[106,100], elb:[106,164], hand:[134,164], hip:[180,108], knee:[230,126], foot:[270,148] },
           b: { head:[86,96], sho:[106,104], elb:[106,164], hand:[134,164], hip:[180,112], knee:[230,130], foot:[270,150] } },
  crunch: { a: { head:[90,138], sho:[112,142], elb:[100,124], hand:[96,110], hip:[168,146], knee:[196,114], foot:[224,164] },
            b: { head:[106,108], sho:[124,122], elb:[112,104], hand:[104,92], hip:[168,146], knee:[196,114], foot:[224,164] } },
  deadlift: { prop:'barbell',
           a: { head:[160,36], sho:[160,56], elb:[168,84], hand:[172,112], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[102,66], sho:[124,74], elb:[130,106], hand:[134,148], hip:[188,94], knee:[194,130], foot:[196,166] } },
  walk: { a: { head:[160,36], sho:[160,56], elb:[146,82], hand:[138,106], hip:[158,100], knee:[182,128], foot:[202,162] },
          b: { head:[160,38], sho:[160,58], elb:[176,84], hand:[186,108], hip:[158,102], knee:[138,130], foot:[120,162] } },
  stretch: { a: { head:[160,38], sho:[160,58], elb:[172,34], hand:[178,12], hip:[158,100], knee:[160,132], foot:[162,166] },
             b: { head:[128,54], sho:[138,70], elb:[172,52], hand:[206,44], hip:[158,100], knee:[160,132], foot:[162,166] } },
  raise: { prop:'dumbbell',
           a: { head:[160,36], sho:[160,56], elb:[166,86], hand:[172,114], hip:[158,100], knee:[160,132], foot:[162,166] },
           b: { head:[160,36], sho:[160,56], elb:[192,66], hand:[220,58], hip:[158,100], knee:[160,132], foot:[162,166] } },
  dips: { bench:2,
           a: { head:[152,48], sho:[154,66], elb:[140,92], hand:[142,118], hip:[158,108], knee:[188,126], foot:[198,164] },
           b: { head:[152,68], sho:[154,86], elb:[128,98], hand:[142,118], hip:[158,126], knee:[188,140], foot:[198,164] } },
};
let trainerAnim = null; // {canvas, type, playing, raf, t0}
function trainerDrawFigure(ctx, type, phase) {
  const P = TR_POSES[type] || TR_POSES.squat;
  const W = 320, H = 190;
  const raw = Math.min(1, Math.max(0, (phase - 0.08) / 0.84));
  const e = raw * raw * raw * (raw * (raw * 6 - 15) + 10); // smootherstep, dono sire par halka rukna
  const J = {};
  for (const k of ['head', 'sho', 'elb', 'hand', 'hip', 'knee', 'foot'])
    J[k] = [P.a[k][0] + (P.b[k][0] - P.a[k][0]) * e, P.a[k][1] + (P.b[k][1] - P.a[k][1]) * e];
  // Background: gehra gym rang, beech mein halki roshni, farsh.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2a0d16'); bg.addColorStop(0.7, '#170a10'); bg.addColorStop(1, '#0d0609');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(160, 92, 8, 160, 92, 130);
  glow.addColorStop(0, 'rgba(224,165,46,0.28)'); glow.addColorStop(1, 'rgba(224,165,46,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(14, 168); ctx.lineTo(306, 168); ctx.stroke();
  const liftH = Math.max(0, 168 - J.foot[1]);
  ctx.fillStyle = 'rgba(0,0,0,' + Math.max(0.18, 0.5 - liftH * 0.004) + ')';
  ctx.beginPath(); ctx.ellipse(J.hip[0] + 8, 172, Math.max(46, 88 - liftH * 0.35), 7, 0, 0, Math.PI * 2); ctx.fill();
  if (P.bench === 1) { // letne wali bench
    ctx.fillStyle = '#3d2430'; ctx.fillRect(58, 106, 128, 10);
    ctx.fillRect(70, 116, 8, 50); ctx.fillRect(164, 116, 8, 50);
  } else if (P.bench === 2) { // dips bench peeche
    ctx.fillStyle = '#3d2430'; ctx.fillRect(104, 112, 76, 10);
    ctx.fillRect(112, 122, 8, 44); ctx.fillRect(162, 122, 8, 44);
  }
  if (P.seat) {
    ctx.fillStyle = '#3d2430'; ctx.fillRect(118, 120, 58, 10);
    ctx.fillRect(126, 130, 8, 36); ctx.fillRect(160, 130, 8, 36);
    if (type === 'legpress') { ctx.fillRect(74, 74, 10, 52); }
  }
  if (P.plate) {
    ctx.fillStyle = '#57404c'; ctx.fillRect(226, 52, 12, 84);
    ctx.fillStyle = '#e0a52e'; ctx.fillRect(226, 52, 12, 5);
  }
  if (P.cable) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(J.hand[0], 0); ctx.lineTo(J.hand[0], J.hand[1]); ctx.stroke();
    ctx.fillStyle = '#57404c'; ctx.fillRect(96, 0, 128, 8);
  }
  const limb = (pts, width, style) => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < pts.length - 1; i++) {
      const w1 = width * (1 - i * 0.22), w2 = width * (1 - (i + 1) * 0.22);
      const steps = 7;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        ctx.strokeStyle = style;
        ctx.lineWidth = w1 + (w2 - w1) * t0;
        ctx.beginPath();
        ctx.moveTo(pts[i][0] + (pts[i+1][0] - pts[i][0]) * t0, pts[i][1] + (pts[i+1][1] - pts[i][1]) * t0);
        ctx.lineTo(pts[i][0] + (pts[i+1][0] - pts[i][0]) * t1, pts[i][1] + (pts[i+1][1] - pts[i][1]) * t1);
        ctx.stroke();
      }
      // Upar ki roshni wali patli line — muscle par chamak
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = Math.max(2, w1 * 0.28);
      ctx.beginPath();
      ctx.moveTo(pts[i][0] - w1 * 0.16, pts[i][1] - w1 * 0.16);
      ctx.lineTo(pts[i+1][0] - w2 * 0.16, pts[i+1][1] - w2 * 0.16);
      ctx.stroke();
    }
    // Jod (joint) gol
    ctx.fillStyle = style;
    for (const pt of pts) { ctx.beginPath(); ctx.arc(pt[0], pt[1], width * 0.34, 0, Math.PI * 2); ctx.fill(); }
  };
  const off = p => [p[0] + 8, p[1] - 2]; // peeche wala haath-pair (depth)
  // Peeche ke ang halke, aage ke saaf — isse 3D jaisi gehrai dikhti hai.
  limb([off(J.hip), off(J.knee), off(J.foot)], 11, 'rgba(201,138,44,0.45)');
  limb([off(J.sho), off(J.elb), off(J.hand)], 10, 'rgba(201,138,44,0.45)');
  limb([J.knee, J.foot], 11.5, '#e8b08a');
  limb([J.hip, J.knee], 15, '#23232e'); // shorts wali jaangh
  const torso = ctx.createLinearGradient(J.sho[0], J.sho[1], J.hip[0], J.hip[1]);
  torso.addColorStop(0, '#e11d2e'); torso.addColorStop(1, '#7a1020');
  limb([J.sho, J.hip], 19, torso);
  limb([J.sho, J.elb, J.hand], 12, '#e8b08a');
  // Juta
  ctx.fillStyle = '#e11d2e';
  ctx.beginPath(); ctx.ellipse(J.foot[0] + 5, J.foot[1] + 3, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(J.foot[0] - 6, J.foot[1] + 6, 22, 2.5);
  // Gardan + sir
  limb([[J.sho[0], J.sho[1] - 2], [J.head[0], J.head[1] + 8]], 9, '#e8b08a');
  const headG = ctx.createRadialGradient(J.head[0] - 4, J.head[1] - 5, 3, J.head[0], J.head[1], 14);
  headG.addColorStop(0, '#f4c9a4'); headG.addColorStop(1, '#d99a6c');
  ctx.fillStyle = headG;
  ctx.beginPath(); ctx.arc(J.head[0], J.head[1], 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1a12';
  ctx.beginPath(); ctx.arc(J.head[0], J.head[1] - 3, 13, Math.PI * 1.02, Math.PI * 2.02); ctx.fill();
  // Wazan (dumbbell / barbell)
  if (P.prop === 'dumbbell') {
    const [x, y] = J.hand;
    ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.lineTo(x + 13, y); ctx.stroke();
    ctx.fillStyle = '#2e2e38';
    ctx.fillRect(x - 17, y - 10, 7, 20); ctx.fillRect(x + 10, y - 10, 7, 20);
    ctx.fillStyle = '#e0a52e';
    ctx.fillRect(x - 17, y - 10, 7, 3); ctx.fillRect(x + 10, y - 10, 7, 3);
  } else if (P.prop === 'barbell') {
    const [x, y] = J.hand;
    ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 52, y); ctx.lineTo(x + 52, y); ctx.stroke();
    ctx.fillStyle = '#2e2e38';
    ctx.fillRect(x - 62, y - 20, 11, 40); ctx.fillRect(x + 51, y - 20, 11, 40);
    ctx.fillStyle = '#e11d2e';
    ctx.fillRect(x - 62, y - 20, 11, 5); ctx.fillRect(x + 51, y - 20, 11, 5);
  }
}
function trainerStartAnim(canvas, type) {
  trainerStopAnim();
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  trainerAnim = { canvas, type, playing: !reduced, t0: performance.now() };
  const frame = now => {
    if (!trainerAnim || trainerAnim.canvas !== canvas || !document.body.contains(canvas)) return;
    const period = type === 'walk' ? 1200 : type === 'plank' ? 3000 : 2400;
    const phase = trainerAnim.playing ? ((now - trainerAnim.t0) % period) / period : 0.25;
    const tri = phase < 0.5 ? phase * 2 : 2 - phase * 2;
    trainerDrawFigure(ctx, type, tri);
    trainerAnim.raf = requestAnimationFrame(frame);
  };
  trainerAnim.raf = requestAnimationFrame(frame);
  const btn = document.getElementById('trAnimBtn');
  if (btn) btn.textContent = trainerAnim.playing ? 'Pause' : 'Play';
}
function trainerStopAnim() {
  if (trainerAnim && trainerAnim.raf) cancelAnimationFrame(trainerAnim.raf);
  trainerAnim = null;
}
function trainerToggleAnim() {
  if (!trainerAnim) return;
  trainerAnim.playing = !trainerAnim.playing;
  trainerAnim.t0 = performance.now();
  const btn = document.getElementById('trAnimBtn');
  if (btn) btn.textContent = trainerAnim.playing ? 'Pause' : 'Play';
}

function renderTrainer() {
  const box = $('trainerBox');
  if (!box || !S) return;
  // Typing ke beech 25s refresh form na udaye.
  const ae = document.activeElement;
  if (ae && box.contains(ae) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
  const today = todayKeyIST();
  const selected = trainerSelectedDay || today;
  const isToday = selected === today;
  const plan = trainerPlanForDay(selected);
  const previousVideo = document.getElementById('trVideo');
  const videoState = previousVideo ? { slug: previousVideo.dataset.exercise, time: previousVideo.currentTime, paused: previousVideo.paused, rate: previousVideo.playbackRate } : null;
  const day = { title: plan.title, exercises: plan.tasks.map(t => t.name + ' — ' + t.sets) };
  const taskDay = (d => d && d.level === plan.level ? d : null)(trainerData().taskDay);
  const doneMap = (isToday && taskDay && taskDay.done) || {};
  const doneCount = plan.tasks.filter(t => doneMap[t.name]).length;
  const allDone = plan.tasks.length > 0 && doneCount >= plan.tasks.length;
  const dayName = (WO_DAYS.find(d => d[0] === selected) || [])[1] || '';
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
  <div class="tr-hero">
    <div><span class="tr-kicker">GYM CELL</span><h3>Train with confidence</h3><p>Weekly training · 3D exercise guides</p></div>
    <img class="tr-hero-art" src="trainer-videos/trainer-poster.jpg?v=1" alt="3D training mannequin demonstrating a dumbbell curl" width="320" height="180">
  </div>
  <div class="card tr-plan">
    <div class="tr-levels" role="group" aria-label="Training level">
      ${TRAINER_LEVELS.map(([k, label]) => `<button class="tr-level ${plan.level === k ? 'on' : ''}" aria-pressed="${plan.level === k}" onclick="trainerPickLevel('${k}')">${label}</button>`).join('')}
    </div>
    <div class="tr-week" role="group" aria-label="Day of week">
      ${TRAINER_DAYS.map(([k,label],i) => `<button class="tr-day ${selected === k ? 'on' : ''}" aria-pressed="${selected === k}" onclick="trainerPickDay('${k}')"><span>${label}</span><b>${i+1}</b>${k===today ? '<i aria-label="Today"></i>' : ''}</button>`).join('')}
    </div>
    <div class="tr-head">
      <span class="tr-head-text">
        <span class="wo-day">${esc(dayName)} • ${isToday ? "Today's workout" : 'Preview'}</span>
        <span class="wo-title">${esc(day.title)}</span>
        <span class="tr-progress-text">${isToday ? doneCount+'/'+plan.tasks.length+' tasks done' : plan.tasks.length+' exercises'}</span>
      </span>
    </div>
    ${isToday ? `<div class="tr-bar"><span style="width:${plan.tasks.length ? Math.round(doneCount / plan.tasks.length * 100) : 0}%"></span></div>` : '<p class="tr-preview-note">Preview only. Workout logging is available on the current day.</p>'}
    ${isToday ? (logged ? (allDone
      ? `<p class="tr-complete">Workout complete${taskDay && taskDay.finishedAt ? ' at ' + esc(trainerClock(taskDay.finishedAt)) : ''}${taskDay && taskDay.startedAt && taskDay.finishedAt ? ' • Total time ' + esc(trainerDuration(taskDay.startedAt, taskDay.finishedAt)) : ''}</p>`
      : taskDay && taskDay.startedAt
        ? `<p class="muted tr-started">Started at ${esc(trainerClock(taskDay.startedAt))} — tap Done as you finish each task.</p>`
        : `<button class="btn small tr-start" onclick="trainerStartWorkout()">Start workout</button>`)
    : '<p class="muted tr-started">Login from the Profile tab to mark tasks Done with timing.</p>') : ''}
    ${(day.exercises || []).map((ex, i) => {
      const parts = String(ex).split('—');
      const name = parts[0].trim();
      const setsText = parts.slice(1).join('—').trim();
      const g = trainerGuide(name);
      const last = trainerLastSet(name);
      const doneToday = isToday ? todaySets.filter(x => x.ex === name).length : 0;
      const open = trainerOpenEx === name;
      return `<div class="tr-ex">
        <button class="tr-ex-head" onclick="trainerToggleGuide('${esc(name).replace(/'/g, "\\'")}')" aria-expanded="${open}">
          <span class="tr-ex-thumb" aria-hidden="true">${trainerVideoSlug(name) ? '▶' : i+1}</span>
          <span class="tr-ex-name">${esc(name)}<small>${esc(g.muscle)}${setsText ? ' • ' + esc(setsText) : ''}${doneToday ? ' • ' + doneToday + ' set' + (doneToday > 1 ? 's' : '') + ' done today' : ''}</small></span>
          <span class="tr-chev">${open ? '−' : '+'}</span>
        </button>
        ${logged && isToday ? (doneMap[name]
          ? `<div class="tr-done-row"><span class="tr-done-tick">✓ Done at ${esc(trainerClock(doneMap[name]))}</span><button class="tr-undo" onclick="trainerTaskDone('${esc(name).replace(/'/g, "\'")}', false)">Undo</button></div>`
          : `<div class="tr-done-row"><button class="btn small tr-done-btn" onclick="trainerTaskDone('${esc(name).replace(/'/g, "\'")}', true)">Done</button></div>`) : ''}
        ${open ? `<div class="tr-guide">
          ${trainerVideoMarkup(name)}
          <p><b>Muscle:</b> ${esc(g.muscle)}</p>
          <p><b>How to do it:</b> ${esc(g.how)}</p>
          <p class="tr-breathing">Breathe normally; exhale during the effort and inhale on the return.</p>
          <p class="tr-form-note">Practice slowly with light resistance. Stop if you feel sharp pain; ask the gym trainer to check your form.</p>
          ${last ? `<p class="muted">Last time: ${esc(last.weight)} kg × ${esc(last.reps)} reps (${esc(last.date)})</p>` : ''}
          ${logged && isToday ? `<div class="tr-set-row">
            <input id="trW" inputmode="decimal" placeholder="Weight (kg)" value="${last ? esc(last.weight) : ''}">
            <input id="trR" inputmode="numeric" placeholder="Reps" value="${last ? esc(last.reps) : ''}">
            <button class="btn small" onclick="trainerSaveSet('${esc(name).replace(/'/g, "\\'")}')">Save set</button>
          </div>` : !logged ? '<p class="muted">Login from the Profile tab to write your sets and see your progress.</p>' : ''}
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
  const currentVideo = document.getElementById('trVideo');
  trainerStopAnim();
  if (currentVideo && videoState && currentVideo.dataset.exercise === videoState.slug) {
    const restore = () => {
      try { currentVideo.currentTime = Math.min(videoState.time, currentVideo.duration || videoState.time); } catch (e) {}
      trainerVideoSpeed(videoState.rate);
      if (!videoState.paused) currentVideo.play().catch(() => {});
    };
    if (currentVideo.readyState) restore(); else currentVideo.addEventListener('loadedmetadata', restore, {once:true});
  }
  if (trainerOpenEx) {
    const cv = document.getElementById('trAnimCanvas');
    if (cv) trainerStartAnim(cv, trainerMoveType(trainerOpenEx));
  } else trainerStopAnim();
}
function trainerToggleGuide(name) {
  trainerOpenEx = trainerOpenEx === name ? null : name;
  renderTrainer();
}
async function trainerSaveSet(name) {
  if (!trainerIsToday()) return;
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

