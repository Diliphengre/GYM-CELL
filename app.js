
let S=null,selected=null,authToken='';
const IS_GYMCELL_APP=/GymCellApp/i.test(navigator.userAgent);
try{authToken=localStorage.getItem('gymcell-token')||''}catch(e){}
function persistAuthToken(){
 try{
  // Web/PWA: HttpOnly cookie yaad rakhta hai, token JS storage mein nahi.
  // Android WebView mein cookie kabhi persist nahi hota tha, isliye app
  // ke andar token local rakho taki login refresh/reopen par na gire.
  if(IS_GYMCELL_APP&&authToken)localStorage.setItem('gymcell-token',authToken);
  else localStorage.removeItem('gymcell-token');
 }catch(e){}
}
let adminData=null,editMaintId=null,editEquipId=null,pendingNoticeImage='',pendingNoticePdf=null,pendingComplaintImage='';
let workoutDay=null,adminWorkoutDay=null,myStreakId=null,pendingGalleryImage='';
let lastMainTab='profile',chatThreadId=null;
let adminPin='',adminToken='',pinEntry='',pinAttempts=0,pinLockUntil=0,pinLockTimer=null,adminIdleTimer=null,adminUnlocked=false,adminName='';
const photoImages={},photoLoading={};
let likedPhotos=[];try{likedPhotos=JSON.parse(localStorage.getItem('gymcell-photo-likes')||'[]')}catch(e){}
try{myStreakId=localStorage.getItem('gymcell-my-streak')||null}catch(e){}
const byId=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// ---- Audit hardening helpers (2027-01-01) ----
// Dynamic image sources are allow-listed before they reach the DOM:
// raster data: URLs only (no SVG/scriptable types), same-origin blob:
// URLs, our own /api/state image endpoints, and plain static filenames.
const SAFE_DATA_IMAGE_RE=/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
function safeImageSrc(v){
 const s=String(v||'').trim();
 if(SAFE_DATA_IMAGE_RE.test(s))return s;
 if(/^blob:https?:\/\/[^\s"'<>]+$/.test(s))return s;
 if(/^\/api\/state\?(?:noticeImg|maintImg|pic|pdf)=[A-Za-z0-9._%~-]+(?:&v=[A-Za-z0-9._%~-]*)?$/.test(s))return s;
 if(/^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpg|jpeg|png|webp|gif)(?:\?v=\d+)?$/i.test(s))return s;
 return '';
}
const safeImgAttr=v=>esc(safeImageSrc(v));
function setSafeImgSrc(img,v){const s=safeImageSrc(v);if(!img||!s)return false;img.src=s;return true}
function safeWhatsAppUrl(v){
 try{const u=new URL(String(v||''));
  if(u.protocol==='https:'&&(u.hostname==='chat.whatsapp.com'||u.hostname==='wa.me'))return u.href;
 }catch(e){}
 return '';
}
function clientId(prefix){
 try{if(crypto.randomUUID)return (prefix||'')+crypto.randomUUID()}catch(e){}
 const b=new Uint8Array(16);crypto.getRandomValues(b);
 return (prefix||'')+[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
}
// CSRF: if the backend sets a readable CSRF cookie (double-submit),
// echo it back as a header. Harmless when no such cookie exists.
function csrfHeaders(){
 try{
  for(const part of document.cookie.split(';')){
   const i=part.indexOf('=');if(i<0)continue;
   const name=part.slice(0,i).trim();
   if(['gymcell_csrf','gymcell-csrf','csrfToken','XSRF-TOKEN','_csrf'].includes(name)){
    const val=decodeURIComponent(part.slice(i+1).trim());
    if(val)return {'X-CSRF-Token':val};
   }
  }
 }catch(e){}
 return {};
}
// fetch with a hard timeout so a hung request cannot wedge the UI.
async function fetchWithTimeout(url,opts={},ms=20000){
 const ctl=('AbortController' in window)?new AbortController():null;
 const timer=ctl?setTimeout(()=>ctl.abort(),ms):null;
 try{return await fetch(url,{credentials:'same-origin',...opts,...(ctl?{signal:ctl.signal}:{})})}
 finally{if(timer)clearTimeout(timer)}
}

// Mobile boxes: +91 is fixed inside the box, member types only the
// 10-digit number (Dilip, 2026-12-30). Paste of +91/0 number is cleaned.
const phoneDigits=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>10&&d.startsWith('91'))d=d.slice(2);if(d.length===11&&d.startsWith('0'))d=d.slice(1);return d.slice(0,10)};
const phoneError=(v,optional=false)=>{const d=phoneDigits(v);if(!d)return optional?'':'Enter your 10-digit mobile number.';if(d.length!==10)return 'Enter your 10-digit mobile number after +91.';if(!/^[6-9]/.test(d))return 'Mobile number must start with 6, 7, 8 or 9. Please check your number.';return ''};
document.addEventListener('input',e=>{const el=e.target;if(el&&el.classList&&el.classList.contains('phone-input')){const d=phoneDigits(el.value);if(el.value!==d)el.value=d}});
// Haptic feedback: short and sweet; silent where unsupported (iPhone
// browsers do not allow website vibration) and with reduced motion.
function buzz(pattern){
 try{
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(navigator.vibrate)navigator.vibrate(pattern);
 }catch(e){}
}
const buzzOk=()=>buzz([20,40,20]);
const buzzErr=()=>buzz([70,40,70]);
const buzzTick=()=>buzz(8);
// Floating notification (toast): appears on the same screen at the top,
// no scrolling needed; auto-hides, has a close button, new replaces old.
let toastTimer=null;
function toastMsg(t,ok=true){
 let toast=byId('toast');
 if(!toast){toast=document.createElement('div');toast.id='toast';toast.setAttribute('role','status');
  toast.innerHTML='<span id="toastText"></span><button id="toastClose" aria-label="Close notification">✕</button>';
  document.body.appendChild(toast);
  toast.querySelector('#toastClose').onclick=()=>{toast.classList.remove('show');clearTimeout(toastTimer)};}
 toast.querySelector('#toastText').textContent=t;
 toast.className='toast '+(ok?'ok':'err');
 requestAnimationFrame(()=>toast.classList.add('show'));
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>toast.classList.remove('show'),4500);
 if(ok)buzzOk();else buzzErr();
}
// Single active session (Dilip, 2026-12-31): dusre device par login hone
// se ye device server par logout ho jata hai. Agli refresh/action par
// server sessionRevoked bhejta hai — yahan saved login saaf karke saaf
// message dikhta hai. Chat ki private key phone par hi rehti hai (manual
// logout jaisi), sirf screen/memory ki private state saaf hoti hai.
let sessionRevokedHandling=false;
function sessionRevokedMessage(){
 try{if(localStorage.getItem('gymcell-lang')==='hi')
  return 'आप लॉग आउट हो गए हैं क्योंकि आपका अकाउंट किसी दूसरे डिवाइस पर लॉग इन किया गया है।'}catch(e){}
 return 'You were logged out because your account was logged in on another device.';
}
function handleSessionRevoked(anonState,showMessage=true){
 if(!authToken||sessionRevokedHandling)return;
 sessionRevokedHandling=true;
 authToken='';selected=null;profileFormDirty=false;
 try{localStorage.removeItem('gymcell-token')}catch(e){}
 try{closeChatThread()}catch(e){}
 if(window.clearChatSessionState)try{clearChatSessionState()}catch(e){}
 for(const k of Object.keys(photoImages))delete photoImages[k];
 if(anonState&&anonState.members)S=anonState;
 if(S){S.me=null;render()}
 if(byId('profile'))showSection('profile');
 if(showMessage)toastMsg(sessionRevokedMessage(),false);
 if(!anonState){api().then(fresh=>{if(fresh&&fresh.members){S=fresh;render()}}).catch(()=>{})}
 setTimeout(()=>{sessionRevokedHandling=false},1500);
}
async function api(body){
 const retryable=!body||['noticeAdd','noticeEdit','noticeDelete','myCertificate','trainerTaskDone','trainerTaskStart','trainerLevel','trainerBodySave'].includes(body.action);
 for(let attempt=0;attempt<4;attempt++){
  try{
   const big=body&&(body.image||body.screenshot||body.pdf);
   const r=await fetchWithTimeout('/api/state',{method:body?'POST':'GET',cache:'no-store',
    headers:{'Content-Type':'application/json',...csrfHeaders(),...(authToken?{Authorization:'Bearer '+authToken}:{})},
    body:body?JSON.stringify({...(authToken&&!body.token?{token:authToken}:{}),...body}):undefined},big?45000:20000);
   const d=await r.json().catch(()=>({}));
   if(d&&d.sessionRevoked&&(!body||body.action!=='login')){
    if(r.ok){handleSessionRevoked(d);return d}
    handleSessionRevoked(null,false);
    throw new Error(sessionRevokedMessage());
   }
   // Login token memory mein rakho: sirf CSRF cookie dikhne par token
   // saaf karne se kuch WebView/browser mein agli request anon ho jati
   // thi aur login "not right" lagta tha. Web par storage phir bhi saaf.
   if(r.ok&&authToken&&document.cookie.split(';').some(x=>x.trim().startsWith('gymcell_csrf=')))persistAuthToken();
   if(!r.ok){
    // Kabhi-kabhi wala server error: padhne wale kaam ek baar khud dobara
    // try ho jayein (certificate download isi se rukta tha).
    if(r.status===409&&d.code==='STATE_CONFLICT'&&attempt<3){await new Promise(res=>setTimeout(res,350*(attempt+1)));continue}
    if(retryable&&attempt===0&&r.status>=500){await new Promise(res=>setTimeout(res,900));continue}
    throw new Error(d.error||'Something went wrong. Please try again.');
   }
   return d;
  }catch(e){
   const network=e instanceof TypeError||(e&&e.name==='AbortError');
   if(network&&retryable&&attempt===0){await new Promise(res=>setTimeout(res,900));continue}
   if(network)throw new Error(body&&['noticeAdd','noticeEdit'].includes(body.action)
    ?'Network problem — the request could not reach the server. Please check your internet and try again. If a notice already appears in the list, do not post it again.'
    :'Network problem — please check your internet and tap again.');
   throw e;
  }
 }
}
const fmt=t=>t?new Date(t).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
const openVisit=id=>S.visits.find(v=>v.memberId===id&&!v.outAt);
const batchTag=b=>b?`<span class="tag">Batch ${esc(b)}</span>`:'<span class="tag">No batch</span>';
const batchOptions=cur=>{const batches=[...new Set(S.members.map(m=>m.batch).filter(Boolean))].sort();const noBatch=S.members.some(m=>!m.batch);return '<option value="">All batches</option>'+batches.map(b=>`<option ${b===cur?'selected':''}>${esc(b)}</option>`).join('')+(noBatch?`<option value="__none__" ${cur==='__none__'?'selected':''}>No batch</option>`:'')};
const batchMatch=(m,val)=>!val||(val==='__none__'?!m.batch:m.batch===val);
// Streak badges: highest badge earned is shown (Snapchat-style 🔥 number + badge)
const BADGES=[[100,'👑 100-Day Legend'],[60,'💎 60-Day Diamond'],[30,'🏆 30-Day Champion'],[15,'⭐ 15-Day Star'],[7,'🔥 7-Day Streak'],[3,'✨ 3-Day Streak']];
const badgeFor=streak=>{const b=BADGES.find(x=>streak>=x[0]);return b?b[1]:''};
const streakOfMember=id=>((S.memberStats||{})[id]||{}).streak||0;
// Jalti hui animated flame (Dilip, 2026-12-30): narangi-peeli-safed
// aag, hilti-jalti animation + glow. Apni banayi SVG hai.
const flameSvg=(cls='')=>`<svg class="flame-svg ${cls}" viewBox="0 0 24 30" aria-hidden="true"><path class="fl-out" d="M12 1c1.2 4.8 6.5 7.6 6.5 13.4A6.5 6.5 0 0 1 5.5 14.4C5.5 10.9 7.4 8.6 8.7 6.2c.5 1.5 1.3 2.6 2.5 3.4C10.7 6.6 11 3.6 12 1z"/><path class="fl-mid" d="M12 8.2c.8 3 4 4.9 4 8.3a4 4 0 0 1-8 0c0-2.2 1.2-3.7 2-5.2.3.9.8 1.6 1.5 2.1-.3-1.8-.1-3.5.5-5.2z"/><path class="fl-in" d="M12 15.2c.5 1.6 2 2.5 2 4.2a2 2 0 0 1-4 0c0-1.2.7-2 1.1-2.8.2.5.4.9.8 1.2-.1-.9 0-1.8.1-2.6z"/></svg>`;
function streakTag(id){const st=streakOfMember(id);if(!st)return '';
 const badge=badgeFor(st);
 return `<span class="tag streak">${st} ${flameSvg('flame-sm')}</span>`+(badge?`<span class="tag badge">${badge}</span>`:'')}
// Today's Workout helpers (IST day)
const WO_DAYS=[['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']];
const todayKeyIST=()=>{const wd=new Date().toLocaleDateString('en-US',{timeZone:'Asia/Kolkata',weekday:'short'});
 return {Mon:'mon',Tue:'tue',Wed:'wed',Thu:'thu',Fri:'fri',Sat:'sat',Sun:'sun'}[wd]||'mon'};
function renderWorkout(){
 const plan=S.workout||{};const today=todayKeyIST();
 if(!workoutDay)workoutDay=today;
 const day=plan[workoutDay]||{title:'Workout',exercises:[]};
 const dayName=(WO_DAYS.find(d=>d[0]===workoutDay)||[])[1]||'';
 byId('workoutBox').innerHTML=`
 <div class="day-chips">${WO_DAYS.map(([k,name])=>`<button class="day-chip ${k===workoutDay?'on':''}" onclick="pickWorkoutDay('${k}')">${name.slice(0,3)}${k===today?'<span class="today-dot">TODAY</span>':''}</button>`).join('')}</div>
 <div class="card">
 <div class="wo-day">${esc(dayName)}${workoutDay===today?' • Today\'s workout':''}</div>
 <div class="wo-title">${esc(day.title)}</div>
 <p class="muted">🔥 Warm up first: 5 minutes of light walking/cycling + stretching, then start.</p>
 ${(day.exercises||[]).map((ex,i)=>{const parts=String(ex).split('—');const name=parts[0].trim();const sets=parts.slice(1).join('—').trim();
  return `<div class="ex-row"><div class="ex-num">${i+1}</div><div class="ex-main">${esc(name)}</div>${sets?`<div class="ex-sets">${esc(sets)}</div>`:''}</div>`}).join('')}
 <div class="wo-note">⚠️ Safety: keep your form correct and choose a weight you can handle. Stop if anything hurts and tell the IC Gym Cell. Rest 60–90 seconds between sets and keep drinking water.</div>
 </div>
 <p class="muted">Tap a day above to see the full week plan. Today's workout opens automatically.</p>`;
}
function pickWorkoutDay(k){workoutDay=k;renderWorkout()}
// Dashboard page (Dilip, 2026-12-30): streak flame card, aaj ka
// workout card aur pinned notice — asal data se, koi naya data nahi.
function renderDashboard(){
 const flame=byId('dashFlame');if(!flame)return;
 const st=me()?((S.memberStats||{})[S.me.id]||{}):{};
 const streak=st.streak||0;
 flame.className='dash-flame'+(streak?'':' f0');flame.innerHTML=flameSvg('flame-lg');
 byId('dashStreakNum').textContent=me()?(streak+' '+(streak===1?'day':'days')):'–';
 byId('dashStreakSub').textContent=!me()?'Login to see your streak'
  :(st.todayDone?'Streak safe 🔥 Today\'s attendance is marked!'
   :(streak>0?'Come today and save your streak!':'Mark your attendance today and start a new streak 🔥'));
 const day=(S.workout||{})[todayKeyIST()]||{title:'Today\'s Workout',exercises:[]};
 byId('dashWorkoutTitle').textContent=day.title||'Today\'s Workout';
 byId('dashWorkoutSub').textContent=(day.exercises||[]).slice(0,4).map(ex=>String(ex).split('—')[0].trim()).join(' • ');
 const pinned=(S.notices||[]).find(n=>n.pinned);
 byId('dashNotice').innerHTML=pinned?`<div class="card pinned-notice"><span class="pin-badge">📌 Pinned</span><b>${esc(pinned.title)}</b><p>${esc(pinned.message)}</p><span class="muted">Posted by ${esc(pinned.postedBy||pinned.by)} • ${fmt(pinned.createdAt)}</span></div>`:'';
}

// My Streak card (Snapchat-style): big flame, week circles, next-badge progress
function renderMyStreak(){
 const box=byId('myStreak');if(!box)return;
 if(!S.members.length){box.innerHTML='';return}
 if(me())myStreakId=S.me.id;
 if(!myStreakId||!S.members.some(m=>m.id===myStreakId))myStreakId=S.members[0].id;
 const m=S.members.find(x=>x.id===myStreakId);
 const st=(S.memberStats||{})[m.id]||{streak:0,bestStreak:0,week:[],todayIndex:0,todayDone:false};
 const streak=st.streak||0,badge=badgeFor(streak);
 const flameCls=streak>=30?'f4':streak>=15?'f3':streak>=7?'f2':streak>=1?'f1':'f0';
 const next=BADGES.map(b=>b[0]).filter(n=>n>streak).sort((a,b)=>a-b)[0];
 const prev=[0,...BADGES.map(b=>b[0])].filter(n=>n<=streak).sort((a,b)=>b-a)[0]||0;
 const pct=next?Math.min(100,Math.round((streak-prev)/(next-prev)*100)):100;
 const status=st.todayDone
  ?'<div class="ms-status safe">Streak safe 🔥 Today\'s attendance is marked!</div>'
  :(streak>0?'<div class="ms-status risk">⏳ Come today and save your streak! If you miss today, your streak will break.</div>'
            :'<div class="ms-status">Mark your attendance today and start a new streak 🔥</div>');
 box.innerHTML=`<div class="card mystreak"><b>🔥 My Streak</b>
 <div class="muted">${esc(m.name)}</div>
 <div style="margin-top:12px"><span class="ms-flame ${flameCls}">${flameSvg('flame-lg')}</span></div>
 <div class="ms-num">${streak} ${streak===1?'day':'days'}</div>
 ${badge?`<span class="tag badge" style="font-size:13px">${badge}</span>`:''}
 <div class="ms-week">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>{
   const done=(st.week||[])[i];const isToday=i===st.todayIndex;
   const cls=done?'done':(isToday?'today':(i>st.todayIndex?'future':''));
   return `<div class="ms-day"><div class="ms-dot ${cls}">${done?'✓':(isToday?'!':'')}</div>${d}</div>`}).join('')}
 </div>
 <span class="muted">This week — ✓ means you came to the gym that day</span>
 ${status}
 <div style="text-align:left;margin-top:14px"><span class="muted">${next?`Next badge: <b>${next}-Day</b> — only <b>${next-streak} ${next-streak===1?'day':'days'}</b> to go!`:'You have earned the highest badge 👑'}</span>
 <div class="ms-bar"><i style="width:${pct}%"></i></div>
 <span class="muted">Best streak: <b>${st.bestStreak||0} ${flameSvg('flame-sm')}</b> • Total visit days: <b>${st.days||0}</b></span></div>
 </div>`;
}
function pickMyStreak(id){myStreakId=id;try{localStorage.setItem('gymcell-my-streak',id)}catch(e){}renderMyStreak()}
function renderStreakChampions(){
 const list=S.streakChampions||[];
 byId('streakChampions').innerHTML=`<div class="card"><b>🔥 Streak Champions</b>
 <br><span class="muted">Longest current streak — come every day and keep the flame burning!</span>
 ${list.length?list.map((x,i)=>`<div class="lb-row"><div class="lb-rank ${i<3?'r'+(i+1):''}">${i+1}</div>
  <div class="lb-main"><b>${esc(x.name)}</b><br>${batchTag(x.batch)}<span class="tag">${esc(x.shift)} shift</span>${badgeFor(x.streak)?`<span class="tag badge">${badgeFor(x.streak)}</span>`:''}</div>
  <div class="lb-days" style="font-size:19px">${esc(x.streak)} ${flameSvg('flame-sm')}<span>${x.streak===1?'day':'days'} streak</span></div></div>`).join('')
 :'<p class="muted">No streaks yet. Mark your attendance today and become the first Streak Champion! 🔥</p>'}
 </div>`;
}
// Life effect: stat number pops when its value changes (incl. auto-refresh)
function setStat(id,val){const el=byId(id),v=String(val);if(el.textContent!==v){el.textContent=v;el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')}}
function memberCard(m,clickable){const o=openVisit(m.id);return `<div class="card ${selected===m.id?'sel':''}" ${clickable?`onclick="selectMember('${m.id}')" style="cursor:pointer"`:''}>
${avatarHtml(m,'member-ava')}<b>${esc(m.name)}</b> ${o?'<span class="tag" style="background:#dff3e6;color:#0b5c30">IN since '+fmt(o.inAt)+'</span>':''}<br>
${batchTag(m.batch)}<span class="tag">${esc(m.shift)} shift</span>${m.designation?`<span class="tag">${esc(m.designation)}</span>`:''}${streakTag(m.id)}
${clickable?`<div class="qr" id="qr-${m.id}"></div><p class="muted" style="text-align:center">Your QR — scan to open the app with your name selected</p>`:''}</div>`}
let qrLibPromise=null;
function ensureQrLib(){if(window.QRCode)return Promise.resolve(true);if(qrLibPromise)return qrLibPromise;
 qrLibPromise=new Promise(resolve=>{const sc=document.createElement('script');
 sc.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
 sc.integrity='sha384-3zSEDfvllQohrq0PHL1fOXJuC/jSOO34H46t6UQfobFOmxE5BpjjaIJY5F2/bMnU';sc.crossOrigin='anonymous';sc.referrerPolicy='no-referrer';
 sc.onload=()=>resolve(!!window.QRCode);sc.onerror=()=>{qrLibPromise=null;resolve(false)};document.head.appendChild(sc)});return qrLibPromise}
function drawQr(id,text,size=150){const el=byId(id);if(!el||el.dataset.done)return;
 if(!window.QRCode){ensureQrLib().then(ok=>{if(ok)drawQr(id,text,size)});return}
 el.dataset.done=1;new QRCode(el,{text,width:size,height:size})}
// Stylish GYM CELL QR (Dilip, 2026-12-31): member QRs same theme as app/UPI
// QR — round dots, rounded finder corners, maroon-red-gold gradient, white
// card, NO centre logo. Rendered once per member URL and cached as data URL
// so long member lists stay fast.
const fancyQrCache=new Map();
function drawFancyQr(id,text,css=168){
 const el=byId(id);if(!el||el.dataset.done)return;
 if(!window.QRCode){ensureQrLib().then(ok=>{if(ok)drawFancyQr(id,text,css)});return}
 el.dataset.done=1;
 const cached=fancyQrCache.get(text);
 if(cached){const img=document.createElement('img');if(!setSafeImgSrc(img,cached))return;img.className='fancy-qr-img';img.alt='Member QR code';el.appendChild(img);return}
 let qr;
 try{
  const tmp=document.createElement('div');tmp.style.display='none';document.body.appendChild(tmp);
  const made=new QRCode(tmp,{text,width:10,height:10,correctLevel:QRCode.CorrectLevel.Q});
  qr=made&&made._oQRCode;tmp.remove();
 }catch(e){qr=null}
 if(!qr||!qr.getModuleCount){el.dataset.done='';drawQr(id,text,css);return}
 const n=qr.getModuleCount(),quiet=3,total=n+quiet*2,scale=3,size=css*scale,cell=size/total;
 const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;canvas.className='fancy-qr-img';
 canvas.setAttribute('aria-label','Member QR code');
 const ctx=canvas.getContext('2d');
 const grad=ctx.createLinearGradient(0,size,size,0);
 grad.addColorStop(0,'#5c0a18');grad.addColorStop(.38,'#a31224');grad.addColorStop(.72,'#d61c30');grad.addColorStop(1,'#964608');
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,size,size);ctx.fillStyle=grad;
 const inFinder=(x,y)=>(x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  if(!qr.isDark(y,x)||inFinder(x,y))continue;
  const px=(x+quiet+.5)*cell,py=(y+quiet+.5)*cell;
  ctx.beginPath();ctx.arc(px,py,cell*.53,0,Math.PI*2);ctx.fill();
 }
 const rr=(rx,ry,rw,r)=>{ctx.beginPath();ctx.roundRect(rx,ry,rw,rw,r)};
 const finder=(fx,fy)=>{
  const x=(fx+quiet)*cell,y=(fy+quiet)*cell,s7=7*cell;
  ctx.fillStyle=grad;rr(x,y,s7,s7*.30);ctx.fill();
  ctx.fillStyle='#ffffff';rr(x+cell,y+cell,5*cell,5*cell*.30);ctx.fill();
  ctx.fillStyle=grad;rr(x+2*cell,y+2*cell,3*cell,3*cell*.34);ctx.fill();
 };
 finder(0,0);finder(n-7,0);finder(0,n-7);
 el.appendChild(canvas);
 try{fancyQrCache.set(text,canvas.toDataURL('image/png'))}catch(e){}
}
// Feedback App share QR — Instagram nametag style: round dots, rounded
// finder corners, maroon-red gradient and the GYM CELL logo in the middle.
// Error correction stays at level H so it still scans with the logo.
function drawFancyAppQr(){
 const el=byId('appQr');if(!el||el.dataset.done)return;
 const text='https://gmcgymcell.vercel.app';
 if(!window.QRCode){ensureQrLib().then(ok=>{if(ok)drawFancyAppQr()});return}
 let qr;
 try{
  const tmp=document.createElement('div');
  tmp.style.display='none';document.body.appendChild(tmp);
  const made=new QRCode(tmp,{text,width:10,height:10,correctLevel:QRCode.CorrectLevel.H});
  qr=made&&made._oQRCode;
  tmp.remove();
 }catch(e){qr=null}
 if(!qr||!qr.getModuleCount){drawQr('appQr',text,180);return}
 el.dataset.done=1;
 const n=qr.getModuleCount(),quiet=2,total=n+quiet*2;
 const scale=3,css=272,size=css*scale,cell=size/total;
 const canvas=document.createElement('canvas');
 canvas.width=size;canvas.height=size;canvas.className='app-qr-canvas';
 canvas.setAttribute('aria-label','Scan to open the GYM CELL app');
 el.appendChild(canvas);
 const ctx=canvas.getContext('2d');
 const grad=ctx.createLinearGradient(0,size,size,0);
 grad.addColorStop(0,'#5c0a18');grad.addColorStop(.38,'#a31224');
 grad.addColorStop(.72,'#d61c30');grad.addColorStop(1,'#b45309');
 const inFinder=(x,y)=>(x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7);
 const cx=size/2,cy=size/2,logoR=size*0.115,clearR=size*0.145;
 const paint=logo=>{
  ctx.clearRect(0,0,size,size);
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,size,size);
  ctx.fillStyle=grad;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   if(!qr.isDark(y,x)||inFinder(x,y))continue;
   const px=(x+quiet+.5)*cell,py=(y+quiet+.5)*cell;
   if(Math.hypot(px-cx,py-cy)<clearR)continue;
   ctx.beginPath();ctx.arc(px,py,cell*.53,0,Math.PI*2);ctx.fill();
  }
  const finder=(fx,fy)=>{
   const x=(fx+quiet)*cell,y=(fy+quiet)*cell,s=7*cell;
   const rr=(rx,ry,rw,r)=>{ctx.beginPath();ctx.roundRect(rx,ry,rw,rw,r)};
   ctx.fillStyle=grad;rr(x,y,s,s*.30);ctx.fill();
   ctx.fillStyle='#ffffff';rr(x+cell,y+cell,5*cell,5*cell,5*cell*.30);ctx.fill();
   ctx.fillStyle=grad;rr(x+2*cell,y+2*cell,3*cell,3*cell,3*cell*.34);ctx.fill();
  };
  finder(0,0);finder(n-7,0);finder(0,n-7);
  // White halo, then the round GYM CELL logo with a soft ring + shadow.
  ctx.save();
  ctx.shadowColor='rgba(122,16,32,.35)';ctx.shadowBlur=18*scale/3;ctx.shadowOffsetY=4*scale/3;
  ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(cx,cy,clearR,0,Math.PI*2);ctx.fill();
  ctx.restore();
  if(logo){
   ctx.save();ctx.beginPath();ctx.arc(cx,cy,logoR,0,Math.PI*2);ctx.clip();
   ctx.drawImage(logo,cx-logoR,cy-logoR,logoR*2,logoR*2);ctx.restore();
  }
  ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=5*scale/3;
  ctx.beginPath();ctx.arc(cx,cy,logoR,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(225,29,46,.28)';ctx.lineWidth=2*scale/3;
  ctx.beginPath();ctx.arc(cx,cy,clearR,0,Math.PI*2);ctx.stroke();
 };
 paint(null);
 const logo=new Image();
 logo.onload=()=>paint(logo);
 logo.src='logo.jpg';
}

// Member login (mobile + 4-digit PIN). Without login the server sends no
// member data at all; locked sections show an English lock page.
const me=()=>S&&S.me;
function goJoinLogin(){showSection('profile');byId('profile').scrollIntoView({block:'start'});
 requestAnimationFrame(()=>{const el=me()?byId('loggedInBox'):byId('lPhone');if(el)el.scrollIntoView({block:'center'})})}
let busyLogin=false,busyJoin=false,busyPhoto=false;
// Login greeting popup (Dilip, 2026-12-31): sirf Profile se manual
// login safal hone par. Remembered session/refresh/auto-refresh par nahi.
let greetingReturnFocus=null;
function greetingLang(){try{return localStorage.getItem('gymcell-lang')==='hi'?'hi':'en'}catch(e){return 'en'}}
function greetingHourIST(){
 const part=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).find(p=>p.type==='hour');
 return Number(part?part.value:0)%24;
}
function closeLoginGreeting(){
 const ov=byId('loginGreetingOverlay');if(!ov)return;
 ov.classList.remove('open');
 document.body.classList.remove('greeting-open');
 ov.remove();
 if(greetingReturnFocus&&document.contains(greetingReturnFocus)&&greetingReturnFocus.offsetParent!==null)greetingReturnFocus.focus();
 greetingReturnFocus=null;
}
function centerMarkAttendanceCard(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const doScroll=()=>{
  const sec=byId('attendance');if(!sec||!sec.classList.contains('on'))return;
  const title=sec.querySelector('h2'),card=sec.querySelector('.my-att');
  if(!title||!card)return;
  const tr=title.getBoundingClientRect(),cr=card.getBoundingClientRect();
  const unitTop=Math.min(tr.top,cr.top),unitBottom=Math.max(tr.bottom,cr.bottom);
  // Visible area = screen top se fixed bottom bars (Menu tabs + liquid
  // glass pill) ke upar tak; card usi hisse ke beech mein rahe.
  let visibleBottom=window.innerHeight;
  [byId('tabs'),byId('pagePill')].forEach(el=>{
   if(!el||getComputedStyle(el).display==='none')return;
   const r=el.getBoundingClientRect();
   if(r.height>0&&r.top>0)visibleBottom=Math.min(visibleBottom,r.top);
  });
  const targetCenter=visibleBottom/2;
  const currentCenter=(unitTop+unitBottom)/2;
  const maxScroll=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
  const y=Math.max(0,Math.min(maxScroll,window.scrollY+currentCenter-targetCenter));
  window.scrollTo({top:y,behavior:reduced?'auto':'smooth'});
 };
 requestAnimationFrame(()=>requestAnimationFrame(doScroll));
 // Section animation/render settle hone ke baad ek correction pass —
 // document position se hisaab hai, isliye wahi target dobara milega.
 setTimeout(doScroll,420);
}
function showLoginGreeting(){
 if(!me())return;
 closeLoginGreeting();
 const m=S.me,st=(S.memberStats||{})[m.id]||{},streak=Number(st.streak||0);
 const hi=greetingLang()==='hi',hour=greetingHourIST();
 const greeting=hi?(hour<12?'शुभ प्रभात':hour<17?'शुभ दोपहर':'शुभ संध्या')
  :(hour<12?'Good morning':hour<17?'Good afternoon':'Good evening');
 const shiftKey=String(m.shift||'').trim().toLowerCase();
 const shiftLine=shiftKey==='morning'?(hi?'सुबह की शिफ़्ट • सुबह 5:00–10:00':'Morning shift • 5:00 AM–10:00 AM')
  :shiftKey==='evening'?(hi?'शाम की शिफ़्ट • शाम 4:00–रात 10:00':'Evening shift • 4:00 PM–10:00 PM'):'';
 const streakLine=hi?(streak+' दिन की स्ट्रीक'):(streak+' '+(streak===1?'day':'days')+' streak');
 const memberName=String(m.name||'').trim();
 const greetingName=/(?:^|\s)(?:ji|जी)$/i.test(memberName)?memberName:(memberName+(hi?' जी':' Ji'));
 const ov=document.createElement('div');
 ov.id='loginGreetingOverlay';ov.className='greeting-overlay';
 ov.innerHTML=`<div class="greeting-sheet" role="dialog" aria-modal="true" aria-labelledby="greetingTitle" aria-describedby="greetingMotivation">
  <button type="button" class="greeting-close" aria-label="${hi?'बंद करें':'Close'}">×</button>
  <div class="greeting-avatar">${m.hasPic?`<img data-pic-id="${esc(m.id)}" data-pic-v="${esc(m.picUpdatedAt||'')}" alt="">`:esc(initialOf(m.name))}</div>
  <div class="greeting-kicker">${esc(greeting)}</div>
  <h2 id="greetingTitle">${hi?'फिर से स्वागत है,':'Welcome back,'} ${esc(greetingName)}</h2>
  <div class="greeting-streak${streak?'':' is-zero'}">${flameSvg('flame-sm')}<span>${esc(streakLine)}</span></div>
  ${shiftLine?`<div class="greeting-shift">${esc(shiftLine)}</div>`:''}
  <p id="greetingMotivation">${hi?'मज़बूत ट्रेनिंग करें, नियमित रहें।':'Train strong, stay consistent.'}</p>
  <button type="button" class="btn greeting-btn">${hi?'चलिए ट्रेनिंग करें':"Let's Train"}</button>
 </div>`;
 greetingReturnFocus=document.activeElement;
 document.body.appendChild(ov);
 document.body.classList.add('greeting-open');
 ov.addEventListener('click',e=>{if(e.target===ov)closeLoginGreeting()});
 ov.querySelector('.greeting-close').onclick=closeLoginGreeting;
 ov.querySelector('.greeting-btn').onclick=()=>{
  // Dilip, 2026-12-31: Let's Train dabate hi Attendance screen samne,
  // taki member seedha IN mark kar sake (already IN hai to EXIT dikhega).
  // Mark Attendance card screen ke beech mein aaye — bottom liquid-glass
  // nav + Menu tab bar ke upar wale visible hisse ke center mein.
  closeLoginGreeting();
  showSection('attendance');
  centerMarkAttendanceCard();
 };
 if(window.loadProfilePics)loadProfilePics();
 requestAnimationFrame(()=>{ov.classList.add('open');const btn=ov.querySelector('.greeting-btn');if(btn)btn.focus()});
 buzzOk();
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&byId('loginGreetingOverlay'))closeLoginGreeting();
});
async function doLogin(){
 if(busyLogin)return;
 const phoneEl=byId('lPhone'),pinEl=byId('lPin');
 if(!phoneEl||!pinEl)return;
 const pe=phoneError(phoneEl.value);if(pe){toastMsg(pe,false);phoneEl.focus();return}
 const phone=phoneDigits(phoneEl.value),memberPin=pinEl.value.trim();
 if(!/^\d{4}$/.test(memberPin)){toastMsg('Enter your 4-digit PIN.',false);pinEl.focus();return}
 busyLogin=true;const lb=byId('loginBtn');if(lb){lb.disabled=true;lb.textContent='Checking…';}
 try{
  const d=await api({action:'login',phone,memberPin});
  authToken=d.token||authToken;persistAuthToken();
  S=d.state||S;
  // Agar response state mein me na aaye to ek fresh authenticated state
  // le lo; login success ke baad screen logged-out nahi dikhni chahiye.
  if(!S||!S.me){const fresh=await api();if(fresh&&fresh.members)S=fresh}
  if(!S||!S.me)throw new Error('Login could not be completed. Please try again.');
  selected=S.me.id;pinEl.value='';
  try{render()}catch(e){console.error('login render',e);applyLocks()}
  if(window.ensureChatKey)Promise.resolve().then(()=>ensureChatKey()).catch(()=>{});
  if(window.resyncMemberPush)Promise.resolve().then(()=>resyncMemberPush()).catch(()=>{});
  try{showLoginGreeting()}catch(e){toastMsg('✅ Welcome, '+S.me.name+'! You are logged in.')}
 }catch(e){toastMsg(e.message||'Login failed. Please try again.',false)}
 finally{busyLogin=false;if(lb){lb.disabled=false;lb.textContent='Login';}}
}
// Kuch Android keyboards ka Go/Enter form submit nahi karte; PIN par
// Enter seedha login kare, mobile par Enter PIN box mein le jaye.
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter')return;
 if(e.target&&e.target.id==='lPhone'){e.preventDefault();const p=byId('lPin');if(p)p.focus()}
 else if(e.target&&e.target.id==='lPin'){e.preventDefault();doLogin()}
});
async function doLogout(){
 const logoutPromise=api({action:'logout'}).catch(()=>null);
 authToken='';selected=null;profileFormDirty=false;
 try{closeChatThread()}catch(e){}
 if(S)S.me=null;
 if(window.clearChatSessionState)try{clearChatSessionState()}catch(e){}
 for(const k of Object.keys(photoImages))delete photoImages[k];
 persistAuthToken();
 ['lPhone','lPin'].forEach(id=>{const el=byId(id);if(el)el.value=''});
 try{if(byId('profile'))showSection('profile')}catch(e){}
 try{render()}catch(e){applyLocks()}
 toastMsg('Logged out. Member data is now hidden on this device.');
 const d=await logoutPromise;
 if(d&&d.state){S=d.state;try{render()}catch(e){applyLocks()}}
}
function applyLocks(){
 const locked=!me();
 ['attendance','gallery','chat','members','leaderboardTab','records'].forEach(id=>{const el=byId(id);if(el)el.classList.toggle('locked',locked)});
 const jw=byId('joinLoginWrap');if(jw)jw.style.display=me()?'none':'';
 renderJoinWindow();
 const lb=byId('loggedInBox'),lf=byId('loginForm');
 if(lb&&lf){lb.style.display=me()?'':'none';lf.style.display=me()?'none':'';
  if(me())byId('loggedInText').textContent='✅ Logged in as '+S.me.name+(S.me.batch?' • Batch '+S.me.batch:'')+' • '+S.me.shift+' shift. Your login stays saved on this device for 30 days.'}
 const pa=byId('gPostingAs');
 if(pa)pa.textContent=me()?('Posting as '+S.me.name+'. Your pic appears in the Gallery right away and is removed from the Gallery after 24 hours.')
  :'Only approved GYM CELL members can post a pic.';
}

// My Profile: bottom Profile tab with own details, and profile update
// REQUESTS — data changes only after admin approval (Dilip, 2026-12-30).
// Top profile pill removed at Dilip's word (2026-12-30).
let profileFormDirty=false;
const avatarHtml=(m,cls)=>m&&m.hasPic?`<span class="${cls} has-pic"><img data-pic-id="${esc(m.id)}" data-pic-v="${esc(m.picUpdatedAt||'')}" alt=""></span>`:`<span class="${cls}">${esc(initialOf(m?m.name:'?'))}</span>`;
const initialOf=name=>(String(name||'?').trim().charAt(0)||'?').toUpperCase();
const PROFILE_FIELDS=[['name','Name'],['phone','Mobile'],['batch','Batch'],['shift','Shift'],['designation','Designation']];
const profileFieldVal=(o,k)=>{const v=o?o[k]:'';return v?String(v):(k==='batch'?'No batch':'—')};
function diffRowsHtml(oldD,newD){
 return PROFILE_FIELDS.map(([k,label])=>{
  const o=profileFieldVal(oldD,k),n=profileFieldVal(newD,k),changed=o!==n;
  return `<div class="diff-row ${changed?'changed':''}"><span class="diff-label">${label}</span>
  <span class="diff-vals">${changed?`<span class="diff-old">${esc(o)}</span><span class="diff-arrow">→</span><span class="diff-new">${esc(n)}</span>`:`<span class="diff-same">${esc(o)}</span>`}</span></div>`}).join('');
}
function openProfile(){
 profileFormDirty=false;
 renderProfile();
 showSection('profile');
 byId('profile').scrollIntoView({block:'start'});
}
function togglePicMenu(ev){
 if(ev)ev.stopPropagation();
 const menu=byId('picMenu');if(!menu)return;
 const open=menu.hidden;menu.hidden=!open;
 const pen=document.querySelector('.profile-pen');
 if(pen)pen.setAttribute('aria-expanded',open?'true':'false');
}
function closePicMenu(){
 const menu=byId('picMenu');if(menu)menu.hidden=true;
 const pen=document.querySelector('.profile-pen');
 if(pen)pen.setAttribute('aria-expanded','false');
}
document.addEventListener('click',e=>{
 const menu=byId('picMenu');
 if(menu&&!menu.hidden&&!e.target.closest('.profile-pic-wrap'))closePicMenu();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePicMenu()});
// Join Window (Dilip, 2026-12-30): Admin ON kare tab hi join form
// dikhega; OFF ho to form ki jagah "Join window is closed" aur login
// waisa hi rahega. Server bhi band window mein request rokta hai.
const joinWindowOpen=()=>!!(S&&S.settings&&S.settings.joinOpen===true);
function renderJoinWindow(){
 const open=joinWindowOpen();
 const jf=byId('joinFormWrap'),jc=byId('joinClosedBox');
 if(jf)jf.style.display=open?'':'none';
 if(jc)jc.style.display=open?'none':'';
}
function renderProfile(){
 const box=byId('profileBox');if(!box)return;
 if(!me()){box.innerHTML='<div class="card profile-hero"><div class="profile-avatar"><img src="logo.jpg" alt="GYM CELL logo"></div><div class="profile-name">Welcome to GYM CELL</div><p class="muted" style="margin:6px 0 0">'+(joinWindowOpen()?'Already a member? Login below. New here? Send a join request below — after approval your profile, streak and attendance will show here.':'Already a member? Login below. The join window is closed right now.')+'</p></div>';return}
 const m=S.me,st=(S.memberStats||{})[m.id]||{};
 const req=m.profileRequest||null;
 const pending=req&&req.status==='pending'?req:null;
 const form=pending?req.new:m;
 let reqHtml='';
 if(pending){
  reqHtml=`<div class="req-status"><b>⏳ Profile update request pending</b>
  <p class="muted" style="margin:6px 0 0">Sent ${fmt(pending.createdAt)}. Your details will change only after the admin approves this request.</p>
  ${diffRowsHtml(pending.old,pending.new)}
  <div style="margin-top:12px"><button class="btn small grey" onclick="cancelProfileUpdate()">Cancel request</button></div></div>`;
 }else if(req&&(req.status==='approved'||req.status==='rejected')){
  reqHtml=`<div class="req-status ${req.status}"><b>${req.status==='approved'?'✅ Your last profile update was approved':'❌ Your last profile update was not approved'}</b>
  <p class="muted" style="margin:6px 0 0">${req.decidedBy?(req.status==='approved'?'Approved by ':'Rejected by ')+esc(req.decidedBy)+' • ':''}${fmt(req.decidedAt||req.createdAt)}${req.status==='rejected'?' — your details are unchanged. You can send a new request below.':''}</p></div>`;
 }
 box.innerHTML=`
 <div class="card profile-hero">
  <div class="profile-pic-wrap">
   <div class="profile-avatar">${m.hasPic?`<img data-pic-id="${esc(m.id)}" data-pic-v="${esc(m.picUpdatedAt||'')}" alt="Profile photo">`:esc(initialOf(m.name))}</div>
   <button type="button" class="profile-pen" onclick="togglePicMenu(event)" aria-label="${m.hasPic?'Change or delete profile photo':'Add profile photo'}" aria-haspopup="menu" aria-expanded="false" title="Edit photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></button>
   <div id="picMenu" class="pic-menu" role="menu" hidden>
    <button type="button" role="menuitem" onclick="closePicMenu();document.getElementById('picCamera').click()">📷 ${m.hasPic?'Change photo':'Add photo'}</button>
    <button type="button" role="menuitem" onclick="closePicMenu();document.getElementById('picGallery').click()">🖼️ Choose from Gallery</button>
    ${m.hasPic?'<button type="button" class="pic-menu-delete" role="menuitem" onclick="closePicMenu();removeProfilePic()">Delete photo</button>':''}
   </div>
  </div>
  <input id="picCamera" type="file" accept="image/*" capture="environment" style="display:none" onchange="profilePicChosen(this)">
  <input id="picGallery" type="file" accept="image/*" style="display:none" onchange="profilePicChosen(this)">
  <div class="profile-name">${esc(m.name)}</div>
  <p class="muted" style="margin:5px 0 8px">${esc(m.designation||'GYM CELL Member')}</p>
  ${batchTag(m.batch)}<span class="tag">${esc(m.shift)} shift</span>${streakTag(m.id)}
  <div class="profile-rows">
   <div class="profile-row"><span class="pr-label">Mobile number</span><span class="pr-value">${esc(m.phone||'—')}</span></div>
   <div class="profile-row"><span class="pr-label">Batch</span><span class="pr-value">${esc(m.batch||'No batch')}</span></div>
   <div class="profile-row"><span class="pr-label">Shift</span><span class="pr-value">${esc(m.shift)}</span></div>
   <div class="profile-row"><span class="pr-label">Designation</span><span class="pr-value">${esc(m.designation||'—')}</span></div>
   <div class="profile-row"><span class="pr-label">Joined</span><span class="pr-value">${fmtDate(m.createdAt)}</span></div>
   ${m.approvedBy?`<div class="profile-row"><span class="pr-label">Approved by</span><span class="pr-value">${esc(m.approvedBy)}</span></div>`:''}
   <div class="profile-row"><span class="pr-label">Streak</span><span class="pr-value">${st.streak||0} ${flameSvg('flame-sm')} (best ${st.bestStreak||0})</span></div>
   <div class="profile-row"><span class="pr-label">Total visit days</span><span class="pr-value">${st.days||0}</span></div>
  </div>
 </div>
 ${reqHtml}
 <button class="btn" onclick="toggleProfileForm()" aria-expanded="${profileFormOpen}">✏️ Update profile ${profileFormOpen?'▴':'▾'}</button>
 <div class="card" id="profileFormCard" style="display:${profileFormOpen?'':'none'}">
  <h3 style="margin-top:0">✏️ Update profile</h3>
  <p class="muted">Change any detail below and send the request. It goes to the Admin Panel with your old and new details — your profile changes only after the admin approves it. If your mobile number changes, you will be logged out and must login with the new number.</p>
  <label>Full name</label><input id="pName" autocomplete="name" value="${esc(form.name||'')}" oninput="profileFormDirty=true">
  <label>Mobile number</label><div class="phone-wrap"><span class="phone-prefix">+91</span><input id="pPhone" class="phone-input" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile number" value="${esc(phoneDigits(form.phone||''))}" oninput="profileFormDirty=true"></div>
  <label>Batch</label><input id="pBatch" inputmode="numeric" placeholder="e.g. 2024" value="${esc(form.batch||'')}" oninput="profileFormDirty=true">
  <label>Shift</label><select id="pShift" onchange="profileFormDirty=true"><option ${form.shift==='Morning'?'selected':''}>Morning</option><option ${form.shift==='Evening'?'selected':''}>Evening</option></select>
  <label>Designation</label><input id="pDesig" value="${esc(form.designation||'')}" oninput="profileFormDirty=true">
  <button class="btn" onclick="sendProfileUpdate()">${pending?'Update my request':'Send update request'}</button>
  <button class="btn grey" onclick="toggleProfileForm()">Close</button>
 </div>
 <div class="notif-mini" id="chatNotifCard"><span>Chat notifications</span><span class="muted">Loading…</span></div>
 ${(m.blockedIds||[]).length?`<div class="card"><b>Blocked members (${(m.blockedIds||[]).length})</b>
  ${(m.blockedIds||[]).map(id=>{const bm=S.members.find(x=>x.id===id);return `<div class="profile-row"><span class="pr-label">${esc(bm?bm.name:'Member')}</span><button class="btn small grey" onclick="chatBlockToggle('${esc(id)}',false)">Unblock</button></div>`}).join('')}
 </div>`:''}
 <button class="btn grey" onclick="doLogout()">Logout</button>`;
 if(window.loadProfilePics)loadProfilePics();
 if(window.refreshChatNotifCard)refreshChatNotifCard();
 if(window.ensureChatKey)ensureChatKey();
}
async function sendProfileUpdate(){
 if(!byId('pName').value.trim())return toastMsg('Please enter your name.',false);
 if(byId('pBatch').value.trim()&&!/^\d{4}$/.test(byId('pBatch').value.trim()))return toastMsg('Batch must be a year like 2024, or leave it blank.',false);
 if(!byId('pDesig').value.trim())return toastMsg('Please enter your designation.',false);
 const pe=phoneError(byId('pPhone').value);if(pe)return toastMsg(pe,false);
 const body={action:'profileUpdateRequest',name:byId('pName').value.trim(),phone:phoneDigits(byId('pPhone').value),
  batch:byId('pBatch').value.trim(),shift:byId('pShift').value,designation:byId('pDesig').value.trim()};
 try{const d=await api(body);if(d.state)S=d.state;profileFormDirty=false;render();renderProfile();
  toastMsg('✅ Update request sent to the Admin Panel. Your details will change after approval.');
 }catch(e){toastMsg(e.message,false)}
}
async function cancelProfileUpdate(){
 if(!confirm('Cancel your pending profile update request?'))return;
 try{const d=await api({action:'profileUpdateCancel'});if(d.state)S=d.state;profileFormDirty=false;render();renderProfile();
  toastMsg('Profile update request cancelled.');
 }catch(e){toastMsg(e.message,false)}
}
let maintImagesBusy=false;
async function loadMaintImages(){
 if(maintImagesBusy)return;maintImagesBusy=true;
 try{
 // Maintenance/complaint photos load one by one with login, never in state.
 for(const img of document.querySelectorAll('img[data-maint-img]:not([src])')){
  try{const r=await fetchWithTimeout('/api/state?maintImg='+encodeURIComponent(img.dataset.maintImg),
    {headers:{...csrfHeaders(),...(authToken?{Authorization:'Bearer '+authToken}:{})}});
   if(r.ok)setSafeImgSrc(img,URL.createObjectURL(await r.blob()));}catch(e){}
 }
 for(const img of document.querySelectorAll('img[data-complaint-img]:not([src])')){
  try{const d=await api({action:'complaintImage',id:img.dataset.complaintImg,pin:pin(),adminToken});
   if(d.image)setSafeImgSrc(img,d.image);}catch(e){}
 }
 for(const img of document.querySelectorAll('img[data-bug-img]:not([src])')){
  try{const d=await api({action:'bugImage',id:img.dataset.bugImg,pin:pin(),adminToken});
   if(d.image)setSafeImgSrc(img,d.image);}catch(e){}
 }
 }finally{maintImagesBusy=false}
}
// Round Profile button (Dilip, 2026-12-31): bottom navigation ke
// last mein gol icon-only button; login member ki photo ho to wahi
// photo circle mein, photo na ho ya logout ho to reference jaisa
// smooth round person silhouette circular ring badge ke andar. render() har login/logout/photo change par chalta hai,
// isliye bina refresh turant update hota hai.
const PROFILE_ICON_SVG='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="6.8" r="3.5"/><path d="M4.4 19.4a7.6 6.1 0 0 1 15.2 0c0 1-.8 1.8-1.8 1.8H6.2c-1 0-1.8-.8-1.8-1.8z"/></svg>';
function renderProfileNavBtn(){
 const btn=byId('pageProfileBtn'),icon=byId('pageProfileIcon');
 if(!btn||!icon)return;
 const m=me()?S.me:null;
 const key=m?(m.id+'|'+(m.hasPic?'pic|'+(m.picUpdatedAt||''):'icon')):'logged-out';
 if(btn.dataset.profileKey===key)return;
 btn.dataset.profileKey=key;
 btn.classList.toggle('has-photo',!!(m&&m.hasPic));
 icon.innerHTML=m&&m.hasPic
  ?'<img data-pic-id="'+esc(m.id)+'" data-pic-v="'+esc(m.picUpdatedAt||'')+'" alt="">'
  :PROFILE_ICON_SVG;
}
function activeSectionId(){if(document.body.classList.contains('page-dashboard'))return 'dashboard';
 const el=document.querySelector('section.on');return el?el.id:''}
function renderSectionNow(id){
 if(!S)return;
 if(id==='gallery')renderGallery();
 else if(id==='chat'&&window.renderChatList)renderChatList();
 else if(id==='records'||id==='leaderboardTab')renderRecords();
 else if(id==='maintenance')renderMaintenance();
 else if(id==='equipment')renderEquipment();
 else if(id==='trainer'&&window.renderTrainer)renderTrainer();
 else if(id==='workout')renderWorkout();
 else if(id==='profile'&&!profileFormDirty)renderProfile();
 else render();
 if(window.loadProfilePics)loadProfilePics();
}
function render(){
 const active=activeSectionId();
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 const tv=S.visits.filter(v=>new Date(v.inAt).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})===today);
 if(me())selected=S.me.id;
 renderProfileNavBtn();
 applyLocks();
 const cnt=S.counts||{};
 setStat('totalMembers',cnt.totalMembers??S.members.length);
 setStat('insideCount',cnt.inside??S.visits.filter(v=>!v.outAt).length);
 setStat('inToday',cnt.entriesToday??tv.length);setStat('outToday',cnt.exitsToday??tv.filter(v=>v.outAt).length);
 const list=(active==='attendance'&&me())?S.members.filter(m=>m.id===S.me.id):[];
 byId('memberList').innerHTML=list.length?list.map(m=>memberCard(m,true)).join(''):'<p class="muted">No member found. New here? Join from the Profile tab first.</p>';
 list.forEach(m=>drawFancyQr('qr-'+m.id,location.origin+'/?member='+m.id,168));
 const inside=active==='attendance'?S.visits.filter(v=>!v.outAt):[];
 if(active==='attendance')byId('insideList').innerHTML=inside.length?inside.map(v=>{const m=S.members.find(x=>x.id===v.memberId);return `<div class="card"><b>${esc(m?m.name:'Member')}</b><br><span class="muted">In at ${fmt(v.inAt)}</span></div>`}).join(''):'<p class="muted">Nobody is inside right now.</p>';
 if(active==='attendance')byId('history').innerHTML=tv.length?[...tv].reverse().map(v=>{const m=S.members.find(x=>x.id===v.memberId);return `<div class="card"><b>${esc(m?m.name:'Member')}</b><br><span class="muted">In: ${fmt(v.inAt)} &nbsp;•&nbsp; Out: ${fmt(v.outAt)}${v.autoOut?' (auto)':''}</span></div>`}).join(''):'<p class="muted">No entries today yet.</p>';
 if(active==='members'){
  byId('fBatch').innerHTML=batchOptions(byId('fBatch').value);
  const fm=S.members.filter(m=>batchMatch(m,byId('fBatch').value)&&(!byId('fShift').value||m.shift===byId('fShift').value));
  byId('membersHeading').textContent=`Members (${S.members.length})`;
  byId('membersShowing').textContent=`Showing ${fm.length} of ${S.members.length} members`;
  byId('allMembers').innerHTML=fm.length?fm.map(m=>memberCard(m,false)).join(''):(S.members.length?'<p class="muted">No members match this filter.</p>':'<p class="muted">No members yet.</p>');
 }
 if(active==='notices')byId('noticeList').innerHTML=S.notices.length?S.notices.map(n=>`<div class="card${n.pinned?' pinned-notice':''}">${n.pinned?'<span class="pin-badge">📌 Pinned</span>':''}<b>${esc(n.title)}</b><p>${esc(n.message)}</p>${n.hasImage?`<img class="notice-img" src="/api/state?noticeImg=${encodeURIComponent(n.id)}" alt="${esc(n.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}${n.pdf?pdfCardHtml(n):''}<span class="muted">Posted by ${esc(n.postedBy||n.by)} • ${fmt(n.createdAt)}${n.hasImage?' • Tap image to enlarge':''}</span></div>`).join(''):'<p class="muted">No notices yet.</p>';
 const waUrl=safeWhatsAppUrl(S.settings.whatsappLink);
 if(active==='more')byId('waBox').innerHTML=waUrl?`<a class="btn green" style="display:block;text-align:center;text-decoration:none" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">Join WhatsApp Group</a>`:'<p class="muted">WhatsApp group link coming soon.</p>';
 if(active==='more')drawFancyAppQr();
 if(active==='attendance')renderMyAttendance();
 updateMarkBtn();syncAutoExit();
 if(active==='workout')renderWorkout();
 renderDashboard();
 const gb=byId('galleryBadge');if(gb){const n=(S.photos||[]).length;gb.textContent=n;gb.style.display=n?'':'none'}
 if(window.updateChatBadge)updateChatBadge();
 if(active==='gallery')renderGallery();
 if(active==='chat'&&window.renderChatList)renderChatList();
 if(active==='records'||active==='leaderboardTab')renderRecords();
 if(active==='maintenance')renderMaintenance();
 if(active==='equipment')renderEquipment();
 updateAdminBadge();
 if(active==='trainer'&&window.renderTrainer)renderTrainer();
 // Profile pehle render karo, phir photo load karo — ulta karne par
 // profile ki nayi <img> bina src ke reh jati thi aur photo live nahi
 // dikhti thi (Dilip, 2026-12-30: "Photo add krne par live show nhi ho rha h").
 if(byId('profile')&&byId('profile').classList.contains('on')&&!profileFormDirty)renderProfile();
 if(window.loadProfilePics)loadProfilePics();
 if(active==='maintenance'||active==='admin')loadMaintImages();
 checkReminder();
}
const fmtDate=t=>t?new Date(t).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'—';
function competitionBreakdownText(x,hi){
 const b=x.breakdown||{};
 return hi
  ?`उपस्थिति ${b.attendancePoints||0} + स्ट्रीक बोनस ${b.streakBonus||0} + नियमितता बोनस ${b.consistencyBonus||0}`
  :`Attendance ${b.attendancePoints||0} + Streak bonus ${b.streakBonus||0} + Consistency bonus ${b.consistencyBonus||0}`;
}
let pointsRulesReturnFocus=null;
function closePointsRules(){
 const ov=byId('pointsRulesOverlay');if(!ov)return;
 ov.classList.remove('open');document.body.classList.remove('greeting-open');
 ov.remove();
 if(pointsRulesReturnFocus&&document.contains(pointsRulesReturnFocus))pointsRulesReturnFocus.focus();
 pointsRulesReturnFocus=null;
}
function openPointsRules(){
 closePointsRules();
 const hi=greetingLang()==='hi';
 const ov=document.createElement('div');
 ov.id='pointsRulesOverlay';ov.className='greeting-overlay points-rules-overlay';
 ov.innerHTML=hi?`<div class="greeting-sheet points-rules-sheet" role="dialog" aria-modal="true" aria-labelledby="pointsRulesTitle">
  <button type="button" class="greeting-close" aria-label="बंद करें">×</button>
  <div class="greeting-kicker">मासिक चैंपियनशिप</div>
  <h2 id="pointsRulesTitle">पॉइंट्स के नियम</h2>
  <div class="points-rules-list">
   <p><b>उपस्थिति:</b> हर उपस्थिति वाले दिन <b>10 पॉइंट्स</b>, एक दिन में सिर्फ़ एक बार।</p>
   <p><b>स्ट्रीक बोनस:</b> 7 दिन +20, 15 दिन +40, 30 दिन +80। ये जुड़ते हैं — 15 दिन की स्ट्रीक पर 60 और 30 दिन पर 140 बोनस पॉइंट्स।</p>
   <p><b>नियमितता बोनस:</b> महीने में 20 दिन +30, 25 दिन +50। ये भी जुड़ते हैं — 25 दिन पर कुल 80 बोनस पॉइंट्स।</p>
   <p><b>रैंक:</b> पहले पॉइंट्स, फिर उपस्थिति के दिन, फिर सबसे लंबी स्ट्रीक। तीनों बराबर हों तो रैंक साझा होगी।</p>
   <p><b>प्रमाणपत्र:</b> रैंक 1–3 को स्थान प्रमाणपत्र और रैंक 4–10 को नियमित सदस्य प्रशंसा प्रमाणपत्र। रैंक 3 या 10 पर बराबरी हो तो उस रैंक वाले सभी सदस्य शामिल होंगे।</p>
   <p class="points-example"><b>उदाहरण:</b> 24 दिन और 12 दिन की स्ट्रीक = 240 + 20 + 30 = <b>290 पॉइंट्स</b>।</p>
  </div>
  <button type="button" class="btn greeting-btn">समझ गया</button>
 </div>`:`<div class="greeting-sheet points-rules-sheet" role="dialog" aria-modal="true" aria-labelledby="pointsRulesTitle">
  <button type="button" class="greeting-close" aria-label="Close">×</button>
  <div class="greeting-kicker">Monthly Championship</div>
  <h2 id="pointsRulesTitle">Points Rules</h2>
  <div class="points-rules-list">
   <p><b>Attendance:</b> <b>10 points</b> for each attendance day, once per day.</p>
   <p><b>Streak bonus:</b> 7 days +20, 15 days +40, 30 days +80. These add up — a 15-day streak earns 60 bonus points and a 30-day streak earns 140.</p>
   <p><b>Consistency bonus:</b> 20 days in the month +30, 25 days +50. These also add up — 25 days earns 80 bonus points in total.</p>
   <p><b>Ranking:</b> points first, then attendance days, then longest streak. If all three are equal, the rank is shared.</p>
   <p><b>Certificates:</b> ranks 1–3 receive place certificates and ranks 4–10 receive Regular Member Appreciation certificates. Everyone tied at rank 3 or rank 10 is included.</p>
   <p class="points-example"><b>Example:</b> 24 days with a 12-day streak = 240 + 20 + 30 = <b>290 points</b>.</p>
  </div>
  <button type="button" class="btn greeting-btn">Got it</button>
 </div>`;
 pointsRulesReturnFocus=document.activeElement;
 document.body.appendChild(ov);document.body.classList.add('greeting-open');
 ov.addEventListener('click',e=>{if(e.target===ov)closePointsRules()});
 ov.querySelector('.greeting-close').onclick=closePointsRules;
 ov.querySelector('.greeting-btn').onclick=closePointsRules;
 ov.classList.add('open');const btn=ov.querySelector('.greeting-btn');if(btn)btn.focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&byId('pointsRulesOverlay'))closePointsRules();
});
function renderLeaderboard(){
 const list=S.leaderboard||[];
 const hi=greetingLang()==='hi';
 const month=new Date().toLocaleDateString(hi?'hi-IN':'en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
 const own=S.competition||null;
 let ownHtml='';
 if(me()&&own){
  const gapText=own.rank&&own.rank<=3
   ?(hi?'आप टॉप 3 में हैं।':'You are in the top 3.')
   :own.gapToTop3>0
    ?(hi?`टॉप 3 से ${own.gapToTop3} पॉइंट्स पीछे।`:`${own.gapToTop3} points behind the top 3.`)
    :(hi?'टॉप 3 के बराबर पॉइंट्स हैं; दिन या स्ट्रीक बढ़ाएँ।':'Same points as the top 3; more days or a longer streak will help.');
  ownHtml=`<div class="lb-own"><b>${hi?'आप':'You'}: ${own.rank?'#'+own.rank:(hi?'अभी रैंक नहीं':'No rank yet')} • ${own.points} ${hi?'पॉइंट्स':'points'}</b><span>${esc(gapText)}</span></div>`;
 }
 byId('leaderboard').innerHTML=`<div class="card"><div class="lb-heading"><b>${hi?'नियमित सदस्य — इस महीने':'Regular Members — This Month'}</b><button type="button" class="points-info-btn" onclick="openPointsRules()" aria-label="${hi?'पॉइंट्स के नियम देखें':'View points rules'}" title="${hi?'पॉइंट्स के नियम':'Points rules'}">i</button></div>
 <br><span class="muted">${esc(month)} • ${hi?'मासिक चैंपियनशिप पॉइंट्स':'Monthly Championship Points'}</span>
 ${ownHtml}
 ${list.length?list.map(x=>`<div class="lb-row"><div class="lb-rank ${x.rank<=3?'r'+x.rank:''}">${x.rank}</div>
  <div class="lb-main"><b>${esc(x.name)}</b>${x.eligible?`<button class="cert-ic ${x.rank<=3?'cert-place':'cert-appreciation'}" title="${hi?'प्रमाणपत्र डाउनलोड करें':'Download certificate'}" aria-label="${hi?'प्रमाणपत्र डाउनलोड करें':'Download certificate for'} ${esc(x.name)}" onclick="downloadLeaderboardCertificate('${esc(x.memberId)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.2"/><path d="M8.8 13.2 7 21l5-2.6L17 21l-1.8-7.8"/><path d="m9.6 9 1.7 1.7 3.1-3.2"/></svg></button>`:''}<br>${batchTag(x.batch)}<span class="tag">${esc(x.shift)} shift</span>${x.longestStreak?`<span class="tag streak">${esc(x.longestStreak)} ${flameSvg('flame-sm')}</span>`:''}${badgeFor(x.longestStreak||0)?`<span class="tag badge">${badgeFor(x.longestStreak)}</span>`:''}<br><span class="lb-breakdown">${esc(competitionBreakdownText(x,hi))}</span></div>
  <div class="lb-days lb-points">${esc(x.points)} ${hi?'पॉइंट्स':'pts'}<span>${esc(x.days)} ${hi?'दिन':(x.days===1?'day':'days')} • ${esc(x.entries)} ${hi?'एंट्री':(x.entries===1?'entry':'entries')}</span></div></div>`).join('')
 :`<p class="muted">${hi?'इस महीने अभी कोई उपस्थिति नहीं है। पहले नियमित सदस्य बनें!':'No visits yet this month. Be the first regular member!'}</p>`}
 </div>`;
}

async function downloadLeaderboardCertificate(memberId){
 if(!me())return toastMsg('Members only. Please join and login first.',false);
 const ym=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}).slice(0,7);
 try{
  const d=await api({action:'myCertificate',ym,memberId});
  const c=d.certificate;
  if(!c||!c.eligible)return toastMsg('Certificates are for ranks 1 to 10 in the Monthly Championship.',false);
  const blob=await makeCertificateBlob({name:c.name,batch:c.batch,shift:c.shift,
   designation:c.designation,ym:c.ym,days:c.days,entries:c.entries,streak:c.streak,rank:c.rank,
   points:c.points,certificateType:c.certificateType});
  const safe=pdfClean(c.name).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')||'member';
  downloadBlob(blob,'gym-cell-certificate-'+safe+'-'+c.ym+'.pdf');
  toastMsg(c.certificateType==='place'
   ?'🏆 Certificate downloading for '+c.name+' — '+rankOrdinal(c.rank)+' Place, '+monthLabel(c.ym)+'.'
   :'🏆 Appreciation certificate downloading for '+c.name+', '+monthLabel(c.ym)+'.');
 }catch(e){toastMsg(e.message,false)}
}

// My Certificate: rank 1-3 place certificate, rank 4-10 appreciation
// certificate. Server Championship Points se eligibility check karta hai.
let myCertMonth='',myCertInfo=null,myCertBusy=false;
function renderMyCertificate(){
 const box=byId('myCertificate');if(!box)return;
 if(!me()){box.innerHTML='';return}
 if(!myCertMonth)myCertMonth=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}).slice(0,7);
 const hi=greetingLang()==='hi';
 const info=myCertInfo&&myCertInfo.ym===myCertMonth?myCertInfo:null;
 let status=`<p class="muted">${hi?'रैंक 1–3 को स्थान प्रमाणपत्र और रैंक 4–10 को नियमित सदस्य प्रशंसा प्रमाणपत्र मिलेगा। महीना चुनकर अपना प्रमाणपत्र देखें।':'Ranks 1–3 receive place certificates and ranks 4–10 receive Regular Member Appreciation certificates. Choose a month and check your certificate.'}</p>`;
 if(info){
  const achievement=hi
   ?`उपलब्धि: ${info.days} दिन उपस्थिति, ${info.entries} एंट्री, सबसे लंबी स्ट्रीक ${info.longestStreak||info.streak||0} दिन, कुल ${info.points||0} चैंपियनशिप पॉइंट्स। ${competitionBreakdownText(info,true)}।`
   :`Achievement: attended on ${info.days} ${info.days===1?'day':'days'}, ${info.entries} ${info.entries===1?'entry':'entries'}, longest streak ${info.longestStreak||info.streak||0} ${(info.longestStreak||info.streak)===1?'day':'days'}, ${info.points||0} Championship Points. ${competitionBreakdownText(info,false)}.`;
  if(info.eligible){
   const title=info.certificateType==='place'
    ?(hi?`${rankOrdinal(info.rank)} स्थान — ${monthLabel(info.ym)} के सबसे नियमित सदस्य`:`${rankOrdinal(info.rank)} Place — Most Regular Member of ${monthLabel(info.ym)}`)
    :(hi?`नियमित सदस्य प्रशंसा प्रमाणपत्र — ${monthLabel(info.ym)}`:`Regular Member Appreciation Certificate — ${monthLabel(info.ym)}`);
   status=`<p><b>${esc(title)}</b><br><span class="muted">${esc(achievement)}${badgeFor(info.streak)?' • '+badgeFor(info.streak):''}</span></p>
   <button class="btn small green" onclick="downloadMyCertificate()">⬇ ${hi?'मेरा प्रमाणपत्र डाउनलोड करें (PDF)':'Download My Certificate (PDF)'}</button>`;
  }else{
   const gap=info.gapToTop10>0
    ?(hi?`टॉप 10 से ${info.gapToTop10} पॉइंट्स पीछे हैं।`:`You are ${info.gapToTop10} points behind the top 10.`)
    :(hi?'टॉप 10 के बराबर पॉइंट्स हैं; दिन या स्ट्रीक बढ़ाएँ।':'You have the same points as the top 10; more days or a longer streak will help.');
   const top3Gap=info.gapToTop3>0
    ?(hi?` टॉप 3 से ${info.gapToTop3} पॉइंट्स पीछे हैं।`:` You are ${info.gapToTop3} points behind the top 3.`):'';
   status=`<p class="muted">${info.rank
     ?(hi?`${monthLabel(info.ym)} में आपकी रैंक ${info.rank} है। `:`Your rank in ${monthLabel(info.ym)} is ${info.rank}. `)
     :(hi?`${monthLabel(info.ym)} में आपकी अभी कोई रैंक नहीं है। `:`You have no rank in ${monthLabel(info.ym)} yet. `)}${esc(achievement)} ${esc(gap+top3Gap)} ${hi?'नियमित आते रहें!':'Keep coming regularly!'}</p>`;
  }
 }
 box.innerHTML=`<div class="card"><b>${hi?'मेरा प्रमाणपत्र':'My Certificate'}</b>
 <label>${hi?'महीना':'Month'}</label><input type="month" id="myCertMonth" value="${myCertMonth}" onchange="myCertMonthChanged(this.value)">
 ${status}
 ${info&&info.eligible?'':`<button class="btn small green" onclick="checkMyCertificate()">${hi?'मेरा प्रमाणपत्र देखें':'Check My Certificate'}</button>`}
 </div>`;
}
function myCertMonthChanged(v){if(v){myCertMonth=v;myCertInfo=null;renderMyCertificate()}}
async function checkMyCertificate(){
 if(myCertBusy||!me())return;
 const el=byId('myCertMonth');if(el&&el.value)myCertMonth=el.value;
 myCertBusy=true;
 try{const d=await api({action:'myCertificate',ym:myCertMonth});myCertInfo=d.certificate;renderMyCertificate();
  if(myCertInfo.eligible)toastMsg(myCertInfo.certificateType==='place'
   ?'🏆 You are '+rankOrdinal(myCertInfo.rank)+' — your certificate is ready to download.'
   :'🏆 Your Regular Member Appreciation certificate is ready to download.');
 }catch(e){toastMsg(e.message,false)}
 myCertBusy=false;
}
async function downloadMyCertificate(){
 if(!myCertInfo||!myCertInfo.eligible)return checkMyCertificate();
 const c=myCertInfo;
 const blob=await makeCertificateBlob({name:c.name,batch:c.batch,shift:c.shift,
  designation:c.designation,ym:c.ym,days:c.days,entries:c.entries,streak:c.streak,rank:c.rank,
  points:c.points,certificateType:c.certificateType});
 const safe=pdfClean(c.name).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')||'member';
 downloadBlob(blob,'gym-cell-certificate-'+safe+'-'+c.ym+'.pdf');
 toastMsg(c.certificateType==='place'
  ?'🏆 Your certificate is downloading — '+rankOrdinal(c.rank)+' Place, '+monthLabel(c.ym)+'.'
  :'🏆 Your appreciation certificate is downloading — '+monthLabel(c.ym)+'.');
}

function renderRecords(){
 renderMyStreak();
 renderLeaderboard();
 renderMyCertificate();
 renderStreakChampions();
 const stats=S.memberStats||{};
 const batches=[...new Set(S.members.map(m=>m.batch).filter(Boolean))].sort();
 const hasNoBatch=S.members.some(m=>!m.batch);
 byId('rBatch').innerHTML=batchOptions(byId('rBatch').value);
 const reportRow=(label,ms)=>{const days=ms.reduce((a,m)=>a+((stats[m.id]||{}).days||0),0);
  return `<tr><td><b>${esc(label)}</b></td><td>${ms.length}</td><td>${ms.filter(m=>m.shift==='Morning').length}</td><td>${ms.filter(m=>m.shift==='Evening').length}</td><td>${days}</td></tr>`};
 byId('batchReport').innerHTML=(batches.length||hasNoBatch)?`<div class="card"><b>Batch-wise report</b><table class="batch-table">
 <colgroup><col style="width:22%"><col style="width:21%"><col style="width:20%"><col style="width:20%"><col style="width:17%"></colgroup>
 <tr><th>Batch</th><th>Members</th><th>Morning</th><th>Evening</th><th>Total visit days</th></tr>
 ${batches.map(b=>reportRow(b,S.members.filter(m=>m.batch===b))).join('')}
 ${hasNoBatch?reportRow('No batch',S.members.filter(m=>!m.batch)):''}
 </table></div>`:'<p class="muted">No members yet.</p>';
 const q=byId('rSearch').value.trim().toLowerCase();
 const list=S.members.filter(m=>batchMatch(m,byId('rBatch').value)&&(!q||m.name.toLowerCase().includes(q)))
  .sort((a,b)=>(a.batch||'~').localeCompare(b.batch||'~')||a.name.localeCompare(b.name));
 byId('memberRecords').innerHTML=list.length?list.map(m=>{const st=stats[m.id]||{days:0,totalVisits:0,lastVisit:null};
  return `<div class="card"><b>${esc(m.name)}</b><br>
  ${batchTag(m.batch)}<span class="tag">${esc(m.shift)} shift</span><span class="tag">${esc(m.designation)}</span>${streakTag(m.id)}
  <br><span class="muted">Joined: ${fmtDate(m.createdAt)} • Days visited: <b>${st.days}</b> • Total entries: ${st.totalVisits} • Last visit: ${st.lastVisit?fmt(st.lastVisit):'Never'}<br>Streak: <b>${st.streak||0} ${flameSvg('flame-sm')}</b>${badgeFor(st.streak||0)?' • '+badgeFor(st.streak):''} • Best streak: <b>${st.bestStreak||0} ${flameSvg('flame-sm')}</b></span></div>`}).join('')
  :'<p class="muted">No member record found.</p>';
}
function renderMaintenance(){
 fillComplaintForm();
 fillFeedbackForm();
 byId('equipmentOptions').innerHTML=(S.equipment||[]).map(e=>`<option value="${esc(e.name)}">`).join('');
 const list=S.maintenance||[];
 const pending=list.filter(m=>m.status!=='Done').length;
 byId('maintenanceList').innerHTML=(list.length?`<p class="muted">${pending} pending • ${list.length-pending} done</p>`:'')
  +(list.length?list.map(m=>`<div class="card"><b>${esc(m.title)}</b>
   <span class="tag ${m.status==='Done'?'green':'amber'}">${esc(m.status)}</span>${m.type?`<span class="tag ${m.type==='demand'?'':'red'}">${m.type==='demand'?'Demand':'Complaint'}</span>`:''}
   ${m.description?`<p>${esc(m.description)}</p>`:''}
   ${m.hasImage?`<img class="notice-img" data-maint-img="${esc(m.id)}" alt="${esc(m.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
   <span class="muted">Date: ${esc(m.date||fmtDate(m.createdAt))}${m.reportedBy?' • Reported by '+esc(m.reportedBy):''}${m.hasImage?' • Tap photo to enlarge':''}</span></div>`).join('')
  :'<p class="muted">No maintenance entries yet.</p>');
}
function renderEquipment(){
 const list=S.equipment||[];
 const cls=c=>c==='Good'?'green':(c==='Out of Order'?'red':'amber');
 byId('equipmentList').innerHTML=list.length?list.map(e=>`<div class="card"><b>${esc(e.name)}</b>
  <span class="tag ${cls(e.condition)}">${esc(e.condition)}</span><span class="tag">Qty ${esc(e.quantity)}</span>
  ${e.note?`<br><span class="muted">${esc(e.note)}</span>`:''}</div>`).join('')
  :'<p class="muted">No equipment added yet.</p>';
}
// Gallery: member pics go live at once (no approval), each lives 24h from posting
function photoTimeLeft(ph){
 const exp=ph.expiresAt?Date.parse(ph.expiresAt):Date.parse(ph.createdAt)+24*3600*1000;
 const ms=exp-Date.now();if(!(ms>0))return '⏳ expiring soon';
 const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);
 return '⏳ '+(h>0?h+'h '+m+'m':m+'m')+' left';
}
function renderGallery(){
 const list=S.photos||[];
 byId('galleryFeed').innerHTML=list.length?`<div class="gallery-grid">${list.map(ph=>`
 <div class="photo-card">
 ${safeImageSrc(photoImages[ph.id])?`<img src="${safeImgAttr(photoImages[ph.id])}" alt="Gym pic by ${esc(ph.name)}" loading="lazy" onclick="openNoticeImage(this.src)">`:`<div class="photo-ph" id="ph-${esc(ph.id)}">📸 Loading…</div>`}
 <div class="photo-meta"><b>${esc(ph.name)}</b>
 ${ph.caption?`<div class="photo-cap">${esc(ph.caption)}</div>`:''}
 <span class="muted">${fmt(ph.createdAt)}</span>
 <div class="photo-row"><button class="like-btn ${(ph.likedByMe||likedPhotos.includes(ph.id))?'liked':''}" onclick="togglePhotoLike('${esc(ph.id)}')">❤️ ${esc(ph.likes||0)}</button>
 <span class="photo-left">${photoTimeLeft(ph)}</span>${me()&&ph.memberId===S.me.id?`<button class="photo-del-btn" onclick="deleteMyPhoto('${esc(ph.id)}')" aria-label="Delete my photo">🗑️ Delete</button>`:''}</div>
 </div></div>`).join('')}</div>`
 :'<p class="muted">No pics yet. Be the first to post your gym pic! 📸</p>';
 const gb=byId('galleryBadge');if(gb){gb.textContent=list.length;gb.style.display=list.length?'':'none'}
 if(byId('gallery').classList.contains('on'))loadPhotoImages();
}
async function loadPhotoImages(){
 const queue=[...(S.photos||[]),...((adminUnlocked&&adminData&&adminData.photos)||[])];
 const workers=Array.from({length:Math.min(4,queue.length)},async()=>{while(queue.length){const ph=queue.shift();
  if(photoImages[ph.id]||photoLoading[ph.id])continue;
  photoLoading[ph.id]=1;
  try{
   let d;
   try{d=await api({action:'photoGet',id:ph.id,...(adminUnlocked?{pin:pin(),adminToken}:{})})}
   catch(e1){await new Promise(r=>setTimeout(r,800));d=await api({action:'photoGet',id:ph.id,...(adminUnlocked?{pin:pin(),adminToken}:{})})}
   if(!safeImageSrc(d.image))throw new Error('bad image');
   photoImages[ph.id]=d.image;
   const el=byId('ph-'+ph.id);
   if(el){const img=document.createElement('img');setSafeImgSrc(img,d.image);img.alt='Gym pic by '+ph.name;
    img.loading='lazy';img.onclick=()=>openNoticeImage(d.image);el.replaceWith(img)}
   document.querySelectorAll('[data-photo-thumb="'+CSS.escape(ph.id)+'"]').forEach(t=>{setSafeImgSrc(t,d.image)});
  }catch(e){const el=byId('ph-'+ph.id);if(el)el.textContent='📸 Photo could not load — reopen Gallery to retry'}
  delete photoLoading[ph.id];
 }});
 await Promise.all(workers);
}
async function deleteMyPhoto(id){
 const ph=(S.photos||[]).find(x=>x.id===id);if(!ph)return;
 if(!confirm('Delete your gallery photo? This cannot be undone.'))return;
 const prev=S.photos;S.photos=S.photos.filter(x=>x.id!==id);delete photoImages[id];renderGallery();buzzTick();
 try{const d=await api({action:'photoDelete',id});if(d.state)S=d.state;renderGallery();toastMsg('✅ Photo deleted.')}
 catch(e){S.photos=prev;renderGallery();toastMsg(e.message,false)}
}
async function togglePhotoLike(id){
 const ph=(S.photos||[]).find(x=>x.id===id);if(!ph)return;
 const liked=!!(ph.likedByMe||likedPhotos.includes(id));
 const prevLikes=ph.likes||0;
 likedPhotos=liked?likedPhotos.filter(x=>x!==id):[...likedPhotos,id];
 try{localStorage.setItem('gymcell-photo-likes',JSON.stringify(likedPhotos))}catch(e){}
 ph.likedByMe=!liked;
 ph.likes=Math.max(0,prevLikes+(liked?-1:1));renderGallery();
 try{const d=await api({action:'photoLike',id,delta:liked?-1:1});ph.likes=d.likes;ph.likedByMe=!!d.liked;renderGallery()}
 catch(e){ph.likes=prevLikes;ph.likedByMe=liked;
  likedPhotos=liked?[...likedPhotos,id]:likedPhotos.filter(x=>x!==id);
  try{localStorage.setItem('gymcell-photo-likes',JSON.stringify(likedPhotos))}catch(e2){}
  renderGallery();toastMsg(e.message,false)}
}
async function galleryPhotoChosen(input){
 const file=input.files&&input.files[0];if(!file)return;
 byId('gPhotoPreview').innerHTML='<p class="muted">Compressing photo…</p>';
 try{
  pendingGalleryImage=await fileToNoticeImage(file,800,260000);
  byId('gPhotoPreview').innerHTML=`<img src="${safeImgAttr(pendingGalleryImage)}" alt="Selected photo preview">
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearGalleryPhoto()">Remove photo</button></div>
  <p class="muted">Photo is ready. When you post it, it will appear in the Gallery right away.</p>`;
 }catch(e){pendingGalleryImage='';input.value='';byId('gPhotoPreview').innerHTML='';toastMsg(e.message,false)}
}
function clearGalleryPhoto(){pendingGalleryImage='';['gCamera','gPick'].forEach(id=>{const i=byId(id);if(i)i.value=''});const p=byId('gPhotoPreview');if(p)p.innerHTML=''}
async function sendPhoto(){
 if(busyPhoto)return;
 if(!me()){toastMsg('Members only. Please join and login to post a pic.',false);goJoinLogin();return}
 if(!pendingGalleryImage){toastMsg('Please take a photo or choose one from your gallery first.',false);return}
 const postedImage=pendingGalleryImage;
 busyPhoto=true;
 try{const d=await api({action:'photoAdd',caption:byId('gCaption').value,image:postedImage});
  S=d.state;
  // Nayi photo turant feed mein dikhe: apni bheji hui image hi cache
  // mein rakh do, server se dobara load hone ka intezaar na ho.
  const mine=(S.photos||[]).find(ph=>me()&&ph.memberId===S.me.id);
  if(mine&&safeImageSrc(postedImage))photoImages[mine.id]=postedImage;
  render();byId('gCaption').value='';clearGalleryPhoto();
  toastMsg('✅ Photo posted — live in the Gallery! It will be removed from the Gallery after 24 hours.');
 }catch(e){toastMsg(e.message,false)}
 busyPhoto=false;
}

// Chat code lives in chat.js (loaded after app.js).
function selectMember(id){selected=id;render();window.scrollTo({top:0})}
function checkReminder(){
 const long=me()?S.visits.filter(v=>v.memberId===S.me.id&&!v.outAt&&Date.now()-new Date(v.inAt)>3*3600*1000):[];
 const b=byId('reminder');
 if(long.length){const names=long.map(v=>{const m=S.members.find(x=>x.id===v.memberId);return m?m.name:'Member'}).join(', ');
  b.style.display='block';b.textContent='⏰ Reminder: '+names+' — you checked IN more than 3 hours ago. Please mark OUT when you leave.';
  if(window.Notification&&Notification.permission==='granted'&&!b.dataset.notified){b.dataset.notified=1;new Notification('GYM CELL',{body:'You checked IN more than 3 hours ago. Please mark OUT when you leave.'})}
 }else b.style.display='none';
}
setInterval(()=>{if(S)checkReminder()},60000);
// ---- Attendance In / Exit + auto exit (2026-12-30) ----
// IN needs the gym location (within 50 m, checked on the server).
// EXIT needs NO location — it can be marked from anywhere.
// While the app is open and the member is IN, location is watched:
// staying more than 80 m from the gym for about 90 seconds marks the
// exit automatically (buffer so a GPS wobble inside cannot cut it).
const myOpenVisit=()=>me()?openVisit(S.me.id):null;
// Shift timing for IN (Dilip, 2026-12-31): Morning 5:00 AM–10:00 AM IST,
// Evening 4:00 PM–10:00 PM IST, closing minute included. The server
// enforces the same rule; EXIT is never blocked by shift timing.
function shiftWindowStatus(){
 if(!me())return{known:false,allowed:true,message:''};
 // Admin Panel exemption (Dilip, 2027-01-02): admin ke liye koi fixed
 // shift nahi — Admin Panel unlocked ho to kabhi bhi IN mark ho sakta
 // hai (50 m location rule phir bhi lagega; server bhi yahi check karta
 // hai valid admin session se). Member rule bilkul waisa hi hai.
 if(adminUnlocked&&adminToken)return{known:true,allowed:true,exempt:true,
  message:'Admin attendance can be marked at any time. Location must be within 50 m of the gym.'};
 const key=String(S.me.shift||'').trim().toLowerCase();
 const win=key==='morning'?{start:300,end:600,message:'Morning shift attendance is open from 5:00 AM to 10:00 AM.'}
  :key==='evening'?{start:960,end:1320,message:'Evening shift attendance is open from 4:00 PM to 10:00 PM.'}:null;
 if(!win)return{known:false,allowed:true,message:''};
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
 const hour=Number((parts.find(p=>p.type==='hour')||{}).value||0)%24;
 const minute=Number((parts.find(p=>p.type==='minute')||{}).value||0);
 const nowMinute=hour*60+minute;
 return{known:true,allowed:nowMinute>=win.start&&nowMinute<=win.end,message:win.message};
}
function fmtDuration(ms){const m=Math.max(0,Math.floor(ms/60000));const h=Math.floor(m/60);
 return h?h+' h '+(m%60)+' min':m+' min'}
function updateMarkBtn(){
 const b=byId('markBtn');if(!b)return;
 const o=myOpenVisit();
 b.classList.toggle('exit',!!o);
 b.textContent=o?'🚪 EXIT / MARK OUT':'✅ MARK ATTENDANCE';
 const hint=byId('markHint');
 const sw=shiftWindowStatus();
 if(hint)hint.textContent=!me()?'Members only — join and login first, then mark IN at the gym (within 50 m).'
  :o?('You are IN since '+fmt(o.inAt)+', '+S.me.name+'. Tap EXIT / MARK OUT when you leave — exit works from anywhere, no location needed.')
  :sw.known?sw.message
  :('Tap the button to mark IN, '+S.me.name+'. Location must be within 50 m of the gym.');
}
function renderMyAttendance(){
 const box=byId('myAttendance');if(!box)return;
 if(!me()){box.innerHTML='';return}
 const o=myOpenVisit();
 if(o){
  box.innerHTML=`<div class="my-att"><div class="my-att-status"><span class="in-dot"></span>You are IN</div>
  <p class="my-att-note">${esc(S.me.name)} • In since ${fmt(o.inAt)} • ${fmtDuration(Date.now()-new Date(o.inAt))} in the gym</p>
  <button class="exit-btn" id="exitBtn" onclick="markAttendance()">🚪 EXIT / MARK OUT</button>
  <p class="my-att-note">Exit can be marked from anywhere — no location needed. If you leave the gym area with the app open, your exit is marked automatically.</p>
  <p class="my-att-note" id="autoExitNote">📍 Location watch is ON while the app is open: if you stay more than 80 m from the gym for about 90 seconds, your exit is marked automatically.</p></div>`;
 }else{
  const sw=shiftWindowStatus();
  box.innerHTML=`<div class="my-att out"><div class="my-att-status">You are not IN yet</div>
  <p class="my-att-note">${esc(S.me.name)} • Mark IN when you reach the gym.</p>
  <button class="in-btn" id="inBtn" onclick="markAttendance()">✅ MARK IN</button>
  ${sw.known?`<p class="my-att-note">${esc(sw.message)}</p>`:''}
  <p class="my-att-note">IN works only within 50 m of the gym. EXIT can be marked from anywhere.</p></div>`;
 }
}
// Khushi wala message In/Out par (Dilip, 2026-12-30): streak + badge
// ke saath pyaara English message, har baar thoda alag.
const pickCheer=a=>a[Math.floor(Math.random()*a.length)];
function cheerInMessage(name,prevStreak){
 const st=streakOfMember(S.me.id),badge=badgeFor(st);
 const prevBadge=badgeFor(prevStreak||0);
 const first=String(name||'').trim().split(' ')[0];
 const lines=[
  `✅ Attendance marked, ${first}! Day ${st} streak 🔥 See you tomorrow!`,
  `💪 Welcome, ${first}! ${st}-day streak and going strong 🔥`,
  `🌟 Great to see you, ${first}! Streak: ${st} ${st===1?'day':'days'} 🔥 Keep it up!`,
  `🏋️ You showed up, ${first}! That's what champions do. Day ${st} streak 🔥`,
  `❤️ Attendance done, ${first}! ${st} ${st===1?'day':'days'} in a row — proud of you!`,
 ];
 let msg=st>0?pickCheer(lines):`✅ Attendance marked, ${first}! Welcome to GYM CELL 💪`;
 if(badge&&badge!==prevBadge)msg+=` New badge earned: ${badge}! 🎉`;
 else if(badge)msg+=` ${badge}`;
 return msg;
}
function cheerOutMessage(name,durationMs){
 const first=String(name||'').trim().split(' ')[0];
 const dur=durationMs>=60000?` You trained for ${fmtDuration(durationMs)}.`:'';
 return pickCheer([
  `💪 Great workout, ${first}!${dur} See you tomorrow!`,
  `🌟 Workout done, ${first}!${dur} Rest well and come back tomorrow ❤️`,
  `🔥 Strong finish, ${first}!${dur} See you tomorrow!`,
  `✅ OUT marked. Well done today, ${first}!${dur} See you tomorrow 💪`,
 ]);
}
let markingAttendance=false;
async function markAttendance(){
 if(!me()){toastMsg('Members only. Please join and login first to mark attendance.',false);goJoinLogin();return}
 if(markingAttendance)return;
 selected=S.me.id;
 const o=myOpenVisit();
 if(o){ // EXIT — no location check, works from anywhere
  markingAttendance=true;
  const btn=byId('exitBtn');if(btn){btn.disabled=true;btn.textContent='Marking exit…'}
  const inAt=o.inAt;
  try{const d=await api({action:'attendance',memberId:selected,out:true});
   S=d.state;render();toastMsg(cheerOutMessage(d.member,Date.now()-new Date(inAt)));
  }catch(e){toastMsg(e.message,false);render()}
  markingAttendance=false;return;
 }
 const sw=shiftWindowStatus();
 if(sw.known&&!sw.allowed){toastMsg(sw.message,false);return}
 if(!navigator.geolocation)return toastMsg('Location is not available on this device. Marking IN needs your location.',false);
 markingAttendance=true;
 const btn=byId('inBtn');if(btn){btn.disabled=true;btn.textContent='📍 Checking location…'}
 byId('markBtn').textContent='📍 Checking location…';
 navigator.geolocation.getCurrentPosition(async pos=>{
   const prevStreak=streakOfMember(selected);
   try{const d=await api({action:'attendance',memberId:selected,lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,...(adminUnlocked&&adminToken?{adminToken}:{})});
     S=d.state;render();toastMsg(cheerInMessage(d.member,prevStreak));
     // Dilip, 2026-12-31: attendance IN hote hi MY TRAINER samne, taki
     // member trainer ki help le sake. Success toast upar dikhta rahega.
     // EXIT/blocked/failed par trainer nahi khulta.
     if(window.openTrainer)openTrainer();
   }catch(e){toastMsg(e.message,false);render()}
   markingAttendance=false;
 },()=>{markingAttendance=false;render();toastMsg('Location permission is needed to mark IN. Please allow location and try again — IN is marked only at the gym location.',false)},
 {enableHighAccuracy:true,timeout:15000});
}
byId('markBtn').onclick=()=>{markAttendance()};
// Auto exit watcher (only while the app is open and the member is IN)
const AUTO_EXIT_M=80,AUTO_EXIT_MS=90000;
let geoWatchId=null,geoTimer=null,outsideSince=0,autoExitBusy=false,geoPermState='';
function distClientM(lat,lng){
 const g=(S&&S.gym)||{lat:25.8279574,lng:71.4003976};
 const R=6371000,toRad=x=>x*Math.PI/180;
 const dLat=toRad(g.lat-lat),dLng=toRad(g.lng-lng);
 const a=Math.sin(dLat/2)**2+Math.cos(toRad(lat))*Math.cos(toRad(g.lat))*Math.sin(dLng/2)**2;
 return 2*R*Math.asin(Math.sqrt(a));
}
function stopAutoExit(){
 if(geoWatchId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(geoWatchId);
 geoWatchId=null;outsideSince=0;
 if(geoTimer){clearInterval(geoTimer);geoTimer=null}
}
async function doAutoExit(){
 if(autoExitBusy||!myOpenVisit())return;
 autoExitBusy=true;stopAutoExit();
 try{const d=await api({action:'attendance',memberId:S.me.id,out:true,auto:true});
  S=d.state;render();toastMsg('👋 You left the gym area — exit marked automatically. Great workout, see you tomorrow 💪');
 }catch(e){/* keep IN; the EXIT button still works from anywhere */}
 autoExitBusy=false;
}
function onGeoPos(pos){
 if(!myOpenVisit()){stopAutoExit();return}
 const d=distClientM(pos.coords.latitude,pos.coords.longitude);
 const acc=pos.coords.accuracy||0;
 const note=byId('autoExitNote');
 if(d>AUTO_EXIT_M&&acc<=60){
  if(!outsideSince)outsideSince=Date.now();
  if(note)note.textContent='📍 You seem to be outside the gym area ('+Math.round(d)+' m). Your exit will be marked automatically if you stay out.';
  if(Date.now()-outsideSince>=AUTO_EXIT_MS)doAutoExit();
 }else if(d<=60){
  outsideSince=0;
  if(note)note.textContent='📍 Location watch is ON while the app is open — you are at the gym. Exit marks automatically about 90 seconds after you leave the area.';
 }
}
function startAutoExitWatch(){
 if(geoWatchId!==null||!navigator.geolocation||!myOpenVisit())return;
 geoWatchId=navigator.geolocation.watchPosition(onGeoPos,()=>{},
  {enableHighAccuracy:true,maximumAge:10000,timeout:20000});
 // watchPosition may stay silent while standing still outside, so a
 // timer re-checks how long the member has been out.
 geoTimer=setInterval(()=>{if(outsideSince&&Date.now()-outsideSince>=AUTO_EXIT_MS)doAutoExit()},15000);
 // App reopened while still IN: check the current location right away.
 navigator.geolocation.getCurrentPosition(onGeoPos,()=>{},
  {enableHighAccuracy:true,maximumAge:10000,timeout:20000});
}
function syncAutoExit(){
 if(!me()||!myOpenVisit()){stopAutoExit();return}
 if(geoWatchId!==null)return;
 // Do not surprise the member with a location prompt just for opening
 // the app: watch only when location permission is already granted
 // (it is, if they marked IN from this phone). The EXIT button itself
 // never needs location.
 if(navigator.permissions&&navigator.permissions.query){
  navigator.permissions.query({name:'geolocation'}).then(p=>{
   geoPermState=p.state;
   if(p.state==='granted')startAutoExitWatch();
   p.onchange=()=>{geoPermState=p.state;if(p.state==='granted')startAutoExitWatch();else stopAutoExit()};
  }).catch(()=>startAutoExitWatch());
 }else startAutoExitWatch();
}
