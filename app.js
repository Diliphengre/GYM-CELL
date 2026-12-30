
let S=null,selected=null,authToken='';try{authToken=localStorage.getItem('gymcell-token')||''}catch(e){}
let adminData=null,editMaintId=null,editEquipId=null,pendingNoticeImage='',pendingNoticePdf=null,pendingComplaintImage='';
let workoutDay=null,adminWorkoutDay=null,myStreakId=null,pendingGalleryImage='';
let lastMainTab='profile',chatThreadId=null;
let adminPin='',adminToken='',pinEntry='',pinAttempts=0,pinLockUntil=0,pinLockTimer=null,adminIdleTimer=null,adminUnlocked=false,adminName='';
const photoImages={},photoLoading={};
let likedPhotos=[];try{likedPhotos=JSON.parse(localStorage.getItem('gymcell-photo-likes')||'[]')}catch(e){}
try{myStreakId=localStorage.getItem('gymcell-my-streak')||null}catch(e){}
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Mobile boxes: +91 is fixed inside the box, student types only the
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
function show(t,ok=true){
 let toast=$('toast');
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
async function api(body){
 const retryable=!body||['adminState','noticeAdd','noticeEdit','noticeDelete'].includes(body.action);
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await fetch('/api/state',{method:body?'POST':'GET',cache:'no-store',
    headers:{'Content-Type':'application/json',...(authToken?{Authorization:'Bearer '+authToken}:{})},
    body:body?JSON.stringify({...(authToken&&!body.token?{token:authToken}:{}),...body}):undefined});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.error||'Something went wrong. Please try again.');
   return d;
  }catch(e){
   const network=e instanceof TypeError;
   if(network&&retryable&&attempt===0){await new Promise(res=>setTimeout(res,900));continue}
   if(network)throw new Error('Network problem — the request could not reach the server. Please check your internet and try again. If a notice already appears in the list, do not post it again.');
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
const streakOfMember=id=>((S.studentStats||{})[id]||{}).streak||0;
function streakTag(id){const st=streakOfMember(id);if(!st)return '';
 const badge=badgeFor(st);
 return `<span class="tag streak">${st} 🔥</span>`+(badge?`<span class="tag badge">${badge}</span>`:'')}
// Today's Workout helpers (IST day)
const WO_DAYS=[['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']];
const todayKeyIST=()=>{const wd=new Date().toLocaleDateString('en-US',{timeZone:'Asia/Kolkata',weekday:'short'});
 return {Mon:'mon',Tue:'tue',Wed:'wed',Thu:'thu',Fri:'fri',Sat:'sat',Sun:'sun'}[wd]||'mon'};
function renderWorkout(){
 const plan=S.workout||{};const today=todayKeyIST();
 if(!workoutDay)workoutDay=today;
 const day=plan[workoutDay]||{title:'Workout',exercises:[]};
 const dayName=(WO_DAYS.find(d=>d[0]===workoutDay)||[])[1]||'';
 $('workoutBox').innerHTML=`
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
// My Streak card (Snapchat-style): big flame, week circles, next-badge progress
function renderMyStreak(){
 const box=$('myStreak');if(!box)return;
 if(!S.members.length){box.innerHTML='';return}
 if(me())myStreakId=S.me.id;
 if(!myStreakId||!S.members.some(m=>m.id===myStreakId))myStreakId=S.members[0].id;
 const m=S.members.find(x=>x.id===myStreakId);
 const st=(S.studentStats||{})[m.id]||{streak:0,bestStreak:0,week:[],todayIndex:0,todayDone:false};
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
 <label style="text-align:left">Select your name</label>
 <select id="myStreakSelect" onchange="pickMyStreak(this.value)">
 ${S.members.map(x=>`<option value="${esc(x.id)}" ${x.id===m.id?'selected':''}>${esc(x.name)}</option>`).join('')}
 </select>
 <div style="margin-top:12px"><span class="ms-flame ${flameCls}">🔥</span></div>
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
 <span class="muted">Best streak: <b>${st.bestStreak||0} 🔥</b> • Total visit days: <b>${st.days||0}</b></span></div>
 </div>`;
}
function pickMyStreak(id){myStreakId=id;try{localStorage.setItem('gymcell-my-streak',id)}catch(e){}renderMyStreak()}
function renderStreakChampions(){
 const list=S.streakChampions||[];
 $('streakChampions').innerHTML=`<div class="card"><b>🔥 Streak Champions</b>
 <br><span class="muted">Longest current streak — come every day and keep the flame burning!</span>
 ${list.length?list.map((x,i)=>`<div class="lb-row"><div class="lb-rank ${i<3?'r'+(i+1):''}">${i+1}</div>
  <div class="lb-main"><b>${esc(x.name)}</b><br>${batchTag(x.batch)}<span class="tag">${esc(x.shift)} shift</span>${badgeFor(x.streak)?`<span class="tag badge">${badgeFor(x.streak)}</span>`:''}</div>
  <div class="lb-days" style="font-size:19px">${esc(x.streak)} 🔥<span>${x.streak===1?'day':'days'} streak</span></div></div>`).join('')
 :'<p class="muted">No streaks yet. Mark your attendance today and become the first Streak Champion! 🔥</p>'}
 </div>`;
}
// Life effect: stat number pops when its value changes (incl. auto-refresh)
function setStat(id,val){const el=$(id),v=String(val);if(el.textContent!==v){el.textContent=v;el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')}}
function memberCard(m,clickable){const o=openVisit(m.id);return `<div class="card ${selected===m.id?'sel':''}" ${clickable?`onclick="selectMember('${m.id}')" style="cursor:pointer"`:''}>
${avatarHtml(m,'member-ava')}<b>${esc(m.name)}</b> ${o?'<span class="tag" style="background:#dff3e6;color:#0b5c30">IN since '+fmt(o.inAt)+'</span>':''}<br>
${batchTag(m.batch)}<span class="tag">${esc(m.shift)} shift</span><span class="tag">${esc(m.designation)}</span>${streakTag(m.id)}
${clickable?`<div class="qr" id="qr-${m.id}"></div><p class="muted" style="text-align:center">Your QR — scan to open the app with your name selected</p>`:''}</div>`}
function drawQr(id,text,size=150){const el=$(id);if(el&&window.QRCode&&!el.dataset.done){el.dataset.done=1;new QRCode(el,{text,width:size,height:size})}}
// Feedback App share QR — Instagram nametag style: round dots, rounded
// finder corners, maroon-red gradient and the GYM CELL logo in the middle.
// Error correction stays at level H so it still scans with the logo.
function drawFancyAppQr(){
 const el=$('appQr');if(!el||el.dataset.done)return;
 const text='https://gym-cell-gmc-barmer.vercel.app';
 if(!window.QRCode){return}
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
function goJoinLogin(){showSection('profile');$('profile').scrollIntoView({behavior:'smooth',block:'start'});
 setTimeout(()=>{const el=me()?$('loggedInBox'):$('lPhone');if(el)el.scrollIntoView({behavior:'smooth',block:'center'})},350)}
async function doLogin(){
 const phone=phoneDigits($('lPhone').value),memberPin=$('lPin').value.trim();
 if(phone.length!==10)return show('Enter your 10-digit mobile number after +91.',false);
 if(!/^\d{4}$/.test(memberPin))return show('Enter your 4-digit PIN.',false);
 try{const d=await api({action:'login',phone,memberPin});
  authToken=d.token;try{localStorage.setItem('gymcell-token',authToken)}catch(e){}
  S=d.state;selected=S.me?S.me.id:null;$('lPin').value='';render();
  show('✅ Welcome, '+(S.me?S.me.name:'member')+'! You are logged in.');
 }catch(e){show(e.message,false)}
}
async function doLogout(){
 try{const d=await api({action:'logout'});if(d.state)S=d.state}catch(e){}
 authToken='';selected=null;profileFormDirty=false;closeChatThread();try{localStorage.removeItem('gymcell-token')}catch(e){}
 if($('profile'))showSection('profile');
 render();show('Logged out. Member data is now hidden on this device.');
}
function applyLocks(){
 const locked=!me();
 ['attendance','gallery','chat','members','records'].forEach(id=>{const el=$(id);if(el)el.classList.toggle('locked',locked)});
 const jw=$('joinLoginWrap');if(jw)jw.style.display=me()?'none':'';
 const lb=$('loggedInBox'),lf=$('loginForm');
 if(lb&&lf){lb.style.display=me()?'':'none';lf.style.display=me()?'none':'';
  if(me())$('loggedInText').textContent='✅ Logged in as '+S.me.name+(S.me.batch?' • Batch '+S.me.batch:'')+' • '+S.me.shift+' shift. Your login stays saved on this device for 30 days.'}
 const pa=$('gPostingAs');
 if(pa)pa.textContent=me()?('Posting as '+S.me.name+'. Your pic appears in the Gallery right away and disappears after 24 hours.')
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
 $('profile').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderProfile(){
 const box=$('profileBox');if(!box)return;
 if(!me()){box.innerHTML='<div class="card profile-hero"><div class="profile-avatar"><img src="logo.jpg" alt="GYM CELL logo"></div><div class="profile-name">Welcome to GYM CELL</div><p class="muted" style="margin:6px 0 0">Already a member? Login below. New here? Send a join request below — after approval your profile, streak and attendance will show here.</p></div>';return}
 const m=S.me,st=(S.studentStats||{})[m.id]||{};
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
  <div class="profile-avatar">${m.hasPic?`<img data-pic-id="${esc(m.id)}" data-pic-v="${esc(m.picUpdatedAt||'')}" alt="Profile photo">`:esc(initialOf(m.name))}</div>
  <div class="row" style="justify-content:center;margin:4px 0 10px">
   <button class="btn small green" onclick="document.getElementById('picCamera').click()">📷 ${m.hasPic?'Change photo':'Add profile pic'}</button>
   <button class="btn small grey" onclick="document.getElementById('picGallery').click()">🖼️ Gallery</button>
   ${m.hasPic?'<button class="btn small" onclick="removeProfilePic()">Remove photo</button>':''}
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
   <div class="profile-row"><span class="pr-label">Streak</span><span class="pr-value">${st.streak||0} 🔥 (best ${st.bestStreak||0})</span></div>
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
 <button class="btn grey" onclick="doLogout()">Logout</button>`;
 if(window.loadProfilePics)loadProfilePics();
}
async function sendProfileUpdate(){
 const pe=phoneError($('pPhone').value);if(pe)return show(pe,false);
 const body={action:'profileUpdateRequest',name:$('pName').value.trim(),phone:phoneDigits($('pPhone').value),
  batch:$('pBatch').value.trim(),shift:$('pShift').value,designation:$('pDesig').value.trim()};
 try{const d=await api(body);if(d.state)S=d.state;profileFormDirty=false;render();renderProfile();
  show('✅ Update request sent to the Admin Panel. Your details will change after approval.');
 }catch(e){show(e.message,false)}
}
async function cancelProfileUpdate(){
 if(!confirm('Cancel your pending profile update request?'))return;
 try{const d=await api({action:'profileUpdateCancel'});if(d.state)S=d.state;profileFormDirty=false;render();renderProfile();
  show('Profile update request cancelled.');
 }catch(e){show(e.message,false)}
}
function render(){
 const today=new Date().toDateString();
 const tv=S.visits.filter(v=>new Date(v.inAt).toDateString()===today);
 if(me())selected=S.me.id;
 applyLocks();
 const cnt=S.counts||{};
 setStat('totalMembers',cnt.totalMembers??S.members.length);
 setStat('insideCount',cnt.inside??S.visits.filter(v=>!v.outAt).length);
 setStat('inToday',cnt.entriesToday??tv.length);setStat('outToday',cnt.exitsToday??tv.filter(v=>v.outAt).length);
 const q=$('search').value.trim().toLowerCase();
 const list=me()?S.members.filter(m=>m.id===S.me.id):[];
 $('memberList').innerHTML=list.length?list.map(m=>memberCard(m,true)).join(''):'<p class="muted">No member found. New here? Join from the Profile tab first.</p>';
 list.forEach(m=>drawQr('qr-'+m.id,location.origin+'/?member='+m.id,130));
 const inside=S.visits.filter(v=>!v.outAt);
 $('insideList').innerHTML=inside.length?inside.map(v=>{const m=S.members.find(x=>x.id===v.memberId);return `<div class="card"><b>${esc(m?m.name:'Member')}</b><br><span class="muted">In at ${fmt(v.inAt)}</span></div>`}).join(''):'<p class="muted">Nobody is inside right now.</p>';
 $('history').innerHTML=tv.length?[...tv].reverse().map(v=>{const m=S.members.find(x=>x.id===v.memberId);return `<div class="card"><b>${esc(m?m.name:'Member')}</b><br><span class="muted">In: ${fmt(v.inAt)} &nbsp;•&nbsp; Out: ${fmt(v.outAt)}${v.autoOut?' (auto)':''}</span></div>`}).join(''):'<p class="muted">No entries today yet.</p>';
 $('fBatch').innerHTML=batchOptions($('fBatch').value);
 const fm=S.members.filter(m=>batchMatch(m,$('fBatch').value)&&(!$('fShift').value||m.shift===$('fShift').value));
 $('membersHeading').textContent=`Members (${S.members.length})`;
 $('membersShowing').textContent=`Showing ${fm.length} of ${S.members.length} members`;
 $('allMembers').innerHTML=fm.length?fm.map(m=>memberCard(m,false)).join(''):(S.members.length?'<p class="muted">No members match this filter.</p>':'<p class="muted">No members yet.</p>');
 $('noticeList').innerHTML=S.notices.length?S.notices.map(n=>`<div class="card${n.pinned?' pinned-notice':''}">${n.pinned?'<span class="pin-badge">📌 Pinned</span>':''}<b>${esc(n.title)}</b><p>${esc(n.message)}</p>${n.image?`<img class="notice-img" src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}${n.pdf?pdfCardHtml(n):''}<span class="muted">Posted by ${esc(n.postedBy||n.by)} • ${fmt(n.createdAt)}${n.image?' • Tap image to enlarge':''}</span></div>`).join(''):'<p class="muted">No notices yet.</p>';
 $('waBox').innerHTML=S.settings.whatsappLink?`<a class="btn green" style="display:block;text-align:center;text-decoration:none" href="${esc(S.settings.whatsappLink)}" target="_blank" rel="noopener">Join WhatsApp Group</a>`:'<p class="muted">WhatsApp group link coming soon.</p>';
 drawFancyAppQr();
 renderMyAttendance();updateMarkBtn();syncAutoExit();
 renderWorkout();renderGallery();renderChatList();renderRecords();renderMaintenance();renderEquipment();updateAdminBadge();
 // Profile pehle render karo, phir photo load karo — ulta karne par
 // profile ki nayi <img> bina src ke reh jati thi aur photo live nahi
 // dikhti thi (Dilip, 2026-12-30: "Photo add krne par live show nhi ho rha h").
 if($('profile')&&$('profile').classList.contains('on')&&!profileFormDirty)renderProfile();
 if(window.loadProfilePics)loadProfilePics();
 checkReminder();
}
const fmtDate=t=>t?new Date(t).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'—';
function renderLeaderboard(){
 const list=S.leaderboard||[];
 const month=new Date().toLocaleDateString('en-IN',{month:'long',year:'numeric'});
 $('leaderboard').innerHTML=`<div class="card"><b>Regular Students — This Month</b>
 <br><span class="muted">${esc(month)} • Most visit days this month</span>
 ${list.length?list.map((x,i)=>`<div class="lb-row"><div class="lb-rank ${i<3?'r'+(i+1):''}">${i+1}</div>
  <div class="lb-main"><b>${esc(x.name)}</b><br>${batchTag(x.batch)}<span class="tag">${esc(x.shift)} shift</span>${x.streak?`<span class="tag streak">${esc(x.streak)} 🔥</span>`:''}${badgeFor(x.streak||0)?`<span class="tag badge">${badgeFor(x.streak)}</span>`:''}</div>
  <div class="lb-days">${esc(x.days)} ${x.days===1?'day':'days'}<span>${esc(x.entries)} ${x.entries===1?'entry':'entries'}</span></div></div>`).join('')
 :'<p class="muted">No visits yet this month. Be the first regular student!</p>'}
 </div>`;
}
function renderRecords(){
 renderMyStreak();
 renderLeaderboard();
 renderStreakChampions();
 const stats=S.studentStats||{};
 const batches=[...new Set(S.members.map(m=>m.batch).filter(Boolean))].sort();
 const hasNoBatch=S.members.some(m=>!m.batch);
 $('rBatch').innerHTML=batchOptions($('rBatch').value);
 const reportRow=(label,ms)=>{const days=ms.reduce((a,m)=>a+((stats[m.id]||{}).days||0),0);
  return `<tr><td><b>${esc(label)}</b></td><td>${ms.length}</td><td>${ms.filter(m=>m.shift==='Morning').length}</td><td>${ms.filter(m=>m.shift==='Evening').length}</td><td>${days}</td></tr>`};
 $('batchReport').innerHTML=(batches.length||hasNoBatch)?`<div class="card"><b>Batch-wise report</b><table class="batch-table">
 <colgroup><col style="width:22%"><col style="width:21%"><col style="width:20%"><col style="width:20%"><col style="width:17%"></colgroup>
 <tr><th>Batch</th><th>Students</th><th>Morning</th><th>Evening</th><th>Total visit days</th></tr>
 ${batches.map(b=>reportRow(b,S.members.filter(m=>m.batch===b))).join('')}
 ${hasNoBatch?reportRow('No batch',S.members.filter(m=>!m.batch)):''}
 </table></div>`:'<p class="muted">No students yet.</p>';
 const q=$('rSearch').value.trim().toLowerCase();
 const list=S.members.filter(m=>batchMatch(m,$('rBatch').value)&&(!q||m.name.toLowerCase().includes(q)))
  .sort((a,b)=>(a.batch||'~').localeCompare(b.batch||'~')||a.name.localeCompare(b.name));
 $('studentRecords').innerHTML=list.length?list.map(m=>{const st=stats[m.id]||{days:0,totalVisits:0,lastVisit:null};
  return `<div class="card"><b>${esc(m.name)}</b><br>
  ${batchTag(m.batch)}<span class="tag">${esc(m.shift)} shift</span><span class="tag">${esc(m.designation)}</span>${streakTag(m.id)}
  <br><span class="muted">Joined: ${fmtDate(m.createdAt)} • Days visited: <b>${st.days}</b> • Total entries: ${st.totalVisits} • Last visit: ${st.lastVisit?fmt(st.lastVisit):'Never'}<br>Streak: <b>${st.streak||0} 🔥</b>${badgeFor(st.streak||0)?' • '+badgeFor(st.streak):''} • Best streak: <b>${st.bestStreak||0} 🔥</b></span></div>`}).join('')
  :'<p class="muted">No student record found.</p>';
}
function renderMaintenance(){
 fillComplaintForm();
 $('equipmentOptions').innerHTML=(S.equipment||[]).map(e=>`<option value="${esc(e.name)}">`).join('');
 const list=S.maintenance||[];
 const pending=list.filter(m=>m.status!=='Done').length;
 $('maintenanceList').innerHTML=(list.length?`<p class="muted">${pending} pending • ${list.length-pending} done</p>`:'')
  +(list.length?list.map(m=>`<div class="card"><b>${esc(m.title)}</b>
   <span class="tag ${m.status==='Done'?'green':'amber'}">${esc(m.status)}</span>${m.type?`<span class="tag ${m.type==='demand'?'':'red'}">${m.type==='demand'?'Demand':'Complaint'}</span>`:''}
   ${m.description?`<p>${esc(m.description)}</p>`:''}
   ${m.image?`<img class="notice-img" src="${esc(m.image)}" alt="${esc(m.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
   <span class="muted">Date: ${esc(m.date||fmtDate(m.createdAt))}${m.reportedBy?' • Reported by '+esc(m.reportedBy):''}${m.image?' • Tap photo to enlarge':''}</span></div>`).join('')
  :'<p class="muted">No maintenance entries yet.</p>');
}
function renderEquipment(){
 const list=S.equipment||[];
 const cls=c=>c==='Good'?'green':(c==='Out of Order'?'red':'amber');
 $('equipmentList').innerHTML=list.length?list.map(e=>`<div class="card"><b>${esc(e.name)}</b>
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
 $('galleryFeed').innerHTML=list.length?`<div class="gallery-grid">${list.map(ph=>`
 <div class="photo-card">
 ${photoImages[ph.id]?`<img src="${photoImages[ph.id]}" alt="Gym pic by ${esc(ph.name)}" loading="lazy" onclick="openNoticeImage(this.src)">`:`<div class="photo-ph" id="ph-${esc(ph.id)}">📸 Loading…</div>`}
 <div class="photo-meta"><b>${esc(ph.name)}</b>
 ${ph.caption?`<div class="photo-cap">${esc(ph.caption)}</div>`:''}
 <span class="muted">${fmt(ph.createdAt)}</span>
 <div class="photo-row"><button class="like-btn ${likedPhotos.includes(ph.id)?'liked':''}" onclick="togglePhotoLike('${esc(ph.id)}')">❤️ ${esc(ph.likes||0)}</button>
 <span class="photo-left">${photoTimeLeft(ph)}</span></div>
 </div></div>`).join('')}</div>`
 :'<p class="muted">No pics yet. Be the first to post your gym pic! 📸</p>';
 const gb=$('galleryBadge');if(gb){gb.textContent=list.length;gb.style.display=list.length?'':'none'}
 if($('gallery').classList.contains('on'))loadPhotoImages();
}
async function loadPhotoImages(){
 for(const ph of [...(S.photos||[]),...((adminUnlocked&&adminData&&adminData.photos)||[])]){
  if(photoImages[ph.id]||photoLoading[ph.id])continue;
  photoLoading[ph.id]=1;
  try{
   let d;
   try{d=await api({action:'photoGet',id:ph.id,...(adminUnlocked?{pin:pin()}:{})})}
   catch(e1){await new Promise(r=>setTimeout(r,800));d=await api({action:'photoGet',id:ph.id,...(adminUnlocked?{pin:pin()}:{})})}
   photoImages[ph.id]=d.image;
   const el=$('ph-'+ph.id);
   if(el){const img=document.createElement('img');img.src=d.image;img.alt='Gym pic by '+ph.name;
    img.loading='lazy';img.onclick=()=>openNoticeImage(d.image);el.replaceWith(img)}
   document.querySelectorAll('[data-photo-thumb="'+ph.id+'"]').forEach(t=>{t.src=d.image});
  }catch(e){const el=$('ph-'+ph.id);if(el)el.textContent='📸 Loading…'}
  delete photoLoading[ph.id];
 }
}
async function togglePhotoLike(id){
 const liked=likedPhotos.includes(id);
 const ph=(S.photos||[]).find(x=>x.id===id);if(!ph)return;
 likedPhotos=liked?likedPhotos.filter(x=>x!==id):[...likedPhotos,id];
 try{localStorage.setItem('gymcell-photo-likes',JSON.stringify(likedPhotos))}catch(e){}
 ph.likes=Math.max(0,(ph.likes||0)+(liked?-1:1));renderGallery();
 try{const d=await api({action:'photoLike',id,delta:liked?-1:1});ph.likes=d.likes;renderGallery()}
 catch(e){show(e.message,false)}
}
async function galleryPhotoChosen(input){
 const file=input.files&&input.files[0];if(!file)return;
 $('gPhotoPreview').innerHTML='<p class="muted">Compressing photo…</p>';
 try{
  pendingGalleryImage=await fileToNoticeImage(file,800,260000);
  $('gPhotoPreview').innerHTML=`<img src="${pendingGalleryImage}" alt="Selected photo preview">
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearGalleryPhoto()">Remove photo</button></div>
  <p class="muted">Photo is ready. When you post it, it will appear in the Gallery right away.</p>`;
 }catch(e){pendingGalleryImage='';input.value='';$('gPhotoPreview').innerHTML='';show(e.message,false)}
}
function clearGalleryPhoto(){pendingGalleryImage='';['gCamera','gPick'].forEach(id=>{const i=$(id);if(i)i.value=''});const p=$('gPhotoPreview');if(p)p.innerHTML=''}
async function sendPhoto(){
 if(!me()){show('Members only. Please join and login to post a pic.',false);goJoinLogin();return}
 if(!pendingGalleryImage){show('Please take a photo or choose one from your gallery first.',false);return}
 const postedImage=pendingGalleryImage;
 try{const d=await api({action:'photoAdd',caption:$('gCaption').value,image:postedImage});
  S=d.state;
  // Nayi photo turant feed mein dikhe: apni bheji hui image hi cache
  // mein rakh do, server se dobara load hone ka intezaar na ho.
  const mine=(S.photos||[]).find(ph=>me()&&ph.memberId===S.me.id);
  if(mine)photoImages[mine.id]=postedImage;
  render();$('gCaption').value='';clearGalleryPhoto();
  show('✅ Photo updated — live in the Gallery! It will disappear after 24 hours.');
 }catch(e){show(e.message,false)}
}

// Chat code lives in chat.js (loaded after app.js).
function selectMember(id){selected=id;render();window.scrollTo({top:0,behavior:'smooth'})}
function checkReminder(){
 const long=S.visits.filter(v=>!v.outAt&&Date.now()-new Date(v.inAt)>3*3600*1000);
 const b=$('reminder');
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
function fmtDuration(ms){const m=Math.max(0,Math.floor(ms/60000));const h=Math.floor(m/60);
 return h?h+' h '+(m%60)+' min':m+' min'}
function updateMarkBtn(){
 const b=$('markBtn');if(!b)return;
 const o=myOpenVisit();
 b.classList.toggle('exit',!!o);
 b.textContent=o?'🚪 EXIT / MARK OUT':'✅ MARK ATTENDANCE';
 const hint=$('markHint');
 if(hint)hint.textContent=!me()?'Members only — join and login first, then mark IN at the gym (within 50 m).'
  :o?('You are IN since '+fmt(o.inAt)+', '+S.me.name+'. Tap EXIT / MARK OUT when you leave — exit works from anywhere, no location needed.')
  :('Tap the button to mark IN, '+S.me.name+'. Location must be within 50 m of the gym.');
}
function renderMyAttendance(){
 const box=$('myAttendance');if(!box)return;
 if(!me()){box.innerHTML='';return}
 const o=myOpenVisit();
 if(o){
  box.innerHTML=`<div class="my-att"><div class="my-att-status"><span class="in-dot"></span>You are IN</div>
  <p class="my-att-note">${esc(S.me.name)} • In since ${fmt(o.inAt)} • ${fmtDuration(Date.now()-new Date(o.inAt))} in the gym</p>
  <button class="exit-btn" id="exitBtn" onclick="markAttendance()">🚪 EXIT / MARK OUT</button>
  <p class="my-att-note">Exit can be marked from anywhere — no location needed. If you leave the gym area with the app open, your exit is marked automatically.</p>
  <p class="my-att-note" id="autoExitNote"></p></div>`;
 }else{
  box.innerHTML=`<div class="my-att out"><div class="my-att-status">You are not IN yet</div>
  <p class="my-att-note">${esc(S.me.name)} • Mark IN when you reach the gym.</p>
  <button class="in-btn" id="inBtn" onclick="markAttendance()">✅ MARK IN</button>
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
 if(!me()){show('Members only. Please join and login first to mark attendance.',false);goJoinLogin();return}
 if(markingAttendance)return;
 selected=S.me.id;
 const o=myOpenVisit();
 if(o){ // EXIT — no location check, works from anywhere
  markingAttendance=true;
  const btn=$('exitBtn');if(btn){btn.disabled=true;btn.textContent='Marking exit…'}
  const inAt=o.inAt;
  try{const d=await api({action:'attendance',memberId:selected,out:true});
   S=d.state;render();show(cheerOutMessage(d.member,Date.now()-new Date(inAt)));
  }catch(e){show(e.message,false);render()}
  markingAttendance=false;return;
 }
 if(!navigator.geolocation)return show('Location is not available on this device. Marking IN needs your location.',false);
 markingAttendance=true;
 const btn=$('inBtn');if(btn){btn.disabled=true;btn.textContent='📍 Checking location…'}
 $('markBtn').textContent='📍 Checking location…';
 navigator.geolocation.getCurrentPosition(async pos=>{
   const prevStreak=streakOfMember(selected);
   try{const d=await api({action:'attendance',memberId:selected,lat:pos.coords.latitude,lng:pos.coords.longitude});
     S=d.state;render();show(cheerInMessage(d.member,prevStreak));
   }catch(e){show(e.message,false);render()}
   markingAttendance=false;
 },()=>{markingAttendance=false;render();show('Location permission is needed to mark IN. Please allow location and try again — IN is marked only at the gym location.',false)},
 {enableHighAccuracy:true,timeout:15000});
}
$('markBtn').onclick=()=>{markAttendance()};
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
  S=d.state;render();show('👋 You left the gym area — exit marked automatically. Great workout, see you tomorrow 💪');
 }catch(e){/* keep IN; the EXIT button still works from anywhere */}
 autoExitBusy=false;
}
function onGeoPos(pos){
 if(!myOpenVisit()){stopAutoExit();return}
 const d=distClientM(pos.coords.latitude,pos.coords.longitude);
 const acc=pos.coords.accuracy||0;
 const note=$('autoExitNote');
 if(d>AUTO_EXIT_M&&acc<=60){
  if(!outsideSince)outsideSince=Date.now();
  if(note)note.textContent='📍 You seem to be outside the gym area ('+Math.round(d)+' m). Your exit will be marked automatically if you stay out.';
  if(Date.now()-outsideSince>=AUTO_EXIT_MS)doAutoExit();
 }else if(d<=60){
  outsideSince=0;
  if(note)note.textContent='';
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
async function sendJoin(){
 const pe=phoneError($('jPhone').value);if(pe)return show(pe,false);
 if(!/^\d{4}$/.test($('jPin').value.trim()))return show('Create a 4-digit PIN (numbers only). You will use it with your mobile number to login.',false);
 try{const d=await api({action:'join',name:$('jName').value,batch:$('jBatch').value,shift:$('jShift').value,designation:$('jDesig').value,phone:phoneDigits($('jPhone').value),memberPin:$('jPin').value.trim()});
  S=d.state;render();$('jPin').value='';show('✅ Join request sent. The IC Gym Cell or the Principal will approve it. After approval, login with your mobile number and PIN.');
 }catch(e){show(e.message,false)}
}
// Secure Admin Panel: PIN lives only in memory (never shown, never saved),
// phone-lock style number pad, wrong-PIN shake, 5 wrong tries = 30s wait,
// Lock button + 5-minute idle auto-lock.
const pin=()=>adminPin;
function renderPinDots(){
 const n=Math.max(6,pinEntry.length);
 $('pinDots').innerHTML=Array.from({length:n},(_,i)=>`<span class="pin-dot ${i<pinEntry.length?'full':''}"></span>`).join('');
}
function pinMsg(t){$('pinMsg').textContent=t||''}
function pinPadLocked(){return Date.now()<pinLockUntil}
function refreshPinPad(){
 const locked=pinPadLocked();
 document.querySelectorAll('#pinPad .pin-key').forEach(b=>b.disabled=locked);
 if(locked){const sec=Math.ceil((pinLockUntil-Date.now())/1000);
  pinMsg('⛔ Too many wrong tries. Wait '+sec+' seconds, then try again.')}
}
function pinKey(d){
 if(adminUnlocked||pinPadLocked())return;
 if(pinEntry.length>=12)return;
 pinEntry+=d;pinMsg('');renderPinDots();buzzTick();
 if(pinEntry.length>=6)submitPin();
}
function pinBack(){
 if(adminUnlocked||pinPadLocked())return;
 pinEntry=pinEntry.slice(0,-1);renderPinDots();
}
async function submitPin(){
 if(adminUnlocked||pinPadLocked())return;
 if(!pinEntry){pinMsg('Enter your 6-digit PIN.');return}
 const entered=pinEntry;
 try{
  adminData=await api({action:'adminState',pin:entered});
  adminPin=entered;adminToken='';pinEntry='';pinAttempts=0;adminUnlocked=true;
  $('adminLock').style.display='none';$('adminPanelWrap').style.display='';
  renderPinDots();pinMsg('');renderAdmin();armAdminIdle();askAdminWho();
 }catch(e){
  pinEntry='';renderPinDots();
  const dots=$('pinDots');dots.classList.remove('shake');void dots.offsetWidth;dots.classList.add('shake');buzzErr();
  if(/Wrong admin PIN/i.test(e.message)){
   pinAttempts++;
   if(pinAttempts>=5){pinAttempts=0;pinLockUntil=Date.now()+30000;
    clearInterval(pinLockTimer);
    pinLockTimer=setInterval(()=>{refreshPinPad();if(!pinPadLocked()){clearInterval(pinLockTimer);pinMsg('You can try again now.');refreshPinPad()}},500);
    refreshPinPad();
   }else pinMsg('❌ Incorrect PIN. Please try again. ('+pinAttempts+'/5)');
  }else pinMsg(e.message);
 }
}
function lockAdmin(manual){
 adminPin='';adminToken='';pinEntry='';adminData=null;adminUnlocked=false;adminName='';
 const whoO=$('whoOverlay');if(whoO)whoO.classList.remove('open');updateAdminWhoLine();
 clearTimeout(adminIdleTimer);
 $('adminBox').innerHTML='';
 $('adminPanelWrap').style.display='none';$('adminLock').style.display='';
 bioAutoTried=false;
 updateAdminBadge();
 renderPinDots();refreshPinPad();refreshWebauthnButton(true);
 if(manual)show('🔒 Admin Panel locked.');
}
function askAdminWho(){const o=$('whoOverlay');if(o)o.classList.add('open')}
function updateAdminWhoLine(){const el=$('adminWhoLine');if(el)el.textContent=adminName?('You are in as '+adminName+' • locks after 5 minutes of inactivity'):'It will lock automatically after 5 minutes of inactivity'}
function chooseAdminWho(name){adminName=String(name||'').trim().slice(0,60);if(!adminName)return;
 const o=$('whoOverlay');if(o)o.classList.remove('open');updateAdminWhoLine();buzzTick();
 show('👋 Welcome, '+adminName+'. Approvals will show “Approved by '+adminName+'”.')}
function armAdminIdle(){
 clearTimeout(adminIdleTimer);
 if(!adminUnlocked)return;
 adminIdleTimer=setTimeout(()=>{if(adminUnlocked){lockAdmin(false);
  show('🔒 Admin Panel locked automatically after 5 minutes of inactivity. Enter your PIN to open it again.',false)}},5*60*1000);
}
['pointerdown','keydown','input'].forEach(ev=>document.addEventListener(ev,()=>{if(adminUnlocked)armAdminIdle()},{passive:true}));
document.addEventListener('keydown',e=>{
 if(adminUnlocked||!$('admin').classList.contains('on'))return;
 const ae=document.activeElement;
 if(ae&&['INPUT','TEXTAREA','SELECT'].includes(ae.tagName))return;
 if(/^[0-9]$/.test(e.key))pinKey(e.key);
 else if(e.key==='Backspace')pinBack();
 else if(e.key==='Enter')submitPin();
});
// Fingerprint / Face ID (WebAuthn passkey). PIN always stays as backup.
// iPhone Safari only opens Face ID straight from a tap, so the options
// (challenge) are fetched BEFORE the tap and the button calls
// navigator.credentials directly — no prompt(), no fetch in between.
const b64urlToBuf=v=>{const b=atob(String(v).replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-String(v).length%4)%4));
 const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer};
const bufToB64url=buf=>{const a=new Uint8Array(buf);let s='';a.forEach(x=>s+=String.fromCharCode(x));
 return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const webauthnSupported=()=>!!(window.PublicKeyCredential&&navigator.credentials&&window.isSecureContext);
const isAppleDevice=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const bioName=()=>isAppleDevice()?'Face ID':'Fingerprint';
const bioNameFull=()=>isAppleDevice()?'Face ID / Fingerprint':'Fingerprint / Face ID';
function bioDeviceLabel(){
 const ua=navigator.userAgent;
 const dev=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android phone':'This device';
 const br=/CriOS|Chrome/.test(ua)?'Chrome':/FxiOS|Firefox/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'Browser';
 return dev+' — '+br;
}
const FACE_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 10h.01M15 10h.01M9.5 15.2c.7.7 1.6 1.1 2.5 1.1s1.8-.4 2.5-1.1M12 10.5v2.2"/></svg>';
const FINGER_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11a3 3 0 0 1 3 3c0 2.2-.3 4.3-.9 6.3M9 14c0 2.6-.4 5-1.1 7.2M12 8a6 6 0 0 1 6 6c0 1.7-.1 3.3-.4 4.9M6 14c0 1.9-.2 3.7-.6 5.4M12 5a9 9 0 0 1 9 9M3 14a9 9 0 0 1 2.2-6"/></svg>';
const bioIcons=()=>'<span class="bio-ic">'+FACE_ICON+FINGER_ICON+'</span>';
const bioPill=(onclick,id)=>'<button class="bio-pill"'+(id?' id="'+id+'"':'')+' onclick="'+onclick+'">'+bioIcons()+'<span>Biometrics</span></button>';
let preparedReg=null,preparedAuth=null,bioAutoTried=false,bioBusy=false;
async function platformAuthAvailable(){
 if(!webauthnSupported())return false;
 try{return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()}catch(e){return false}
}
function waError(e,setup){
 const name=e&&e.name;
 if(name==='NotAllowedError')return bioName()+(setup?' setup was cancelled or timed out. Tap Enable again and approve '+bioName()+' right away.':' was cancelled or timed out. Tap the button and approve '+bioName()+' right away, or use your PIN.');
 if(name==='InvalidStateError')return 'This device is already set up for '+bioNameFull()+'. Lock the panel and open it with '+bioName()+'.';
 if(name==='NotSupportedError'||name==='SecurityError')return bioNameFull()+' is not available in this app/browser. Please open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone and '+(setup?'enable it there.':'use it there.')+' Your PIN still works here.';
 if(name==='AbortError')return bioName()+' was stopped. Please try again or use your PIN.';
 return (e&&e.message)||(setup?'Setup failed. Please try again.':bioName()+' failed. Please use your PIN.');
}
function copySiteLink(){
 const link=location.origin+'/';
 const done=()=>show('🔗 Website link copied. Paste it in '+(isAppleDevice()?'Safari':'Chrome')+' and open the Admin Panel there.');
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link).then(done).catch(()=>show('Open this link in '+(isAppleDevice()?'Safari':'Chrome')+': '+link,false));
 else show('Open this link in '+(isAppleDevice()?'Safari':'Chrome')+': '+link,false);
}
function bioUnsupportedHtml(){
 return '<div class="bio-note">'+bioIcons()+'<p><b>'+bioNameFull()+' is not available in this app.</b><br>Open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone to use '+bioName()+'. Your PIN works here.</p>'
  +'<button class="btn small grey" onclick="copySiteLink()">Copy website link</button></div>';
}
async function refreshWebauthnButton(auto){
 const box=$('webauthnBox');if(!box)return;
 if(!await platformAuthAvailable()){preparedAuth=null;box.innerHTML=bioPill('bioUnsupportedTap()');return}
 try{
  const d=await api({action:'adminAuthOptions'});
  if(d.hasCreds){
   const pk=d.publicKey;
   pk.challenge=b64urlToBuf(pk.challenge);
   pk.allowCredentials=(pk.allowCredentials||[]).map(c=>({type:'public-key',id:b64urlToBuf(c.id),transports:['internal']}));
   preparedAuth={pk,at:Date.now()};
   box.innerHTML=bioPill('adminFingerprint()','bioBtn');
   // Auto-start Face ID once when the PIN screen opens (only if this
   // refresh came from opening/locking, never after a cancel).
   if(auto&&!bioAutoTried&&!adminUnlocked&&$('admin').classList.contains('on')){
    bioAutoTried=true;
    setTimeout(()=>{if(!adminUnlocked&&preparedAuth)adminFingerprint()},350);
   }
  }else{
   preparedAuth=null;
   box.innerHTML=bioPill('bioNotSetUp()');
  }
 }catch(e){box.innerHTML=bioPill('refreshWebauthnButton(true)')}
}
function bioNotSetUp(){
 show('🔐 '+bioName()+' is not set up yet. First open the Admin Panel with your PIN, then tap "Enable '+bioNameFull()+'" inside the panel.',false);
 pinMsg('Enter your PIN once, then enable '+bioName()+' inside the Admin Panel.');
}
function bioUnsupportedTap(){
 const msg=bioNameFull()+' is not available in this app/browser. Please open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone to use '+bioName()+'. Your PIN works here.';
 show('🔐 '+msg,false);pinMsg(msg);
}
function bioSetBusy(busy,label){
 bioBusy=busy;
 const btn=$('bioBtn');
 if(btn){btn.disabled=busy;btn.classList.toggle('busy',busy)}
 if(busy)pinMsg('🔐 Checking '+bioName()+'… look at your phone.');
}
function adminFingerprint(){
 // Called straight from the tap: credentials.get must run before any await
 // or iPhone Safari drops the tap permission and Face ID never opens.
 if(bioBusy)return;
 if(!webauthnSupported()){show(waError({name:'NotSupportedError'},false),false);return}
 if(!preparedAuth||Date.now()-preparedAuth.at>4*60*1000){
  pinMsg('Preparing '+bioName()+'… tap the button again in a second.');
  refreshWebauthnButton(false);return;
 }
 const pk=preparedAuth.pk;preparedAuth=null;
 bioSetBusy(true);
 let credPromise;
 try{credPromise=navigator.credentials.get({publicKey:pk,mediation:'optional'})}
 catch(e){credPromise=Promise.reject(e)}
 credPromise.then(async cred=>{
  const out=await api({action:'adminAuthVerify',credential:{id:cred.id,response:{
   clientDataJSON:bufToB64url(cred.response.clientDataJSON),
   authenticatorData:bufToB64url(cred.response.authenticatorData),
   signature:bufToB64url(cred.response.signature)}}});
  adminData=out;adminToken=out.adminToken;adminPin='';pinEntry='';pinAttempts=0;adminUnlocked=true;
  bioSetBusy(false);
  $('adminLock').style.display='none';$('adminPanelWrap').style.display='';
  renderPinDots();pinMsg('');renderAdmin();armAdminIdle();askAdminWho();
 }).catch(e=>{
  bioSetBusy(false);buzzErr();
  const msg=waError(e,false);
  pinMsg('❌ '+msg);show('❌ '+msg,false);
  const dots=$('pinDots');if(dots){dots.classList.remove('shake');void dots.offsetWidth;dots.classList.add('shake')}
  refreshWebauthnButton(false);
 });
}
async function prepareReg(){
 if(!adminUnlocked||!await platformAuthAvailable())return;
 try{
  const d=await api({action:'adminRegOptions',pin:pin(),adminToken});
  const pk=d.publicKey;
  pk.challenge=b64urlToBuf(pk.challenge);
  pk.user.id=b64urlToBuf(pk.user.id);
  pk.excludeCredentials=(pk.excludeCredentials||[]).map(c=>({type:'public-key',id:b64urlToBuf(c.id),transports:['internal']}));
  preparedReg={pk,at:Date.now()};
 }catch(e){preparedReg=null}
}
async function updateBioPanelCard(){
 const box=$('bioPanelBox');if(!box)return;
 if(!await platformAuthAvailable()){box.innerHTML=bioUnsupportedHtml();return}
 const n=(adminData&&adminData.adminCreds||[]).length;
 const st=$('bioStatus');
 if(st)st.innerHTML=n
  ?'<span class="tag green">● Active</span> <span class="muted">'+n+' device'+(n>1?'s':'')+' set up — open the panel with '+bioName()+'.</span>'
  :'<span class="tag amber">● Not set up yet</span> <span class="muted">Enable it once on this phone, then no PIN typing.</span>';
 prepareReg();
}
function enableFingerprint(){
 // Straight from the tap, same Safari rule as login: no prompt, no fetch
 // before credentials.create — options were prepared when the panel opened.
 if(bioBusy)return;
 if(!webauthnSupported()){show(waError({name:'NotSupportedError'},true),false);return}
 if(!preparedReg||Date.now()-preparedReg.at>4*60*1000){
  show('Preparing '+bioName()+' setup… tap Enable again in a second.',false);
  prepareReg();return;
 }
 const labelEl=$('adminDeviceLabel');
 const label=(labelEl&&labelEl.value.trim())||bioDeviceLabel();
 const pk=preparedReg.pk;preparedReg=null;
 bioBusy=true;
 const btn=$('bioEnableBtn');
 if(btn){btn.disabled=true;btn.classList.add('busy');
  const sub=btn.querySelector('.bio-btn-sub');if(sub)sub.textContent='Checking '+bioName()+'… approve it on your phone';}
 let credPromise;
 try{credPromise=navigator.credentials.create({publicKey:pk})}
 catch(e){credPromise=Promise.reject(e)}
 credPromise.then(async cred=>{
  bioBusy=false;
  await adminAct({action:'adminRegVerify',label,credential:{id:cred.id,response:{
   clientDataJSON:bufToB64url(cred.response.clientDataJSON),
   attestationObject:bufToB64url(cred.response.attestationObject)}}},
   '✅ '+bioNameFull()+' enabled on this device. Lock the panel and open it with '+bioName()+'.');
  refreshWebauthnButton(false);
 }).catch(e=>{
  bioBusy=false;buzzErr();
  show('❌ '+waError(e,true),false);
  if(btn){btn.disabled=false;btn.classList.remove('busy');
   const sub=btn.querySelector('.bio-btn-sub');if(sub)sub.textContent='Tap and approve '+bioName()+' on this phone';}
  prepareReg();
 });
}
const delAdminCred=id=>{if(confirm('Remove '+bioNameFull()+' from that device?'))adminAct({action:'adminCredDelete',id},'Device removed. PIN still works.')};

// ---- Admin notifications + push alerts ----
function updateAdminBadge(){
 // S is refreshed every 25s, so a new notification (or one seen on
 // another device) updates the badge without reopening the panel.
 const n=(S&&S.notifUnread!=null)?S.notifUnread:((adminData&&adminData.notifUnread)||0);
 const b=$('adminBadge');if(!b)return;
 b.textContent=n>99?'99+':n;b.style.display=n>0?'':'none';
}
// Seeing the Notifications section = seen: as soon as the Admin Panel
// shows the list, those notifications are marked read on the server
// and the badge goes away. Only the notifications actually shown are
// marked, so one arriving a second later still badges. The items keep
// their "new" highlight for this viewing so sir can spot them.
let notifSeenBusy=false;
async function markNotifsSeen(){
 if(notifSeenBusy||!adminUnlocked||!adminData||!(adminData.notifUnread>0))return;
 const ids=(adminData.notifications||[]).filter(n=>!n.read).map(n=>n.id);
 if(!ids.length)return;
 notifSeenBusy=true;
 try{
  const d=await api({action:'notifMarkRead',pin:pin(),adminToken,ids});
  if(adminData)adminData.notifUnread=d.notifUnread;
  if(S)S.notifUnread=d.notifUnread;
  updateAdminBadge();
  if(!(d.notifUnread>0)){
   document.querySelectorAll('.notif-count').forEach(e=>e.remove());
   document.querySelectorAll('button[onclick="markAllNotifRead()"]').forEach(e=>e.remove());
  }
 }catch(e){/* badge stays; next panel open retries */}
 notifSeenBusy=false;
}
const NOTIF_ICONS={join:'🙋',complaint:'🛠️',photo:'📸',chat:'🚫',profile:'👤',test:'🔔',admin:'✅'};
function notifCardHtml(){
 const list=(adminData&&adminData.notifications)||[];
 const unread=(adminData&&adminData.notifUnread)||0;
 return `<div class="notif-card">
 <div class="notif-head"><span class="notif-big">🔔</span><div><h3 style="margin:0">Notifications ${unread?`<span class="notif-count">${unread} new</span>`:''}</h3>
 <p class="muted" style="margin:2px 0 0">New join requests, profile update requests, complaints, gallery photos and chat blocks appear here. Enable alerts to get a phone notification even when the app is closed.</p></div></div>
 <div id="notifStatus" style="margin:12px 0"><span class="muted">Checking this device…</span></div>
 <div class="row" style="margin-top:6px">
 <button class="btn small green" id="notifEnableBtn" onclick="enablePush()">🔔 Enable notifications</button>
 <button class="btn small grey" onclick="testPush()">Send test</button>
 ${unread?'<button class="btn small grey" onclick="markAllNotifRead()">Mark all read</button>':''}
 </div>
 ${list.length?list.map(n=>`<div class="notif-item ${n.read?'read':'unread'}" onclick="markNotifRead('${esc(n.id)}')">
 <span class="ni-ic">${NOTIF_ICONS[n.type]||'🔔'}</span>
 <span style="flex:1"><b>${esc(n.title)}</b><br>${esc(n.body)}<br><span class="muted">${fmt(n.createdAt)}${n.read?'':' • New'}</span></span>
 <span class="ni-dot"></span></div>`).join('')
 :'<p class="muted" style="margin-top:12px">No notifications yet. New updates will appear here.</p>'}
 </div>`;
}
const isStandaloneApp=()=>window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function currentPushSub(){
 if(!pushSupported())return null;
 try{const reg=await navigator.serviceWorker.ready;return await reg.pushManager.getSubscription()}catch(e){return null}
}
async function updateNotifCard(){
 const box=$('notifStatus');if(!box)return;
 const devices=(adminData&&adminData.push&&adminData.push.devices)||0;
 if(!pushSupported()){
  box.innerHTML=isAppleDevice()&&!isStandaloneApp()
   ?'<p class="muted" style="margin:0">📱 <b>iPhone:</b> notifications work from the installed app. In Safari tap <b>Share → Add to Home Screen</b>, open GYM CELL from the Home Screen, open the Admin Panel and tap <b>Enable notifications</b>.</p>'
   :'<p class="muted" style="margin:0">Notifications are not supported in this browser. Please open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone.</p>';
  return;
 }
 if(Notification.permission==='denied'){
  box.innerHTML='<p class="muted" style="margin:0">🚫 Notifications are blocked for this app in your phone settings. Please allow notifications for GYM CELL / your browser in Settings, then tap Enable notifications again.</p>';
  return;
 }
 const sub=await currentPushSub();
 if(sub&&Notification.permission==='granted'){
  box.innerHTML='<p style="margin:0">✅ <b>Alerts are ON for this device.</b> <span class="muted">('+devices+' device'+(devices===1?'':'s')+' enabled)</span></p>'
   +'<div style="margin-top:8px"><button class="btn small grey" onclick="disablePush()">Turn off on this device</button></div>';
  const btn=$('notifEnableBtn');if(btn)btn.style.display='none';
 }else{
  box.innerHTML='<p class="muted" style="margin:0">Alerts are off on this device. Tap <b>Enable notifications</b> and allow permission — new join requests and complaints will alert you even when the app is closed.'
   +(isAppleDevice()&&!isStandaloneApp()?' On iPhone, first add GYM CELL to the Home Screen (Safari Share → Add to Home Screen) and enable from the installed app.':'')
   +(devices?' <br>('+devices+' other device'+(devices===1?'':'s')+' already enabled)':'')+'</p>';
 }
}
const urlB64ToUint8=b64=>{const pad='='.repeat((4-b64.length%4)%4);const raw=atob((b64+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))};
async function enablePush(){
 buzzTick();
 if(!pushSupported()){
  show(isAppleDevice()?'📱 iPhone par pehle Safari se Share → Add to Home Screen karein, phir Home Screen wale app se Enable karein.':'Notifications are not supported in this browser. Please use Chrome on your phone.',false);
  updateNotifCard();return;
 }
 const key=adminData&&adminData.push&&adminData.push.vapidPublicKey;
 if(!key)return show('Notifications are not ready on the server yet. Please try again later.',false);
 try{
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){show('Notification permission was not allowed. Please allow it to get alerts.',false);updateNotifCard();return}
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64ToUint8(key)});
  const d=await api({action:'pushSubscribe',pin:pin(),adminToken,subscription:sub.toJSON(),label:bioDeviceLabel()});
  if(adminData&&adminData.push)adminData.push.devices=d.devices;
  show('🔔 Notifications enabled on this device. New updates will alert you.');
  updateNotifCard();
 }catch(e){show('Notifications could not be enabled: '+e.message,false);updateNotifCard()}
}
async function disablePush(){
 try{
  const sub=await currentPushSub();
  if(sub){await api({action:'pushUnsubscribe',pin:pin(),adminToken,endpoint:sub.endpoint});await sub.unsubscribe()}
  if(adminData&&adminData.push)adminData.push.devices=Math.max(0,(adminData.push.devices||1)-1);
  show('Notifications turned off on this device.');
  const btn=$('notifEnableBtn');if(btn)btn.style.display='';
  updateNotifCard();
 }catch(e){show(e.message,false)}
}
async function testPush(){
 buzzTick();
 try{
  const d=await api({action:'pushTest',pin:pin(),adminToken});
  show('🔔 Test notification sent to '+d.devices+' device'+(d.devices===1?'':'s')+'.');
 }catch(e){show(e.message,false)}
}
async function markNotifRead(id){
 const n=((adminData&&adminData.notifications)||[]).find(x=>x.id===id);
 if(!n||n.read)return;
 try{
  const d=await api({action:'notifMarkRead',pin:pin(),adminToken,id});
  adminData.notifications=d.notifications;adminData.notifUnread=d.notifUnread;
  if(S)S.notifUnread=d.notifUnread;
  renderAdmin();
 }catch(e){show(e.message,false)}
}
async function markAllNotifRead(){
 try{
  const d=await api({action:'notifMarkRead',pin:pin(),adminToken});
  adminData.notifications=d.notifications;adminData.notifUnread=d.notifUnread;
  if(S)S.notifUnread=d.notifUnread;
  renderAdmin();show('✅ All notifications marked as read.');
 }catch(e){show(e.message,false)}
}
function renderAdmin(){
 pendingNoticeImage='';pendingNoticePdf=null;
 const reqs=adminData.joinRequests;
 $('adminBox').innerHTML=`
 ${(adminData.adminLog||[]).length?`<div class="notif-card"><div class="notif-head"><span class="notif-big">🧾</span><div><h3 style="margin:0">Recent admin actions</h3>
 <p class="muted" style="margin:2px 0 0">Who approved or changed what, with the time.</p></div></div>
 ${(adminData.adminLog||[]).slice(0,15).map(l=>`<div class="admin-log-item"><span style="flex:1"><b>${esc(l.text)}</b><br><span class="muted">By ${esc(l.by||'Admin')} • ${fmt(l.at)}</span></span></div>`).join('')}</div>`:''}
 <h3>Pending join requests (${reqs.length})</h3>
 ${reqs.length?reqs.map(r=>`<div class="card"><b>${esc(r.name)}</b><br>${batchTag(r.batch)}<span class="tag">${esc(r.shift)}</span><span class="tag">${esc(r.designation)}</span><br><span class="muted">+91 ${esc(phoneDigits(r.phone))} • ${fmt(r.createdAt)}</span>
 <div class="row" style="margin-top:10px"><button class="btn small green" onclick="decide('${r.id}','approve')">Approve</button><button class="btn small" onclick="decide('${r.id}','reject')">Reject</button></div></div>`).join(''):'<p class="muted">No pending requests.</p>'}
 <h3>Profile update requests (${(adminData.profileRequests||[]).length})</h3>
 ${(adminData.profileRequests||[]).length?(adminData.profileRequests||[]).map(r=>`<div class="card"><b>👤 ${esc(r.old&&r.old.name||'Member')}</b><br>
 <span class="muted">Requested ${fmt(r.createdAt)} • Highlighted rows are the changes — old detail → new detail. Nothing changes until you approve.</span>
 ${diffRowsHtml(r.old,r.new)}
 <div class="row" style="margin-top:12px"><button class="btn small green" onclick="decideProfile('${r.id}','approve')">Approve update</button><button class="btn small" onclick="decideProfile('${r.id}','reject')">Reject</button></div></div>`).join(''):'<p class="muted">No pending profile update requests.</p>'}
 <h3>Complaint &amp; Demand (${(adminData.complaints||[]).filter(c=>c.status==='pending').length})</h3>
 ${(adminData.complaints||[]).length?(adminData.complaints||[]).map(c=>`<div class="card"><b>${esc(c.machine)}</b>
 <span class="tag ${c.type==='demand'?'':'red'}">${c.type==='demand'?'Demand':'Complaint'}</span><span class="tag ${c.status==='approved'?'green':c.status==='rejected'?'red':'amber'}">${esc(c.status||'pending')}</span><br>
 <span class="muted">${esc(c.name)}${c.batch?' • Batch '+esc(c.batch):''}${c.shift?' • '+esc(c.shift)+' shift':''} • ${fmt(c.createdAt)}${c.phone?' • 📞 +91 '+esc(phoneDigits(c.phone)):''}</span>
 <p>${esc(c.detail)}</p>
 ${c.image?`<img class="notice-thumb" src="${esc(c.image)}" alt="${esc(c.machine)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
 ${c.decidedBy?`<div class="by-line">${c.status==='approved'?'✅ Approved':'❌ Rejected'} by ${esc(c.decidedBy)} • ${fmt(c.decidedAt)}</div>`:''}
 ${c.status==='pending'?`<div class="row" style="margin-top:10px"><button class="btn small green" onclick="decideComplaint('${c.id}','complaintApprove')">Approve</button><button class="btn small" onclick="decideComplaint('${c.id}','complaintReject')">Reject</button></div>`:''}<button class="btn small grey" style="margin-top:8px" onclick="downloadApplicationPdf('${c.id}')">⬇ Download Application (PDF)</button></div>`).join(''):'<p class="muted">No complaints or demands yet.</p>'}
 <h3>Attendance Records</h3><div id="adminAttendanceBox"></div>
 <h3>Download Record</h3>
 <p class="muted">Choose a month and download the full monthly attendance record — every student, batch, shift, mobile, visit days and entry/exit times.</p>
 <label>Month</label><input type="month" id="dlMonth">
 <div class="row" style="margin-top:10px"><button class="btn small green" onclick="downloadMonthlyPdf()">⬇ Download PDF</button><button class="btn small grey" onclick="downloadMonthlyExcel()">⬇ Download Excel (CSV)</button></div>
 <h3>Monthly Certificate</h3>
 <p class="muted">Choose a month — the most regular students of that month appear below. Download a premium PDF certificate for the top student, or for any of the top 3.</p>
 <label>Month</label><input type="month" id="certMonth" onchange="renderCertTop()">
 <div id="certTopList" style="margin-top:10px"></div>
 <h3>Add member directly</h3>
 <label>Name</label><input id="aName"><label>Batch</label><input id="aBatch" inputmode="numeric" placeholder="e.g. 2024">
 <label>Shift</label><select id="aShift"><option>Morning</option><option>Evening</option></select>
 <label>Designation</label><input id="aDesig"><label>Mobile</label><div class="phone-wrap"><span class="phone-prefix">+91</span><input id="aPhone" class="phone-input" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile number"></div>
 <label>Member PIN (optional, 4 digits)</label><input id="aMemberPin" inputmode="numeric" type="password" maxlength="4" placeholder="Leave blank — member can set it first time">
 <button class="btn" onclick="addMember()">Add Member</button>
 <h3>Post a notice</h3>
 <label>Title</label><input id="nTitle"><label>Message</label><textarea id="nMsg" rows="3"></textarea>
 <label>Posted by</label><select id="nBy"><option>Principal, GMC Barmer</option><option>IC Gym Cell</option></select>
 <label>Notice image (optional)</label><input id="nImage" type="file" accept="image/*" onchange="noticeImageChosen(this)">
 <p class="muted">Choose a photo from gallery or camera. It is compressed automatically before posting.</p>
 <div class="img-preview" id="nImagePreview"></div>
 <label>Notice PDF (optional, max 4 MB)</label><input id="nPdf" type="file" accept="application/pdf,.pdf" onchange="noticePdfChosen(this)">
 <p class="muted">You can add an image, a PDF, or both with this notice.</p>
 <label style="display:flex;align-items:center;gap:9px;font-weight:800"><input id="nPinned" type="checkbox" style="width:20px;height:20px;flex:0 0 auto"> 📌 Pin this notice on top</label>
 <div id="nPdfPreview"></div>
 <button class="btn" onclick="addNotice()">Post Notice</button>
 <h3>Manage notices</h3>
 ${S.notices.map(n=>`<div class="card">${n.pinned?'<span class="pin-badge">📌 Pinned</span>':''}<b>${esc(n.title)}</b><br><span class="muted">Posted by ${esc(n.postedBy||n.by)} • ${fmt(n.createdAt)}${n.updatedBy?' • Updated by '+esc(n.updatedBy)+' • '+fmt(n.updatedAt):''}</span>
 ${n.image?`<img class="notice-thumb" src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
 <input id="chgImg-${n.id}" type="file" accept="image/*" style="display:none" onchange="changeNoticeImage('${n.id}',this)">
 <input id="chgPdf-${n.id}" type="file" accept="application/pdf,.pdf" style="display:none" onchange="changeNoticePdf('${n.id}',this)">
 ${n.pdf?pdfCardHtml(n):''}
 <div class="row" style="margin-top:8px"><button class="btn small ${n.pinned?'green':'grey'}" onclick="pinNotice('${n.id}',${n.pinned?'false':'true'})">${n.pinned?'📌 Unpin':'📌 Pin on top'}</button><button class="btn small grey" onclick="editNotice('${n.id}')">Edit</button><button class="btn small" onclick="delNotice('${n.id}')">Delete</button></div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="document.getElementById('chgImg-${n.id}').click()">${n.image?'Change image':'Add image'}</button>${n.image?`<button class="btn small grey" onclick="removeNoticeImage('${n.id}')">Remove image</button>`:''}</div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="document.getElementById('chgPdf-${n.id}').click()">${n.pdf?'Change PDF':'Add PDF'}</button>${n.pdf?`<button class="btn small grey" onclick="removeNoticePdf('${n.id}')">Remove PDF</button>`:''}</div></div>`).join('')||'<p class="muted">No notices.</p>'}
 <h3>Gallery photos (${(adminData.photos||[]).length})</h3>
 <p class="muted">Member photos appear in the Gallery right away — no approval needed. Every pic disappears automatically 24 hours after posting. Remove any photo from here.</p>
 ${(adminData.photos||[]).length?(adminData.photos||[]).map(ph=>`<div class="card"><b>${esc(ph.name)}</b>
 <span class="photo-left">${photoTimeLeft(ph)}</span><br>
 <span class="muted">${ph.caption?esc(ph.caption)+' • ':''}❤️ ${esc(ph.likes||0)} • ${fmt(ph.createdAt)}</span>
 <img class="notice-thumb" data-photo-thumb="${esc(ph.id)}" ${photoImages[ph.id]?`src="${photoImages[ph.id]}"`:''} alt="Gallery pic by ${esc(ph.name)}" loading="lazy" onclick="if(this.src)openNoticeImage(this.src)">
 <div style="margin-top:8px"><button class="btn small" onclick="delPhoto('${ph.id}')">Remove photo</button></div></div>`).join('')
 :'<p class="muted">No photos in gallery.</p>'}
 <h3>Workout plan (Today's Workout)</h3>
 <p class="muted">Pick a day and edit the title and exercises — one exercise per line, for example "Push-ups — 3 sets × 12 reps". The new plan appears in the Workout tab as soon as you save.</p>
 <label>Day</label><select id="woDay" onchange="adminWorkoutDayChanged()">
 ${WO_DAYS.map(([k,name])=>`<option value="${k}" ${k===(adminWorkoutDay||todayKeyIST())?'selected':''}>${name}</option>`).join('')}
 </select>
 <label>Workout title</label><input id="woTitle" maxlength="80">
 <label>Exercises (one per line)</label><textarea id="woExercises" rows="7"></textarea>
 <div class="row" style="margin-top:10px"><button class="btn small green" onclick="saveWorkout()">Save Workout</button>
 <button class="btn small grey" onclick="resetWorkout()">Reset to Default</button></div>
 <h3>WhatsApp group link</h3><label>Link</label><input id="waLink" value="${esc(S.settings.whatsappLink||'')}" placeholder="https://chat.whatsapp.com/…">
 <button class="btn grey" onclick="saveWa()">Save WhatsApp Link</button>
 <h3>Maintenance record</h3>
 <label>Equipment / problem</label><input id="mtTitle" placeholder="e.g. Treadmill belt torn">
 <label>Details</label><textarea id="mtDesc" rows="2" placeholder="What is wrong, repair notes…"></textarea>
 <div class="row"><div><label>Status</label><select id="mtStatus"><option>Pending</option><option>Done</option></select></div>
 <div><label>Cost (₹)</label><input id="mtCost" inputmode="numeric" placeholder="0"></div>
 <div><label>Date</label><input id="mtDate" type="date"></div></div>
 <button class="btn" id="mtSave" onclick="saveMaintenance()">Add Maintenance Entry</button>
 ${(adminData.maintenance||[]).map(m=>`<div class="card"><b>${esc(m.title)}</b>
 <span class="tag ${m.status==='Done'?'green':'amber'}">${esc(m.status)}</span>
 ${m.description?`<p>${esc(m.description)}</p>`:''}
 ${m.image?`<img class="notice-thumb" src="${esc(m.image)}" alt="${esc(m.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
 <span class="muted">Date: ${esc(m.date||'')} • Cost: ₹${esc(m.cost||0)}${m.reportedBy?' • Reported by '+esc(m.reportedBy):''}</span>${m.approvedBy?`<div class="by-line">✅ Approved by ${esc(m.approvedBy)} • ${fmt(m.approvedAt)}</div>`:''}${m.addedBy?`<div class="by-line">Added by ${esc(m.addedBy)} • ${fmt(m.addedAt)}</div>`:''}
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="editMaintenance('${m.id}')">Edit</button>
 <button class="btn small" onclick="delMaintenance('${m.id}')">Delete</button></div></div>`).join('')||'<p class="muted">No maintenance entries.</p>'}
 <p class="muted"><b>Total maintenance cost: ₹${(adminData.maintenance||[]).reduce((a,m)=>a+(Number(m.cost)||0),0)}</b> (cost is visible only in admin panel)</p>
 <h3>Equipment list</h3>
 <label>Equipment name</label><input id="eqName" placeholder="e.g. Treadmill">
 <div class="row"><div><label>Quantity</label><input id="eqQty" inputmode="numeric" value="1"></div>
 <div><label>Condition</label><select id="eqCond"><option>Good</option><option>Needs Repair</option><option>Out of Order</option></select></div></div>
 <label>Note (optional)</label><input id="eqNote" placeholder="e.g. Near the window">
 <button class="btn" id="eqSave" onclick="saveEquipment()">Add Equipment</button>
 ${(adminData.equipment||[]).map(e=>`<div class="card"><b>${esc(e.name)}</b>
 <span class="tag ${e.condition==='Good'?'green':(e.condition==='Out of Order'?'red':'amber')}">${esc(e.condition)}</span><span class="tag">Qty ${esc(e.quantity)}</span>
 ${e.note?`<br><span class="muted">${esc(e.note)}</span>`:''}
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="editEquipment('${e.id}')">Edit</button>
 <button class="btn small" onclick="delEquipment('${e.id}')">Delete</button></div></div>`).join('')||'<p class="muted">No equipment added.</p>'}
 <h3>Change Admin PIN</h3>
 <p class="muted">Enter the old PIN, get a 6-digit code on email (heydiliphengre@gmail.com), then set a new 6-digit PIN. Face ID will keep working.</p>
 ${adminData.emailSetup&&adminData.emailSetup.configured
  ?'<p class="muted" style="color:#8dffb0;font-weight:800">✅ Email code is set up — the code will come to your email.</p>'
  :'<p class="muted" style="color:#ffd97a;font-weight:800">⚠️ Email code setup is pending: add the email service key (RESEND_API_KEY) in Vercel settings. Until then the code email cannot be sent and your PIN will not change.</p>'}
 <label>Old Admin PIN</label><input id="pinOld" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password">
 <div class="row"><button class="btn small green" onclick="requestPinChangeCode()">Send code to my email</button><button class="btn small grey" onclick="sendTestEmail()">Send test email</button></div>
 <label>Email code (6 digits)</label><input id="pinCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code">
 <label>New Admin PIN (6 digits)</label><input id="pinNew" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password">
 <label>Confirm new PIN</label><input id="pinNew2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password">
 <button class="btn" onclick="confirmPinChange()">Change Admin PIN</button>
 <h3>Danger zone</h3><button class="btn" onclick="resetData()">Delete all members, attendance, requests, notices, maintenance, complaints & equipment</button>
 <h3>Chat blocked members (${adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).length})</h3>
 ${adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).length?adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).map(m=>`<div class="card"><b>${esc(m.name)}</b>
 <span class="tag ${m.chatBlocked?'red':'amber'}">${m.chatBlocked?'Chat blocked':'Warning '+esc(m.chatWarnings||0)}</span><br>
 <span class="muted">Warnings: ${esc(m.chatWarnings||0)}${m.chatBlocked?' • Chat is blocked':''}</span>
 <div style="margin-top:8px"><button class="btn small green" onclick="unblockChat('${m.id}','${esc(m.name)}')">Unblock chat</button></div></div>`).join('')
 :'<p class="muted">No chat warnings or blocks.</p>'}
 <h3>Members (${adminData.members.length})</h3>
 ${adminData.members.map(m=>`<div class="card"><b>${esc(m.name)}</b> <span class="muted">+91 ${esc(phoneDigits(m.phone))}</span><br>${batchTag(m.batch)}<span class="tag">${esc(m.shift)}</span><span class="tag">${esc(m.designation)}</span><span class="tag ${m.hasPin?'green':'amber'}">${m.hasPin?'PIN set':'No PIN yet'}</span>${m.chatBlocked?'<span class="tag red">Chat blocked</span>':(m.chatWarnings?'<span class="tag amber">Chat warning '+esc(m.chatWarnings)+'</span>':'')}
 ${m.approvedBy?`<div class="by-line">✅ Approved by ${esc(m.approvedBy)} • ${fmt(m.approvedAt)}</div>`:''}${m.addedBy?`<div class="by-line">Added by ${esc(m.addedBy)} • ${fmt(m.addedAt)}</div>`:''}${m.pinResetBy?`<div class="by-line">🔑 PIN reset by ${esc(m.pinResetBy)} • ${fmt(m.pinResetAt)}</div>`:''}${m.chatUnblockedBy?`<div class="by-line">Chat unblocked by ${esc(m.chatUnblockedBy)} • ${fmt(m.chatUnblockedAt)}</div>`:''}
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="resetMemberPin('${m.id}','${esc(m.name)}')">Reset PIN</button></div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="editMemberPhone('${m.id}','${esc(m.name)}','${esc(m.phone)}')">Edit mobile</button><button class="btn small" onclick="delMember('${m.id}')">Remove member</button></div></div>`).join('')}
 ${adminBottomHtml()}`;
 organiseAdminPanel();
 fillAdminAttendance();
 fillAdminWorkout();
 loadPhotoImages();
 updateBioPanelCard();
 updateNotifCard();
 if(S&&adminData&&adminData.notifUnread!=null)S.notifUnread=adminData.notifUnread;
 updateAdminBadge();
 if(adminBottomOpen==='notif')markNotifsSeen();
}
const delPhoto=id=>{if(confirm('Remove this gallery photo?')){delete photoImages[id];adminAct({action:'photoDelete',id},'Photo removed.')}};
function fillAdminWorkout(){
 const day=adminWorkoutDay||todayKeyIST();adminWorkoutDay=day;
 const plan=(adminData&&adminData.workout)||S.workout||{};
 const d=plan[day]||{title:'',exercises:[]};
 if($('woDay'))$('woDay').value=day;
 if($('woTitle'))$('woTitle').value=d.title||'';
 if($('woExercises'))$('woExercises').value=(d.exercises||[]).join('\n');
}
function adminWorkoutDayChanged(){adminWorkoutDay=$('woDay').value;fillAdminWorkout()}
function saveWorkout(){adminWorkoutDay=$('woDay').value;
 adminAct({action:'workoutSave',day:adminWorkoutDay,title:$('woTitle').value,exercises:$('woExercises').value},'✅ Workout plan saved.')}
function resetWorkout(){adminWorkoutDay=$('woDay').value;
 if(confirm('Reset this day to the default workout plan?'))adminAct({action:'workoutReset',day:adminWorkoutDay},'Workout reset to default.')}
async function adminAct(body,msg){if(!adminUnlocked||(!adminPin&&!adminToken)){show('🔒 Admin Panel is locked. Enter your PIN to open it.',false);return}if(!adminName){askAdminWho();show('👋 Please choose who is in the Admin Panel first.',false);return}try{const d=await api({...body,pin:pin(),adminToken,adminName});if(d.state){S=d.state;if(body.image&&(body.action==='noticeAdd'||body.action==='noticeEdit')){const n=S.notices.find(x=>x.id===(body.clientId||body.id));if(n)n.image=body.image}}try{adminData=await api({action:'adminState',pin:pin(),adminToken})}catch(e){render();show(msg+' (Admin list could not refresh — please lock and reopen the Admin Panel.)');return}render();renderAdmin();show(msg)}catch(e){if(/Wrong admin PIN/i.test(e.message))lockAdmin(false);show(e.message,false)}}
const decide=(id,a)=>adminAct({action:a,id},a==='approve'?('✅ Approved by '+adminName+' — member added.'):('❌ Rejected by '+adminName+'.'));
const decideProfile=(id,decision)=>adminAct({action:'profileUpdateDecide',id,decision},decision==='approve'?('✅ Profile update approved by '+adminName+'.'):('❌ Profile update rejected by '+adminName+'.'));
const decideComplaint=(id,a)=>adminAct({action:a,id},a==='complaintApprove'?('✅ Approved by '+adminName+'.'):('❌ Rejected by '+adminName+'.'));
const addMember=()=>{const pe=phoneError($('aPhone').value);if(pe)return show(pe,false);adminAct({action:'addMember',name:$('aName').value,batch:$('aBatch').value,shift:$('aShift').value,designation:$('aDesig').value,phone:phoneDigits($('aPhone').value),memberPin:$('aMemberPin').value.trim()},'✅ Member added.')};
const resetMemberPin=(id,name)=>{const v=prompt('Set a new 4-digit PIN for '+name+'. Tell the student this PIN — they will login with it. They will be logged out everywhere.');
 if(v===null)return;
 if(!/^\d{4}$/.test(v.trim()))return show('PIN must be exactly 4 digits.',false);
 adminAct({action:'memberPinReset',id,newPin:v.trim()},'✅ New PIN set for '+name+'. Please tell the student their new PIN.')}
const delMember=id=>{if(confirm('Remove this member?'))adminAct({action:'deleteMember',id},'Member removed.')};
const unblockChat=(id,name)=>{if(confirm('Unblock chat for '+name+'? Their warning count will be cleared.'))adminAct({action:'chatUnblock',id},'✅ Chat unblocked for '+name+'.')};
const editMemberPhone=(id,name,phone)=>{const v=prompt('Mobile number for '+name+' — type the 10-digit number after +91',phoneDigits(phone));if(v===null)return;
 const pe=phoneError(v);if(pe)return show(pe,false);
 adminAct({action:'editMemberPhone',id,phone:phoneDigits(v)},'✅ Mobile number updated.')};
function openNoticeImage(src){$('imgOverlayImg').src=src;$('imgOverlay').classList.add('open')}
function closeNoticeImage(){$('imgOverlay').classList.remove('open');$('imgOverlayImg').removeAttribute('src')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNoticeImage()});
async function fileToNoticeImage(file,maxDim=1080,targetChars=520000){
 if(!file||!file.type||!file.type.startsWith('image/'))throw new Error('Please choose an image file.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('This image could not be read. Please choose another image.'));i.src=url});
  let scale=Math.min(1,maxDim/img.naturalWidth,(maxDim*4/3)/img.naturalHeight);
  let quality=0.78,dataUrl='';
  for(let attempt=0;attempt<10;attempt++){
   const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
   dataUrl=canvas.toDataURL('image/jpeg',quality);
   if(dataUrl.length<=targetChars)break;
   if(quality>0.5)quality-=0.1;else scale*=0.82;
  }
  if(dataUrl.length>Math.max(760000,targetChars*1.5))throw new Error('This image is too large even after compression. Please choose a smaller image.');
  return dataUrl;
 }finally{URL.revokeObjectURL(url)}
}
const pdfSizeText=sz=>sz>=1048576?(sz/1048576).toFixed(1)+' MB':Math.max(1,Math.round(sz/1024))+' KB';
const pdfCardHtml=n=>`<a class="pdf-card" href="/api/state?pdf=${encodeURIComponent(n.id)}" target="_blank" rel="noopener"><span class="pdf-ic">📄</span><span class="pdf-meta"><b>${esc(n.pdf.name||'Notice PDF')}</b><small>PDF • ${pdfSizeText(n.pdf.size||0)} • Tap to open / download</small></span><span class="pdf-dl">⬇️</span></a>`;
const resetData=()=>{
 if(!confirm('⚠️ DANGER: Delete ALL app data?\n\nThis will permanently delete all members, attendance, join requests, notices, maintenance, complaints and equipment.\n\nThis cannot be undone.'))return;
 const v=prompt('Enter the Admin PIN again to confirm this Danger Zone action:');
 if(v===null)return;
 if(!v.trim())return show('Admin PIN is required for the Danger Zone.',false);
 adminAct({action:'resetData',confirmPin:v.trim()},'All data deleted.');
};
const saveWa=()=>adminAct({action:'setWhatsapp',link:$('waLink').value},'✅ WhatsApp link saved.');
function saveMaintenance(){
 const body={action:editMaintId?'maintenanceEdit':'maintenanceAdd',id:editMaintId,
  title:$('mtTitle').value,description:$('mtDesc').value,status:$('mtStatus').value,
  cost:$('mtCost').value,date:$('mtDate').value};
 const wasEdit=!!editMaintId;editMaintId=null;
 adminAct(body,wasEdit?'✅ Maintenance entry updated.':'✅ Maintenance entry added.');
}
function editMaintenance(id){const m=(adminData.maintenance||[]).find(x=>x.id===id);if(!m)return;
 editMaintId=id;$('mtTitle').value=m.title;$('mtDesc').value=m.description||'';
 $('mtStatus').value=m.status;$('mtCost').value=m.cost||0;$('mtDate').value=m.date||'';
 $('mtSave').textContent='Save Maintenance Entry';$('mtTitle').scrollIntoView({behavior:'smooth',block:'center'});}
const delMaintenance=id=>{if(confirm('Delete this maintenance entry?'))adminAct({action:'maintenanceDelete',id},'Maintenance entry deleted.')};
function saveEquipment(){
 const body={action:editEquipId?'equipmentEdit':'equipmentAdd',id:editEquipId,
  name:$('eqName').value,quantity:$('eqQty').value,condition:$('eqCond').value,note:$('eqNote').value};
 const wasEdit=!!editEquipId;editEquipId=null;
 adminAct(body,wasEdit?'✅ Equipment updated.':'✅ Equipment added.');
}
function editEquipment(id){const e=(adminData.equipment||[]).find(x=>x.id===id);if(!e)return;
 editEquipId=id;$('eqName').value=e.name;$('eqQty').value=e.quantity;
 $('eqCond').value=e.condition;$('eqNote').value=e.note||'';
 $('eqSave').textContent='Save Equipment';$('eqName').scrollIntoView({behavior:'smooth',block:'center'});}
const delEquipment=id=>{if(confirm('Delete this equipment?'))adminAct({action:'equipmentDelete',id},'Equipment deleted.')};
const BOTTOM_TABS=['profile','attendance','workout','members','records','maintenance','equipment','notices','more'];
function showSection(id){
 document.querySelectorAll('section').forEach(s=>s.classList.remove('on'));
 $(id).classList.add('on');
 document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===id));
 $('topGallery').classList.toggle('on',id==='gallery');
 $('topChat').classList.toggle('on',id==='chat');
 if(BOTTOM_TABS.includes(id))lastMainTab=id;
 if(id==='gallery'&&S)loadPhotoImages();
}
function openTopSection(id){
 showSection(id);
 $(id).scrollIntoView({behavior:'smooth',block:'start'});
}
function openAdmin(){
 showSection('admin');
 if(!adminUnlocked){renderPinDots();refreshPinPad();refreshWebauthnButton(true)}
 $('admin').scrollIntoView({behavior:'smooth',block:'start'});
}
function goBack(){showSection(lastMainTab||'profile');
 $(lastMainTab||'profile').scrollIntoView({behavior:'smooth',block:'start'})}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{
 b.classList.remove('tap');void b.offsetWidth;b.classList.add('tap');setTimeout(()=>b.classList.remove('tap'),560);
 showSection(b.dataset.t);
 const nav=$('tabs');nav.scrollTo({left:b.offsetLeft-nav.clientWidth/2+b.clientWidth/2,behavior:'smooth'})});
$('search').oninput=render;$('fBatch').onchange=render;$('fShift').onchange=render;
$('rBatch').onchange=render;$('rSearch').oninput=render;
(async()=>{try{S=await api();
 if(S.me)selected=S.me.id;
 render();
 if(window.Notification&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});
}catch(e){show('Could not load app data: '+e.message,false)}})();
// Live auto-refresh: every 25 seconds pull fresh data (stats, members,
// notices, records, maintenance, equipment) without reloading the page,
// so the installed app always shows the latest live update. Skipped while
// the user is typing in any form/admin field or editing, so nothing they
// are filling gets disturbed; form fields themselves are never touched.
let refreshing=false;
async function autoRefresh(){
 if(refreshing||document.hidden||!S)return;
 const ae=document.activeElement;
 if(ae&&['INPUT','TEXTAREA','SELECT'].includes(ae.tagName))return;
 if(editMaintId||editEquipId)return;
 const ov=$('imgOverlay');if(ov&&ov.classList.contains('open'))return;
 refreshing=true;
 try{const fresh=await api();if(fresh&&fresh.members){S=fresh;render()}}catch(e){}
 refreshing=false;
}
renderPinDots();
setInterval(autoRefresh,25000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoRefresh()});

// Forgot PIN: direct WhatsApp message to Dilip Hengre (link in index.html).

// ---- PWA: installable from the browser's own menu/address-bar icon
// (PC/Android Chrome, Edge) or Safari "Add to Home Screen" on iPhone.
// No install button/banner/recommendation inside the app (Dilip,
// 2026-12-30) — only the manifest + service worker behind the scenes.
if('serviceWorker' in navigator){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('/sw.js').catch(()=>{});
 });
}
// Home-screen shortcut links (/#attendance, /#profile) open that section. Old /#join opens Profile.
if(location.hash){
 const target=location.hash.slice(1)==='join'?'profile':location.hash.slice(1);
 if(document.getElementById(target)&&document.querySelector('section#'+CSS.escape(target)))showSection(target);
}

// Feedback QR: Share (poster image via share sheet, link fallback) and
// Download (the full HD A4 print poster itself).
async function shareQr(){
 buzzTick();
 const url='https://gym-cell-gmc-barmer.vercel.app';
 const text='GYM CELL — Government Medical College, Barmer. Scan the QR or open the app: '+url;
 try{
  const r=await fetch('poster.jpg');
  if(r.ok){
   const blob=await r.blob();
   const file=new File([blob],'gym-cell-poster.jpg',{type:'image/jpeg'});
   if(navigator.canShare&&navigator.canShare({files:[file]})){
    await navigator.share({title:'GYM CELL',text,files:[file]});return;
   }
  }
 }catch(e){if(e&&e.name==='AbortError')return}
 try{
  if(navigator.share){await navigator.share({title:'GYM CELL',text,url});return}
 }catch(e){if(e&&e.name==='AbortError')return}
 try{
  await navigator.clipboard.writeText(url);
  show('✅ App link copied. Paste it anywhere to share.');
 }catch(e){show('Copy this link to share: '+url)}
}
function downloadPoster(){
 buzzTick();
 const a=document.createElement('a');
 a.href='poster.jpg';a.download='gym-cell-poster.jpg';
 document.body.appendChild(a);a.click();a.remove();
 show('✅ Poster downloading — full HD, A4 print ready.');
}
