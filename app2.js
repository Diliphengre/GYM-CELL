// GYM CELL app part 2 (join, admin PIN/panel, init) — split from
// app.js so each file stays small enough to deploy.
async function sendJoin(){
 if(busyJoin)return;
 if(!joinWindowOpen())return toastMsg('Join window is closed. New join requests are not being accepted right now.',false);
 if(!byId('jName').value.trim())return toastMsg('Please enter your full name.',false);
 if(byId('jBatch').value.trim()&&!/^\d{4}$/.test(byId('jBatch').value.trim()))return toastMsg('Batch must be a year like 2024, or leave it blank.',false);
 if(!byId('jDesig').value.trim())return toastMsg('Please enter your designation (for example MBBS).',false);
 const pe=phoneError(byId('jPhone').value);if(pe)return toastMsg(pe,false);
 if(!/^\d{4}$/.test(byId('jPin').value.trim()))return toastMsg('Create a 4-digit PIN (numbers only). You will use it with your mobile number to login.',false);
 busyJoin=true;
 try{const d=await api({action:'join',name:byId('jName').value,batch:byId('jBatch').value,shift:byId('jShift').value,designation:byId('jDesig').value,phone:phoneDigits(byId('jPhone').value),memberPin:byId('jPin').value.trim(),website:(byId('jWebsite')||{}).value||''});
  S=d.state;render();byId('jPin').value='';toastMsg('✅ Join request sent. The IC Gym Cell or the Principal will approve it. After approval, login with your mobile number and PIN.');
 }catch(e){toastMsg(e.message,false)}
 busyJoin=false;
}
// Secure Admin Panel: PIN lives only in memory (never shown, never saved),
// phone-lock style number pad, wrong-PIN shake, 5 wrong tries = 30s wait,
// Lock button + 5-minute idle auto-lock.
const pin=()=>adminPin;
function renderPinDots(){
 const n=Math.max(6,pinEntry.length);
 byId('pinDots').innerHTML=Array.from({length:n},(_,i)=>`<span class="pin-dot ${i<pinEntry.length?'full':''}"></span>`).join('');
}
function pinMsg(t){byId('pinMsg').textContent=t||''}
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
let pinSubmitting=false;
async function submitPin(){
 if(adminUnlocked||pinPadLocked()||pinSubmitting)return;
 if(!pinEntry){pinMsg('Enter your 6-digit PIN.');return}
 const entered=pinEntry;
 pinSubmitting=true;
 // Instant feedback on the 6th digit while the server verifies.
 pinMsg('Checking PIN…');
 document.querySelectorAll('#pinPad .pin-key').forEach(b=>b.disabled=true);
 try{
  adminData=await api({action:'adminPinAuth',pin:entered});
  adminPin='';adminToken=adminData.adminToken||'';pinEntry='';pinAttempts=0;adminUnlocked=true;
  byId('adminLock').style.display='none';byId('adminPanelWrap').style.display='';
  renderPinDots();pinMsg('');armAdminIdle();askAdminWho();updateMarkBtn();renderMyAttendance();
  // Heavy Admin DOM builds after the unlock/who screen paints.
  requestAnimationFrame(()=>setTimeout(renderAdmin,0));
 }catch(e){
  pinEntry='';renderPinDots();
  const dots=byId('pinDots');dots.classList.remove('shake');void dots.offsetWidth;dots.classList.add('shake');buzzErr();
  if(/Wrong admin PIN/i.test(e.message)){
   pinAttempts++;
   if(pinAttempts>=5){pinAttempts=0;pinLockUntil=Date.now()+30000;
    clearInterval(pinLockTimer);
    pinLockTimer=setInterval(()=>{refreshPinPad();if(!pinPadLocked()){clearInterval(pinLockTimer);pinMsg('You can try again now.');refreshPinPad()}},500);
    refreshPinPad();
   }else pinMsg('❌ Incorrect PIN. Please try again. ('+pinAttempts+'/5)');
  }else pinMsg(e.message);
 }finally{pinSubmitting=false;refreshPinPad()}
}
function lockAdmin(manual){
 const revokeToken=adminToken;adminPin='';adminToken='';if(revokeToken)api({action:'adminTokenRevoke',adminToken:revokeToken}).catch(()=>{});pinEntry='';adminData=null;adminUnlocked=false;adminName='';
 const whoO=byId('whoOverlay');if(whoO)whoO.classList.remove('open');
 ['dangerViewOverlay','imgOverlay'].forEach(id=>{const o=byId(id);if(o)o.classList.remove('open')});
 const dv=byId('dangerViewBody');if(dv)dv.innerHTML='';
 if(window.adminBottomOpen!==undefined)adminBottomOpen=null;
 adminAttSearch='';adminAttDate='';joinWindowConfirmed=null;
 const fb=byId('forgotPinBox');if(fb)fb.style.display='none';
 ['forgotCode','forgotNewPin','forgotNewPin2'].forEach(id=>{const el=byId(id);if(el)el.value=''});
 updateAdminWhoLine();
 clearTimeout(adminIdleTimer);
 byId('adminBox').innerHTML='';
 byId('adminPanelWrap').style.display='none';byId('adminLock').style.display='';
 bioAutoTried=false;
 updateAdminBadge();
 renderPinDots();refreshPinPad();refreshWebauthnButton(true);updateMarkBtn();renderMyAttendance();
 if(manual)toastMsg('🔒 Admin Panel locked.');
}
function askAdminWho(){const o=byId('whoOverlay');if(o)o.classList.add('open')}
function updateAdminWhoLine(){const el=byId('adminWhoLine');if(el)el.textContent=adminName?('You are in as '+adminName+' • locks after 5 minutes of inactivity'):'It will lock automatically after 5 minutes of inactivity'}
function chooseAdminWho(name){adminName=String(name||'').trim().slice(0,60);if(!adminName)return;if(adminToken)api({action:'adminBindIdentity',adminToken,adminName}).catch(e=>toastMsg(e.message,false));
 const o=byId('whoOverlay');if(o)o.classList.remove('open');updateAdminWhoLine();buzzTick();
 toastMsg('👋 Welcome, '+adminName+'. Approvals will show “Approved by '+adminName+'”.')}
function armAdminIdle(){
 clearTimeout(adminIdleTimer);
 if(!adminUnlocked)return;
 adminIdleTimer=setTimeout(()=>{if(adminUnlocked){lockAdmin(false);
  toastMsg('🔒 Admin Panel locked automatically after 5 minutes of inactivity. Enter your PIN to open it again.',false)}},5*60*1000);
}
['pointerdown','keydown','input'].forEach(ev=>document.addEventListener(ev,()=>{if(adminUnlocked)armAdminIdle()},{passive:true}));
document.addEventListener('keydown',e=>{
 if(adminUnlocked||!byId('admin').classList.contains('on'))return;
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
 const done=()=>toastMsg('🔗 Website link copied. Paste it in '+(isAppleDevice()?'Safari':'Chrome')+' and open the Admin Panel there.');
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link).then(done).catch(()=>toastMsg('Open this link in '+(isAppleDevice()?'Safari':'Chrome')+': '+link,false));
 else toastMsg('Open this link in '+(isAppleDevice()?'Safari':'Chrome')+': '+link,false);
}
function bioUnsupportedHtml(){
 return '<div class="bio-note">'+bioIcons()+'<p><b>'+bioNameFull()+' is not available in this app.</b><br>Open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone to use '+bioName()+'. Your PIN works here.</p>'
  +'<button class="btn small grey" onclick="copySiteLink()">Copy website link</button></div>';
}
async function refreshWebauthnButton(auto){
 const box=byId('webauthnBox');if(!box)return;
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
   if(auto&&!bioAutoTried&&!adminUnlocked&&byId('admin').classList.contains('on')){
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
 toastMsg('🔐 '+bioName()+' is not set up yet. First open the Admin Panel with your PIN, then tap "Enable '+bioNameFull()+'" inside the panel.',false);
 pinMsg('Enter your PIN once, then enable '+bioName()+' inside the Admin Panel.');
}
function bioUnsupportedTap(){
 const msg=bioNameFull()+' is not available in this app/browser. Please open this website in '+(isAppleDevice()?'Safari':'Chrome')+' on your phone to use '+bioName()+'. Your PIN works here.';
 toastMsg('🔐 '+msg,false);pinMsg(msg);
}
function bioSetBusy(busy,label){
 bioBusy=busy;
 const btn=byId('bioBtn');
 if(btn){btn.disabled=busy;btn.classList.toggle('busy',busy)}
 if(busy)pinMsg('🔐 Checking '+bioName()+'… look at your phone.');
}
function adminFingerprint(){
 // Called straight from the tap: credentials.get must run before any await
 // or iPhone Safari drops the tap permission and Face ID never opens.
 if(bioBusy)return;
 if(!webauthnSupported()){toastMsg(waError({name:'NotSupportedError'},false),false);return}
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
  byId('adminLock').style.display='none';byId('adminPanelWrap').style.display='';
  renderPinDots();pinMsg('');renderAdmin();armAdminIdle();askAdminWho();updateMarkBtn();renderMyAttendance();
 }).catch(e=>{
  bioSetBusy(false);buzzErr();
  const msg=waError(e,false);
  pinMsg('❌ '+msg);toastMsg('❌ '+msg,false);
  const dots=byId('pinDots');if(dots){dots.classList.remove('shake');void dots.offsetWidth;dots.classList.add('shake')}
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
 const box=byId('bioPanelBox');if(!box)return;
 if(!await platformAuthAvailable()){box.innerHTML=bioUnsupportedHtml();return}
 const n=(adminData&&adminData.adminCreds||[]).length;
 const st=byId('bioStatus');
 if(st)st.innerHTML=n
  ?'<span class="tag green">● Active</span> <span class="muted">'+n+' device'+(n>1?'s':'')+' set up — open the panel with '+bioName()+'.</span>'
  :'<span class="tag amber">● Not set up yet</span> <span class="muted">Enable it once on this phone, then no PIN typing.</span>';
 prepareReg();
}
function enableFingerprint(){
 // Straight from the tap, same Safari rule as login: no prompt, no fetch
 // before credentials.create — options were prepared when the panel opened.
 if(bioBusy)return;
 if(!webauthnSupported()){toastMsg(waError({name:'NotSupportedError'},true),false);return}
 if(!preparedReg||Date.now()-preparedReg.at>4*60*1000){
  toastMsg('Preparing '+bioName()+' setup… tap Enable again in a second.',false);
  prepareReg();return;
 }
 const labelEl=byId('adminDeviceLabel');
 const label=(labelEl&&labelEl.value.trim())||bioDeviceLabel();
 const pk=preparedReg.pk;preparedReg=null;
 bioBusy=true;
 const btn=byId('bioEnableBtn');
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
  toastMsg('❌ '+waError(e,true),false);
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
 const n=(adminData&&adminData.notifUnread)||0;
 const b=byId('adminBadge');if(!b)return;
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
  updateAdminBadge();
  if(!(d.notifUnread>0)){
   document.querySelectorAll('.notif-count').forEach(e=>e.remove());
   document.querySelectorAll('button[onclick="markAllNotifRead()"]').forEach(e=>e.remove());
  }
 }catch(e){/* badge stays; next panel open retries */}
 notifSeenBusy=false;
}
// Feedback badge: sirf per-item tick/reply se seen hota hai (Dilip rule);
// section kholne se saara feedback seen nahi hota.
const NOTIF_ICONS={join:'🙋',complaint:'🛠️',photo:'📸',chat:'🚫',profile:'👤',test:'🔔',admin:'✅',feedback:'⭐',bug:'🐞'};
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
 const box=byId('notifStatus');if(!box)return;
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
  const btn=byId('notifEnableBtn');if(btn)btn.style.display='none';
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
  toastMsg(isAppleDevice()?'📱 On iPhone, first use Safari Share → Add to Home Screen, then enable notifications from the Home Screen app.':'Notifications are not supported in this browser. Please use Chrome on your phone.',false);
  updateNotifCard();return;
 }
 const key=adminData&&adminData.push&&adminData.push.vapidPublicKey;
 if(!key)return toastMsg('Notifications are not ready on the server yet. Please try again later.',false);
 try{
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){toastMsg('Notification permission was not allowed. Please allow it to get alerts.',false);updateNotifCard();return}
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64ToUint8(key)});
  const d=await api({action:'pushSubscribe',pin:pin(),adminToken,subscription:sub.toJSON(),label:bioDeviceLabel()});
  if(adminData&&adminData.push)adminData.push.devices=d.devices;
  toastMsg('🔔 Notifications enabled on this device. New updates will alert you.');
  updateNotifCard();
 }catch(e){toastMsg('Notifications could not be enabled: '+e.message,false);updateNotifCard()}
}
async function disablePush(){
 try{
  const sub=await currentPushSub();
  if(sub){await api({action:'pushUnsubscribe',pin:pin(),adminToken,endpoint:sub.endpoint});await sub.unsubscribe()}
  if(adminData&&adminData.push)adminData.push.devices=Math.max(0,(adminData.push.devices||1)-1);
  toastMsg('Notifications turned off on this device.');
  const btn=byId('notifEnableBtn');if(btn)btn.style.display='';
  updateNotifCard();
 }catch(e){toastMsg(e.message,false)}
}
async function testPush(){
 buzzTick();
 try{
  const d=await api({action:'pushTest',pin:pin(),adminToken});
  toastMsg('🔔 Test notification sent to '+d.devices+' device'+(d.devices===1?'':'s')+'.');
 }catch(e){toastMsg(e.message,false)}
}
async function markNotifRead(id){
 const n=((adminData&&adminData.notifications)||[]).find(x=>x.id===id);
 if(!n||n.read)return;
 try{
  const d=await api({action:'notifMarkRead',pin:pin(),adminToken,id});
  adminData.notifications=d.notifications;adminData.notifUnread=d.notifUnread;
  renderAdmin();
 }catch(e){toastMsg(e.message,false)}
}
async function markAllNotifRead(){
 try{
  const d=await api({action:'notifMarkRead',pin:pin(),adminToken});
  adminData.notifications=d.notifications;adminData.notifUnread=d.notifUnread;
  renderAdmin();toastMsg('✅ All notifications marked as read.');
 }catch(e){toastMsg(e.message,false)}
}
function renderAdmin(){
 const savedInputs={};document.querySelectorAll('#adminBox input[id],#adminBox textarea[id],#adminBox select[id]').forEach(el=>{if(el.type!=='file'&&!['woDay','woTitle','woExercises'].includes(el.id))savedInputs[el.id]={value:el.value,checked:el.checked}});
 const restoreInputs=()=>{Object.entries(savedInputs).forEach(([id,v])=>{const el=byId(id);if(el){el.value=v.value;if(el.type==='checkbox')el.checked=v.checked}})};
 const reqs=adminData.joinRequests;
 byId('adminBox').innerHTML=`
 ${(adminData.adminLog||[]).length?`<div class="notif-card"><div class="notif-head"><span class="notif-big">🧾</span><div><h3 style="margin:0">Recent admin actions</h3>
 <p class="muted" style="margin:2px 0 0">Who approved or changed what, with the time.</p></div></div>
 ${(adminData.adminLog||[]).slice(0,15).map(l=>`<div class="admin-log-item"><span style="flex:1"><b>${esc(l.text)}</b><br><span class="muted">By ${esc(l.by||'Admin')} • ${fmt(l.at)}</span></span></div>`).join('')}</div>`:''}
 <h3>Join Window</h3>
 ${joinWindowAdminHtml()}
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
 ${c.hasImage?`<img class="notice-thumb" data-complaint-img="${esc(c.id)}" alt="${esc(c.machine)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
 ${c.decidedBy?`<div class="by-line">${c.status==='approved'?'✅ Approved':'❌ Rejected'} by ${esc(c.decidedBy)} • ${fmt(c.decidedAt)}</div>`:''}
 ${c.status==='pending'?`<div class="row" style="margin-top:10px"><button class="btn small green" onclick="decideComplaint('${c.id}','complaintApprove')">Approve</button><button class="btn small" onclick="decideComplaint('${c.id}','complaintReject')">Reject</button></div>`:''}<div class="row" style="margin-top:8px"><button class="btn small grey" onclick="downloadApplicationPdf('${c.id}')">⬇ Download Application (PDF)</button><button class="btn small" onclick="delComplaint('${c.id}')">🗑️ Delete</button></div></div>`).join(''):'<p class="muted">No complaints or demands yet.</p>'}
 <h3>Feedback (${(adminData.feedbacks||[]).length})</h3>
 ${(adminData.feedbacks||[]).length?(adminData.feedbacks||[]).map(f=>`<div class="card ${f.seen?'fb-read':'fb-new'}"><b>${esc(f.name)}</b>
 <span class="tag" style="color:#ffd97a">${'★'.repeat(Math.max(0,Math.min(5,f.rating||0)))}${'☆'.repeat(5-Math.max(0,Math.min(5,f.rating||0)))}</span>
 <span class="tag ${f.seen?'green':'amber'}">${f.seen?'Read':'New'}</span><br>
 <span class="muted">${f.batch?'Batch '+esc(f.batch)+' • ':''}${f.shift?esc(f.shift)+' shift • ':''}${fmt(f.createdAt)}</span>
 <p>${esc(f.message)}</p>
 ${f.reply?`<div class="fb-reply"><b>Your reply</b><p>${esc(f.reply)}</p><span class="muted">${esc(f.replyBy||'')} • ${fmt(f.replyAt)}</span></div>`:''}
 <label class="mark-read-label"><input class="mark-read-check" type="checkbox" ${f.seen?'checked':''} onchange="markFeedbackRead('${f.id}',this.checked)"> Mark as read</label>
 ${f.memberId?`<label>Reply to ${esc(f.name)}</label><textarea id="fbReply-${f.id}" rows="2" maxlength="1000" placeholder="Write your reply…"></textarea>
 <div style="margin-top:8px"><button class="btn small green" onclick="replyFeedback('${f.id}')">↩ Reply</button></div>`
 :'<p class="muted" style="margin-top:8px">Sent without login — a reply cannot be sent to this person.</p>'}
 <div style="margin-top:8px"><button class="btn small" onclick="delFeedback('${f.id}')">🗑️ Delete feedback</button></div></div>`).join(''):'<p class="muted">No feedback yet. Members can send feedback from the Feedback tab.</p>'}
 <h3>Bug Reports (${(adminData.bugReports||[]).length})</h3>
 ${(adminData.bugReports||[]).length?(adminData.bugReports||[]).map(r=>`<div class="card ${(r.status||'new')==='new'?'fb-new':'fb-read'}"><b>${esc(r.name||'Guest')}</b>
 <span class="tag ${(r.status||'new')==='resolved'?'green':(r.status||'new')==='read'?'amber':'red'}">${(r.status||'new')==='resolved'?'Resolved':(r.status||'new')==='read'?'Read':'New'}</span>
 ${r.hasScreenshot?'<span class="tag">Screenshot</span>':''}<br>
 <span class="muted">${r.batch?'Batch '+esc(r.batch)+' • ':''}${r.shift?esc(r.shift)+' shift • ':''}${r.phone?'📞 +91 '+esc(phoneDigits(r.phone))+' • ':''}${fmt(r.createdAt)}</span>
 <p>${esc(r.description)}</p>
 <p class="muted bug-meta">Page: ${esc(r.page||'—')}${r.device?' • '+esc(r.device):''}${r.screen?' • Screen '+esc(r.screen):''}${r.appVersion?' • '+esc(r.appVersion):''}${r.language?' • '+esc(r.language):''}</p>
 ${r.hasScreenshot?`<img class="notice-thumb bug-thumb" data-bug-img="${esc(r.id)}" alt="Bug screenshot by ${esc(r.name||'Guest')}" loading="lazy" onclick="if(this.src)openNoticeImage(this.src)">`:''}
 ${r.reply?`<div class="fb-reply"><b>Your reply</b><p>${esc(r.reply)}</p><span class="muted">${esc(r.replyBy||'')} • ${fmt(r.replyAt)}</span></div>`:''}
 ${r.status==='resolved'?`<div class="by-line">✅ Resolved by ${esc(r.resolvedBy||'Admin')} • ${fmt(r.resolvedAt)}</div>`:''}
 <label class="mark-read-label"><input class="mark-read-check" type="checkbox" ${(r.status||'new')!=='new'?'checked':''} onchange="setBugStatus('${r.id}',this.checked?'read':'new')"> Mark as read</label>
 <div class="row" style="margin-top:8px">${r.status==='resolved'
   ?`<button class="btn small grey" onclick="setBugStatus('${r.id}','read')">Reopen</button>`
   :`<button class="btn small green" onclick="setBugStatus('${r.id}','resolved')">✅ Mark resolved</button>`}</div>
 ${r.memberId?`<label>Reply to ${esc(r.name)}</label><textarea id="bugReply-${r.id}" rows="2" maxlength="1000" placeholder="Write your reply…"></textarea>
 <div style="margin-top:8px"><button class="btn small green" onclick="replyBug('${r.id}')">↩ Reply</button></div>`
 :'<p class="muted" style="margin-top:8px">Sent without login — a reply cannot be sent to this person.</p>'}
 <div style="margin-top:8px"><button class="btn small" onclick="delBug('${r.id}')">🗑️ Delete bug report</button></div></div>`).join(''):'<p class="muted">No bug reports yet. Members can report a bug from the Feedback tab.</p>'}
 <h3>Attendance Records</h3><div id="adminAttendanceBox"></div>
 <h3>Download Record</h3>
 <p class="muted">Choose a month and download the full monthly attendance record — every member, batch, shift, mobile, visit days and entry/exit times.</p>
 <label>Month</label><input type="month" id="dlMonth">
 <div class="row" style="margin-top:10px"><button class="btn small green" onclick="downloadMonthlyPdf()">⬇ Download PDF</button><button class="btn small grey" onclick="downloadMonthlyExcel()">⬇ Download Excel (CSV)</button></div>
 <h3>Monthly Certificate</h3>
 <p class="muted">Choose a month — Monthly Championship Points decide the ranking. Ranks 1–3 receive place certificates and ranks 4–10 receive Regular Member Appreciation certificates; everyone tied at rank 3 or rank 10 is included.</p>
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
 ${n.hasImage?`<img class="notice-thumb" src="/api/state?noticeImg=${encodeURIComponent(n.id)}" alt="${esc(n.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
 <input id="chgImg-${n.id}" type="file" accept="image/*" style="display:none" onchange="changeNoticeImage('${n.id}',this)">
 <input id="chgPdf-${n.id}" type="file" accept="application/pdf,.pdf" style="display:none" onchange="changeNoticePdf('${n.id}',this)">
 ${n.pdf?pdfCardHtml(n):''}
 <div class="row" style="margin-top:8px"><button class="btn small ${n.pinned?'green':'grey'}" onclick="pinNotice('${n.id}',${n.pinned?'false':'true'})">${n.pinned?'📌 Unpin':'📌 Pin on top'}</button><button class="btn small grey" onclick="editNotice('${n.id}')">Edit</button><button class="btn small" onclick="delNotice('${n.id}')">Delete</button></div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="document.getElementById('chgImg-${n.id}').click()">${n.hasImage?'Change image':'Add image'}</button>${n.hasImage?`<button class="btn small grey" onclick="removeNoticeImage('${n.id}')">Remove image</button>`:''}</div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="document.getElementById('chgPdf-${n.id}').click()">${n.pdf?'Change PDF':'Add PDF'}</button>${n.pdf?`<button class="btn small grey" onclick="removeNoticePdf('${n.id}')">Remove PDF</button>`:''}</div></div>`).join('')||'<p class="muted">No notices.</p>'}
 <h3>Gallery photos (${(adminData.photos||[]).length})</h3>
 <p class="muted">Member photos appear in the Gallery right away — no approval needed. Every pic is removed from the Gallery 24 hours after posting (copies in server backups may remain for a limited time). Remove any photo from here.</p>
 ${(adminData.photos||[]).length?(adminData.photos||[]).map(ph=>`<div class="card"><b>${esc(ph.name)}</b>
 <span class="photo-left">${photoTimeLeft(ph)}</span><br>
 <span class="muted">${ph.caption?esc(ph.caption)+' • ':''}❤️ ${esc(ph.likes||0)} • ${fmt(ph.createdAt)}</span>
 <img class="notice-thumb" data-photo-thumb="${esc(ph.id)}" ${safeImageSrc(photoImages[ph.id])?`src="${safeImgAttr(photoImages[ph.id])}"`:''} alt="Gallery pic by ${esc(ph.name)}" loading="lazy" onclick="if(this.src)openNoticeImage(this.src)">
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
 <div><label>Cost (₹)</label><input id="mtCost" inputmode="numeric" placeholder="0"></div></div>
 <label>Date</label><input id="mtDate" type="date">
 <button class="btn" id="mtSave" onclick="saveMaintenance()">Add Maintenance Entry</button>
 ${(adminData.maintenance||[]).map(m=>`<div class="card"><b>${esc(m.title)}</b>
 <span class="tag ${m.status==='Done'?'green':'amber'}">${esc(m.status)}</span>
 ${m.description?`<p>${esc(m.description)}</p>`:''}
 ${m.hasImage?`<img class="notice-thumb" data-maint-img="${esc(m.id)}" alt="${esc(m.title)}" loading="lazy" onclick="openNoticeImage(this.src)">`:''}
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
 <h3>Danger zone</h3>
 <p class="muted">Tap <b>View</b> first to see exactly what will be deleted. Delete one thing at a time — everything else stays safe. Each delete asks for confirmation and your Admin PIN again.</p>
 ${dangerZoneHtml()}
 <h3>Chat blocked members (${adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).length})</h3>
 ${adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).length?adminData.members.filter(m=>m.chatBlocked||m.chatWarnings).map(m=>`<div class="card"><b>${esc(m.name)}</b>
 <span class="tag ${m.chatBlocked?'red':'amber'}">${m.chatBlocked?'Chat blocked':'Warning '+esc(m.chatWarnings||0)}</span><br>
 <span class="muted">Warnings: ${esc(m.chatWarnings||0)}${m.chatBlocked?' • Chat is blocked':''}</span>
 <div style="margin-top:8px"><button class="btn small green" onclick="unblockChat('${esc(m.id)}')">Unblock chat</button></div></div>`).join('')
 :'<p class="muted">No chat warnings or blocks.</p>'}
 <h3>Members (${adminData.members.length})</h3>
 ${adminData.members.map(m=>`<div class="card"><b>${esc(m.name)}</b> <span class="muted">+91 ${esc(phoneDigits(m.phone))}</span><br>${batchTag(m.batch)}<span class="tag">${esc(m.shift)}</span><span class="tag">${esc(m.designation)}</span><span class="tag ${m.hasPin?'green':'amber'}">${m.hasPin?'PIN set':'No PIN yet'}</span>${m.chatBlocked?'<span class="tag red">Chat blocked</span>':(m.chatWarnings?'<span class="tag amber">Chat warning '+esc(m.chatWarnings)+'</span>':'')}
 ${m.approvedBy?`<div class="by-line">✅ Approved by ${esc(m.approvedBy)} • ${fmt(m.approvedAt)}</div>`:''}${m.addedBy?`<div class="by-line">Added by ${esc(m.addedBy)} • ${fmt(m.addedAt)}</div>`:''}${m.pinResetBy?`<div class="by-line">🔑 PIN reset by ${esc(m.pinResetBy)} • ${fmt(m.pinResetAt)}</div>`:''}${m.chatUnblockedBy?`<div class="by-line">Chat unblocked by ${esc(m.chatUnblockedBy)} • ${fmt(m.chatUnblockedAt)}</div>`:''}
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="resetMemberPin('${m.id}')">Reset PIN</button></div>
 <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="editMemberPhone('${m.id}')">Edit mobile</button><button class="btn small" onclick="delMember('${m.id}')">Remove member</button></div></div>`).join('')}
 ${adminBottomHtml()}`;
 organiseAdminPanel();
 fillAdminAttendance();
 fillAdminWorkout();
 restoreInputs();
 loadPhotoImages();
 loadMaintImages();
 updateBioPanelCard();
 updateNotifCard();
 updateAdminBadge();
 if(adminBottomOpen==='notif')markNotifsSeen();
}
const delPhoto=id=>{if(confirm('Remove this gallery photo?')){delete photoImages[id];adminAct({action:'photoDelete',id},'Photo removed.')}};
function fillAdminWorkout(){
 const day=adminWorkoutDay||todayKeyIST();adminWorkoutDay=day;
 const plan=(adminData&&adminData.workout)||S.workout||{};
 const d=plan[day]||{title:'',exercises:[]};
 if(byId('woDay'))byId('woDay').value=day;
 if(byId('woTitle'))byId('woTitle').value=d.title||'';
 if(byId('woExercises'))byId('woExercises').value=(d.exercises||[]).join('\n');
}
function adminWorkoutDayChanged(){adminWorkoutDay=byId('woDay').value;fillAdminWorkout()}
function saveWorkout(){adminWorkoutDay=byId('woDay').value;
 adminAct({action:'workoutSave',day:adminWorkoutDay,title:byId('woTitle').value,exercises:byId('woExercises').value},'✅ Workout plan saved.')}
function resetWorkout(){adminWorkoutDay=byId('woDay').value;
 if(confirm('Reset this day to the default workout plan?'))adminAct({action:'workoutReset',day:adminWorkoutDay},'Workout reset to default.')}
let adminActBusy=false;
async function adminAct(body,msg){if(adminActBusy){toastMsg('⏳ Ek kaam chal raha hai, ek second rukiye.',false);return false}adminActBusy=true;try{return await adminActInner(body,msg)}finally{adminActBusy=false}}
async function adminActInner(body,msg){if(!adminUnlocked||(!adminPin&&!adminToken)){toastMsg('🔒 Admin Panel is locked. Enter your PIN to open it.',false);return false}if(!adminName){askAdminWho();toastMsg('👋 Please choose who is in the Admin Panel first.',false);return false}try{const d=await api({...body,pin:pin(),adminToken,adminName});if(d.state)S=d.state;render();if(adminData)renderAdmin();toastMsg(msg);api({action:'adminState',pin:pin(),adminToken}).then(fresh=>{adminData=fresh;if(adminUnlocked)renderAdmin()}).catch(()=>{});return true}catch(e){if(/Wrong admin PIN/i.test(e.message))lockAdmin(false);toastMsg(e.message,false)}}
// Join Window ON/OFF (Dilip, 2026-12-30): alag saaf switch Admin
// Panel mein. ON = naye member join request bhej sakte hain, OFF =
// form ki jagah "Join window is closed". Badalne wale ka naam
// Recent admin actions + yahin Changed by mein aata hai.
// Dilip 2026-12-30: bada Turn ON/OFF button hataya, bas switch rakha.
function joinWindowAdminHtml(){
 const st=(adminData&&adminData.settings)||S.settings||{};
 const open=st.joinOpen===true;
 return `<div class="card join-window-card">
 <div class="join-window-row">
  <div class="join-window-main"><b class="join-window-title">Join window is ${open?'ON':'OFF'}</b>
  <p class="muted join-window-desc" style="margin:4px 0 0">${open?'New members can send a join request right now.':'Join window is closed — new members cannot send a join request. Login for existing members keeps working.'}</p>
  ${st.joinChangedBy?`<div class="by-line">Changed by ${esc(st.joinChangedBy)} • ${fmt(st.joinChangedAt)}</div>`:''}</div>
  <button type="button" class="join-switch ${open?'on':''}" role="switch" aria-checked="${open}" aria-label="Join Window ${open?'ON':'OFF'}" onclick="setJoinWindow(!this.classList.contains('on'))"><span class="join-switch-label join-switch-off">OFF</span><span class="join-switch-label join-switch-on">ON</span><span class="join-switch-knob"></span></button>
 </div>
 </div>`;
}
let joinWindowSaving=false,joinWindowQueued=null,joinWindowConfirmed=null;
function paintJoinWindow(open){
 for(const holder of [S,adminData]){if(holder){holder.settings=holder.settings||{};holder.settings.joinOpen=open}}
 document.querySelectorAll('.join-switch').forEach(btn=>{
  btn.classList.toggle('on',open);btn.setAttribute('aria-checked',String(open));
  btn.setAttribute('aria-label','Join Window '+(open?'ON':'OFF'));btn.setAttribute('aria-busy',String(joinWindowSaving));
 });
 document.querySelectorAll('.join-window-title').forEach(el=>el.textContent='Join window is '+(open?'ON':'OFF'));
 document.querySelectorAll('.join-window-desc').forEach(el=>el.textContent=open?'New members can send a join request right now.':'Join window is closed — new members cannot send a join request. Login for existing members keeps working.');
 document.querySelectorAll('.admin-sec .as-badge').forEach(el=>{
  if(el.textContent==='ON'||el.textContent==='OFF'){el.textContent=open?'ON':'OFF';el.style.background=open?'#1a9e4b':'#8a8a8a'}
 });
}
async function setJoinWindow(open){
 open=!!open;
 if(!adminUnlocked||(!adminPin&&!adminToken)){toastMsg('🔒 Admin Panel is locked. Enter your PIN to open it.',false);return false}
 if(!adminName){askAdminWho();toastMsg('👋 Please choose who is in the Admin Panel first.',false);return false}
 if(joinWindowConfirmed===null)joinWindowConfirmed=((adminData&&adminData.settings)||S.settings||{}).joinOpen===true;
 // Turant response: switch pehle badalta hai, server save background mein.
 paintJoinWindow(open);buzzTick();
 if(joinWindowSaving){joinWindowQueued=open;paintJoinWindow(open);return}
 joinWindowSaving=true;paintJoinWindow(open);
 let target=open;
 try{
  while(true){
   const d=await api({action:'setJoinWindow',open:target,pin:pin(),adminToken,adminName});
   joinWindowConfirmed=target;
   if(d.state)S=d.state;
   api({action:'adminState',pin:pin(),adminToken}).then(fresh=>{adminData=fresh;paintJoinWindow(target)}).catch(()=>{});
   if(joinWindowQueued===null||joinWindowQueued===target){joinWindowQueued=null;break}
   target=joinWindowQueued;joinWindowQueued=null;paintJoinWindow(target);
  }
  joinWindowSaving=false;render();paintJoinWindow(target);
  toastMsg(target?'✅ Join window is ON — new members can send a join request.':'Join window is OFF — join window is closed for new members.');
 }catch(e){
  joinWindowSaving=false;joinWindowQueued=null;
  paintJoinWindow(joinWindowConfirmed);
  if(/Wrong admin PIN/i.test(e.message))lockAdmin(false);
  render();if(adminUnlocked)renderAdmin();
  toastMsg(e.message,false);
 }
}
const decide=(id,a)=>adminAct({action:a,id},a==='approve'?('✅ Approved by '+adminName+' — member added.'):('❌ Rejected by '+adminName+'.'));
const decideProfile=(id,decision)=>adminAct({action:'profileUpdateDecide',id,decision},decision==='approve'?('✅ Profile update approved by '+adminName+'.'):('❌ Profile update rejected by '+adminName+'.'));
const decideComplaint=(id,a)=>adminAct({action:a,id},a==='complaintApprove'?('✅ Approved by '+adminName+'.'):('❌ Rejected by '+adminName+'.'));
const addMember=()=>{if(!byId('aName').value.trim())return toastMsg('Please enter the member name.',false);
 if(byId('aBatch').value.trim()&&!/^\d{4}$/.test(byId('aBatch').value.trim()))return toastMsg('Batch must be a year like 2024, or leave it blank.',false);
 if(!byId('aDesig').value.trim())return toastMsg('Please enter the designation.',false);
 if(byId('aMemberPin').value.trim()&&!/^\d{4}$/.test(byId('aMemberPin').value.trim()))return toastMsg('Member PIN must be exactly 4 digits, or leave it blank.',false);
 const pe=phoneError(byId('aPhone').value);if(pe)return toastMsg(pe,false);adminAct({action:'addMember',name:byId('aName').value,batch:byId('aBatch').value,shift:byId('aShift').value,designation:byId('aDesig').value,phone:phoneDigits(byId('aPhone').value),memberPin:byId('aMemberPin').value.trim()},'✅ Member added.')};
const resetMemberPin=(id)=>{const name=((adminData.members||[]).find(m=>m.id===id)||{}).name||'this member';const v=prompt('Set a new 4-digit PIN for '+name+'. Tell the member this PIN — they will login with it. They will be logged out everywhere.');
 if(v===null)return;
 if(!/^\d{4}$/.test(v.trim()))return toastMsg('PIN must be exactly 4 digits.',false);
 adminAct({action:'memberPinReset',id,newPin:v.trim()},'✅ New PIN set for '+name+'. Please tell the member their new PIN.')}
const delMember=id=>{if(confirm('Remove this member?'))adminAct({action:'deleteMember',id},'Member removed.')};
const unblockChat=(id)=>{const name=((adminData.members||[]).find(m=>m.id===id)||{}).name||'this member';if(confirm('Unblock chat for '+name+'? Their warning count will be cleared.'))adminAct({action:'adminChatUnblock',id},'✅ Chat unblocked for '+name+'.')};
const editMemberPhone=(id)=>{const mm=(adminData.members||[]).find(m=>m.id===id)||{};const name=mm.name||'this member';const v=prompt('Mobile number for '+name+' — type the 10-digit number after +91',phoneDigits(mm.phone));if(v===null)return;
 const pe=phoneError(v);if(pe)return toastMsg(pe,false);
 adminAct({action:'editMemberPhone',id,phone:phoneDigits(v)},'✅ Mobile number updated.')};
function openNoticeImage(src){const img=byId('imgOverlayImg');if(!setSafeImgSrc(img,src))return;const ov=byId('imgOverlay');ov.classList.add('open');if(ov.focus)ov.focus({preventScroll:true})}
function closeNoticeImage(){byId('imgOverlay').classList.remove('open');byId('imgOverlayImg').removeAttribute('src')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNoticeImage()});
async function fileToNoticeImage(file,maxDim=1080,targetChars=520000){
 if(!file||!file.type||!file.type.startsWith('image/'))throw new Error('Please choose an image file.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('This image could not be read. Please choose another image.'));if(!setSafeImgSrc(i,url))reject(new Error('This image could not be read. Please choose another image.'))});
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
const DANGER_ITEMS=[
 ['attendance','🗓️ Attendance records','All In/Out attendance history and streaks will be deleted. Members, notices and everything else will stay.'],
 ['members','👥 Members','All members, profile photos, logins, attendance history, gallery photos, chats, trainer records and sessions will be deleted. Notices, equipment and settings will stay.'],
 ['joinRequests','📨 Join requests','All pending and old join requests will be deleted. Members will stay.'],
 ['notices','📢 Notices','All notices with their images and PDFs will be deleted. Everything else will stay.'],
 ['gallery','📸 Gallery photos','All live gallery photos will be deleted. Everything else will stay.'],
 ['chat','💬 Chat messages','All 1-to-1 chat messages will be deleted. Members will stay.'],
 ['complaints','🛠️ Complaints & demands','All member complaints and demands will be deleted, including their linked maintenance entries. Other maintenance entries and equipment will stay.'],
 ['feedback','⭐ Feedback','All feedback messages will be deleted. Everything else will stay.'],
 ['bugReports','🐞 Bug Reports','All bug reports and their screenshots will be deleted. Everything else will stay.'],
 ['maintenance','🔧 Maintenance entries','All maintenance entries will be deleted. Complaints and equipment will stay.'],
 ['equipment','🏋️ Equipment list','The full equipment list will be deleted. Everything else will stay.'],
 ['notifications','🔔 Admin notifications','All admin notifications will be deleted. Everything else will stay.']
];
function dangerZoneHtml(){
 const counts=(adminData&&adminData.dangerCounts)||{};
 return DANGER_ITEMS.map(([key,label])=>`<div class="danger-item"><span class="danger-label">${label}</span><span class="danger-count">${counts[key]??0}</span><button class="btn small grey danger-view-btn" onclick="dangerView('${key}')">👁️ View</button><button class="btn small danger-btn" onclick="dangerDelete('${key}')">Delete</button></div>`).join('');
}
const dangerDelete=(key)=>{
 const item=DANGER_ITEMS.find(x=>x[0]===key);if(!item)return;
 if(!confirm('⚠️ DANGER: Delete '+item[1].replace(/^\S+\s/,'')+'?\n\n'+item[2]+'\n\nThis cannot be undone.'))return;
 const v=prompt('Enter the Admin PIN again to confirm deleting only this:');
 if(v===null)return;
 if(!v.trim())return toastMsg('Admin PIN is required for the Danger Zone.',false);
 adminAct({action:'dangerDelete',category:key,confirmPin:v.trim()},'✅ Deleted: '+item[1].replace(/^\S+\s/,'')+'. Everything else is safe.');
};
// Danger Zone View (Dilip, 2026-12-30): delete se pehle dekho kya-kya
// delete hoga. Sirf dekhne ke liye — yahan se kuch delete nahi hota.
let dangerViewBusy=false;
async function dangerView(key){
 const item=DANGER_ITEMS.find(x=>x[0]===key);if(!item||dangerViewBusy)return;
 if(!adminUnlocked||(!adminPin&&!adminToken)){toastMsg('🔒 Admin Panel is locked. Enter your PIN to open it.',false);return false}
 dangerViewBusy=true;
 try{
  const d=await api({action:'dangerView',category:key,pin:pin(),adminToken});
  byId('dangerViewTitle').textContent=item[1];
  byId('dangerViewSub').innerHTML='This is what will be deleted if you tap Delete for this. <b>Nothing is deleted from here.</b> Total: <b>'+esc(d.total)+'</b>'+(d.truncated?' • showing first '+esc(d.shown):'');
  byId('dangerViewList').innerHTML=(d.items||[]).length
   ? d.items.map((x,i)=>`<div class="danger-view-row"><span class="danger-view-no">${i+1}</span><span class="danger-view-meta"><b>${esc(x.title)}</b>${x.detail?`<br><span class="muted">${esc(x.detail)}</span>`:''}</span></div>`).join('')
   : '<p class="muted">Nothing here — this list is empty, so there is nothing to delete.</p>';
  byId('dangerViewOverlay').classList.add('open');
 }catch(e){toastMsg(e.message,false)}
 dangerViewBusy=false;
}
function closeDangerView(){byId('dangerViewOverlay').classList.remove('open')}
const saveWa=()=>adminAct({action:'setWhatsapp',link:byId('waLink').value},'✅ WhatsApp link saved.');
function saveMaintenance(){
 const body={action:editMaintId?'maintenanceEdit':'maintenanceAdd',id:editMaintId,
  title:byId('mtTitle').value,description:byId('mtDesc').value,status:byId('mtStatus').value,
  cost:byId('mtCost').value,date:byId('mtDate').value};
 const wasEdit=!!editMaintId;editMaintId=null;
 adminAct(body,wasEdit?'✅ Maintenance entry updated.':'✅ Maintenance entry added.');
}
function editMaintenance(id){const m=(adminData.maintenance||[]).find(x=>x.id===id);if(!m)return;
 editMaintId=id;byId('mtTitle').value=m.title;byId('mtDesc').value=m.description||'';
 byId('mtStatus').value=m.status;byId('mtCost').value=m.cost||0;byId('mtDate').value=m.date||'';
 byId('mtSave').textContent='Save Maintenance Entry';byId('mtTitle').scrollIntoView({behavior:'smooth',block:'center'});}
const delMaintenance=id=>{if(confirm('Delete this maintenance entry?'))adminAct({action:'maintenanceDelete',id},'Maintenance entry deleted.')};
function saveEquipment(){
 const body={action:editEquipId?'equipmentEdit':'equipmentAdd',id:editEquipId,
  name:byId('eqName').value,quantity:byId('eqQty').value,condition:byId('eqCond').value,note:byId('eqNote').value};
 const wasEdit=!!editEquipId;editEquipId=null;
 adminAct(body,wasEdit?'✅ Equipment updated.':'✅ Equipment added.');
}
function editEquipment(id){const e=(adminData.equipment||[]).find(x=>x.id===id);if(!e)return;
 editEquipId=id;byId('eqName').value=e.name;byId('eqQty').value=e.quantity;
 byId('eqCond').value=e.condition;byId('eqNote').value=e.note||'';
 byId('eqSave').textContent='Save Equipment';byId('eqName').scrollIntoView({behavior:'smooth',block:'center'});}
const delEquipment=id=>{if(confirm('Delete this equipment?'))adminAct({action:'equipmentDelete',id},'Equipment deleted.')};
const BOTTOM_TABS=['profile','attendance','members','leaderboardTab','records','workout','maintenance','equipment','notices','more'];
// Two-page layout (Dilip, 2026-12-30): pehla page Dashboard, second
// page Menu (khula section + neeche floating liquid glass tab bar).
// Tab naam/order/icon wahi hain jo pehle the. Koi bhi section khulne
// par Menu page aa jata hai; Dashboard pill se pehla page wapas.
let lastMenuTab='attendance';
const MENU_SECTIONS=['attendance','members','leaderboardTab','records','workout','maintenance','equipment','notices','more'];
function showPage(page){
 document.body.classList.toggle('page-dashboard',page==='dashboard');
 document.body.classList.toggle('page-menu',page==='menu');
 document.body.classList.remove('page-profile','page-section');
 if(page==='dashboard')window.__bugLastPage='dashboard';
 if(page==='menu'){const openNow=document.querySelector('section.on');
  if(!openNow||openNow.id==='profile')showSection(lastMenuTab||'attendance');}
 const open=document.querySelector('section.on');
 const d=byId('pageDashBtn'),m=byId('pageMenuBtn'),pr=byId('pageProfileBtn');
 if(d)d.classList.toggle('on',page==='dashboard');
 if(m)m.classList.toggle('on',page==='menu'&&(!open||open.id!=='profile'));
 if(pr)pr.classList.toggle('on',page==='menu'&&!!open&&open.id==='profile');
 if(window.syncPageLens)syncPageLens();
 window.scrollTo({top:0});
}
function openProfilePage(){showSection('profile');window.scrollTo({top:0})}
function openDashSection(id){showSection(id);window.scrollTo({top:0})}
function showSection(id){
 const target=byId(id);if(!target)return false;
 document.body.classList.remove('page-dashboard','page-menu','page-profile','page-section');
 document.body.classList.add(MENU_SECTIONS.includes(id)?'page-menu':id==='profile'?'page-profile':'page-section');
 const d=byId('pageDashBtn'),m=byId('pageMenuBtn'),pr=byId('pageProfileBtn');
 if(d)d.classList.remove('on');
 if(m)m.classList.toggle('on',MENU_SECTIONS.includes(id));
 if(pr)pr.classList.toggle('on',id==='profile');
 document.querySelectorAll('section').forEach(s=>s.classList.remove('on'));
 target.classList.add('on');
 document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===id));
 const tg=byId('topGallery'),tc=byId('topChat');
 if(tg)tg.classList.toggle('on',id==='gallery');
 if(tc)tc.classList.toggle('on',id==='chat');
 if(BOTTOM_TABS.includes(id))lastMainTab=id;
 if(id!=='profile'&&BOTTOM_TABS.includes(id))lastMenuTab=id;
 if(id!=='more'&&id!=='admin')window.__bugLastPage=id;
 if(window.syncPageLens)try{syncPageLens()}catch(e){}
 // Navigation pehle, render baad mein: kisi section ke render error se
 // tap dead nahi hona chahiye, khula section hamesha dikhega.
 requestAnimationFrame(()=>{
  try{
   if(id==='gallery'&&S)loadPhotoImages();
   if(id==='more'&&typeof markFeedbackRepliesSeen==='function')markFeedbackRepliesSeen();
   if(id==='more'&&typeof markBugRepliesSeen==='function')markBugRepliesSeen();
   if(window.renderSectionNow&&S&&!['attendance','members','notices','more'].includes(id))renderSectionNow(id);
   else if(S&&['attendance','members','notices','more'].includes(id))render();
  }catch(e){console.error('section render',id,e)}
 });
 return true;
}

// Unified Liquid Glass lens (Dilip reference video, 2026-12-31):
// ek hi pill, teen segment, saaf oval glass lens active segment par.
// Bar par ungli drag karne se lens ungli ke saath chalta hai, halka
// bada hota hai, chhodne par sabse paas wale segment par snap hokar
// wahi page khulta hai. Tap pehle jaisa hi hai.
function navIndexNow(){
 if(document.body.classList.contains('page-dashboard'))return 0;
 const open=document.querySelector('section.on');
 return open&&open.id==='profile'?2:1;
}
function lensSegW(){
 const pill=byId('pagePill');if(!pill)return 0;
 return (pill.clientWidth-12)/3;
}
function setLensPos(centerIdx,scale){
 const lens=byId('pageLens');if(!lens)return;
 const w=lensSegW();
 const x=Math.max(0,Math.min(2,centerIdx))*w;
 const reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 lens.style.transform='translateX('+x+'px) scale('+(reduced?1:(scale||1))+')';
}
function syncPageLens(){
 const pill=byId('pagePill');if(!pill||pill.classList.contains('dragging'))return;
 setLensPos(navIndexNow(),1);
 pill.querySelectorAll('button[data-nav-index]').forEach(b=>b.classList.remove('lens-preview'));
}
window.syncPageLens=syncPageLens;
(function initPageLensDrag(){
 const pill=byId('pagePill');if(!pill)return;
 let pid=null,startX=0,startIdx=0,dragging=false,suppressClick=false,curIdx=0;
 const idxFromClientX=x=>{
  const r=pill.getBoundingClientRect(),w=(r.width-12)/3;
  return Math.max(0,Math.min(2,(x-r.left-6)/w-0.5));
 };
 const preview=idx=>{
  const near=Math.round(idx);
  pill.querySelectorAll('button[data-nav-index]').forEach(b=>
   b.classList.toggle('lens-preview',Number(b.dataset.navIndex)===near));
 };
 pill.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
  pid=e.pointerId;startX=e.clientX;startIdx=navIndexNow();curIdx=startIdx;dragging=false;
  // PC fix: pointer capture turant lene se mouse click button tak
  // nahi pahunchta tha. Capture sirf drag shuru hone par lo.
 });
 pill.addEventListener('pointermove',e=>{
  if(e.pointerId!==pid)return;
  const dx=e.clientX-startX;
  if(!dragging&&Math.abs(dx)>7){dragging=true;pill.classList.add('dragging');try{pill.setPointerCapture(pid)}catch(err){}}
  if(!dragging)return;
  e.preventDefault();
  curIdx=idxFromClientX(e.clientX);
  setLensPos(curIdx,1.09);
  preview(curIdx);
 },{passive:false});
 const finish=e=>{
  if(e.pointerId!==pid)return;
  const wasDragging=dragging;pid=null;dragging=false;
  pill.classList.remove('dragging');
  pill.querySelectorAll('button[data-nav-index]').forEach(b=>b.classList.remove('lens-preview'));
  if(!wasDragging)return;
  suppressClick=true;setTimeout(()=>{suppressClick=false},350);
  const idx=Math.round(curIdx);
  if(idx===startIdx){syncPageLens();return}
  if(idx===0)showPage('dashboard');
  else if(idx===1)showPage('menu');
  else openProfilePage();
  syncPageLens();
 };
 pill.addEventListener('pointerup',finish);
 pill.addEventListener('pointercancel',finish);
 pill.addEventListener('click',e=>{
  if(suppressClick){e.preventDefault();e.stopPropagation()}
 },true);
 window.addEventListener('resize',syncPageLens);
 syncPageLens();
})();

// Liquid Glass bottom nav swipe (Dilip, 2026-12-31): Dashboard ->
// Menu -> Profile, swipe left = next, swipe right = previous, ends
// par ruk jata hai (wrap nahi). Vertical scroll, tab bar, chat/
// gallery, inputs, sliders, crop/pinch, notice zoom, tables,
// modals aur PIN pad par swipe kabhi hijack nahi hota.
function mainPageIndex(){
 if(document.body.classList.contains('page-dashboard'))return 0;
 const open=document.querySelector('section.on');
 return open&&open.id==='profile'?2:1;
}
function animatePageSwipe(cls){
 if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 document.body.classList.remove('swipe-next','swipe-prev','swipe-end-next','swipe-end-prev');
 void document.body.offsetWidth;
 document.body.classList.add(cls);
 setTimeout(()=>document.body.classList.remove(cls),420);
}
function goMainPage(idx,dir){
 idx=Math.max(0,Math.min(2,idx));
 const cur=mainPageIndex();
 if(idx===cur){animatePageSwipe(dir>0?'swipe-end-next':'swipe-end-prev');return}
 animatePageSwipe(dir>0?'swipe-next':'swipe-prev');
 if(idx===0)showPage('dashboard');
 else if(idx===1)showPage('menu');
 else openProfilePage();
}
const SWIPE_EXCLUDE='input,textarea,select,button,a,label,[contenteditable="true"],nav,#tabs,.page-pill,.day-chips,table,.greeting-overlay,.who-overlay,.crop-overlay,#imgOverlay,.pin-pad,[data-no-swipe]';
function swipeExcluded(target){
 if(!target||!target.closest)return true;
 if(target.closest(SWIPE_EXCLUDE))return true;
 // Koi bhi horizontal scroller (chat/gallery rows, tables) chhodo.
 let el=target;
 while(el&&el!==document.body){
  if(el.scrollWidth>el.clientWidth+8){
   const ox=getComputedStyle(el).overflowX;
   if(ox==='auto'||ox==='scroll')return true;
  }
  el=el.parentElement;
 }
 // Khula modal/popup ho to page swipe bilkul nahi.
 if(document.querySelector('.greeting-overlay.open,.who-overlay.open,.crop-overlay.open,#imgOverlay.open'))return true;
 return false;
}
(function initPageSwipe(){
 let startX=0,startY=0,startT=0,tracking=false,locked=0,pointerId=null;
 document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'||!e.isPrimary)return;
  if(swipeExcluded(e.target)){tracking=false;return}
  startX=e.clientX;startY=e.clientY;startT=Date.now();tracking=true;locked=0;pointerId=e.pointerId;
 },{passive:true});
 document.addEventListener('pointermove',e=>{
  if(!tracking||e.pointerId!==pointerId)return;
  const dx=e.clientX-startX,dy=e.clientY-startY;
  if(!locked&&Math.max(Math.abs(dx),Math.abs(dy))>14)
   locked=Math.abs(dx)>Math.abs(dy)*1.6?1:-1; // 1=horizontal, -1=vertical scroll
 },{passive:true});
 const finish=e=>{
  if(!tracking||e.pointerId!==pointerId)return;
  tracking=false;
  const dx=e.clientX-startX,dy=e.clientY-startY,dt=Date.now()-startT;
  if(locked!==1)return;
  if(Math.abs(dx)<56||Math.abs(dx)<Math.abs(dy)*1.6||dt>900)return;
  const dir=dx<0?1:-1; // left swipe = next page
  goMainPage(mainPageIndex()+dir,dir);
 };
 document.addEventListener('pointerup',finish,{passive:true});
 document.addEventListener('pointercancel',()=>{tracking=false},{passive:true});
})();
function openTopSection(id){
 if(showSection(id))byId(id).scrollIntoView({block:'start',behavior:'auto'});
}
function openAdmin(){
 // PIN screen turant samne: section + scroll pehle, baaki kaam baad mein.
 if(!showSection('admin'))return;
 const adminEl=byId('admin');
 adminEl.scrollIntoView({block:'start',behavior:'auto'});
 if(!adminUnlocked){
  try{renderPinDots();refreshPinPad()}catch(e){console.error('admin pin render',e)}
  requestAnimationFrame(()=>{
   try{refreshWebauthnButton(true)}catch(e){}
   const firstKey=document.querySelector('#pinPad .pin-key:not(:disabled)');
   if(firstKey&&window.matchMedia&&matchMedia('(pointer:fine)').matches)firstKey.focus({preventScroll:true});
  });
  // Warm the API function while the PIN is being typed.
  api().then(fresh=>{if(fresh&&fresh.members&&!adminUnlocked){S=fresh;try{render()}catch(e){}}}).catch(()=>{});
 }
}
function goBack(){const id=lastMainTab||'profile';if(showSection(id))byId(id).scrollIntoView({block:'start',behavior:'auto'})}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{
 b.classList.remove('tap');void b.offsetWidth;b.classList.add('tap');setTimeout(()=>b.classList.remove('tap'),560);
 showSection(b.dataset.t);
 window.scrollTo({top:0});
 const nav=byId('tabs');nav.scrollTo({left:b.offsetLeft-nav.clientWidth/2+b.clientWidth/2})});
// PC/desktop Menu tabs (Dilip, 2027-01-01): mouse wheel se horizontal
// scroll + drag karke scroll, taki Feedback tak aaram se pahunche.
// Mobile swipe waisa hi hai; drag ke baad galti se tab click nahi hota.
(function initTabsDesktopScroll(){
 const nav=byId('tabs');if(!nav)return;
 nav.addEventListener('wheel',e=>{
  if(nav.scrollWidth<=nav.clientWidth+4)return;
  const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  if(!d)return;
  e.preventDefault();nav.scrollLeft+=d;
 },{passive:false});
 let down=false,startX=0,startLeft=0,moved=false;
 nav.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button!==0)return;
  down=true;moved=false;startX=e.clientX;startLeft=nav.scrollLeft;
 });
 nav.addEventListener('pointermove',e=>{
  if(!down)return;
  const dx=e.clientX-startX;
  if(Math.abs(dx)>6){moved=true;nav.classList.add('drag-scroll')}
  if(moved){e.preventDefault();nav.scrollLeft=startLeft-dx}
 });
 const end=()=>{down=false;nav.classList.remove('drag-scroll');
  if(moved)setTimeout(()=>{moved=false},80)};
 nav.addEventListener('pointerup',end);
 nav.addEventListener('pointercancel',end);
 nav.addEventListener('click',e=>{
  if(moved){e.preventDefault();e.stopPropagation()}
 },true);
})();
byId('fBatch').onchange=render;byId('fShift').onchange=render;
byId('rBatch').onchange=render;byId('rSearch').oninput=render;
(async()=>{for(let attempt=0;attempt<3&&!S;attempt++){try{S=await api()}catch(e){if(attempt===2)throw e;await new Promise(r=>setTimeout(r,700*(attempt+1)))}}try{
 if(S.me)selected=S.me.id;
 render();if(window.ensureChatKey)ensureChatKey();if(window.resyncMemberPush)resyncMemberPush();
 if(location.hash.startsWith('#chat-')&&S.me){
  const peerId=location.hash.slice(6);showSection('chat');
  if(S.members.some(m=>m.id===peerId))setTimeout(()=>openChatThread(peerId),80);
 }else if(location.hash){const t=location.hash.slice(1)==='join'?'profile':location.hash.slice(1);
  if(document.querySelector('section#'+CSS.escape(t)))setTimeout(()=>{showSection(t);byId(t).scrollIntoView({block:'start'})},60)}
}catch(e){toastMsg('Could not load app data: '+e.message,false)}})();
// Live auto-refresh: every 25 seconds pull fresh data (stats, members,
// notices, records, maintenance, equipment) without reloading the page,
// so the installed app always shows the latest live update. Skipped while
// the user is typing in any form/admin field or editing, so nothing they
// are filling gets disturbed; form fields themselves are never touched.
let refreshing=false,lastTapAt=0;
document.addEventListener('pointerdown',()=>{lastTapAt=Date.now()},{passive:true});
async function autoRefresh(){
 if(refreshing||document.hidden||!S||Date.now()-lastTapAt<1500||pinEntry||pinSubmitting)return;
 const ae=document.activeElement;
 if(ae&&['INPUT','TEXTAREA','SELECT'].includes(ae.tagName))return;
 if(editMaintId||editEquipId)return;
 const ov=byId('imgOverlay');if(ov&&ov.classList.contains('open'))return;
 refreshing=true;
 try{const fresh=await api();if(fresh&&fresh.members){const sig=JSON.stringify(fresh);if(sig!==autoRefresh._sig){autoRefresh._sig=sig;S=fresh;render()}if(window.ensureChatKey)ensureChatKey()}}catch(e){}
 refreshing=false;
}
renderPinDots();
document.querySelectorAll('label').forEach(l=>{const n=l.nextElementSibling;
 if(n&&n.id&&['INPUT','SELECT','TEXTAREA'].includes(n.tagName))l.htmlFor=n.id});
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
 const url='https://gmcgymcell.vercel.app';
 const text='GYM CELL — Government Medical College, Barmer. Scan the QR or open the app: '+url;
 try{
  const r=await fetchWithTimeout('poster.jpg',{},20000);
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
  toastMsg('✅ App link copied. Paste it anywhere to share.');
 }catch(e){toastMsg('Copy this link to share: '+url)}
}
async function downloadPoster(){
 buzzTick();
 try{
  const res=await fetch('poster.jpg');
  if(!res.ok)throw new Error('poster');
  downloadBlob(await res.blob(),'gym-cell-poster.jpg');
  toastMsg('✅ Poster downloading — full HD, A4 print ready.');
 }catch(e){toastMsg('Poster download failed. Please try again.')}
}

// Buy Me a Coffee (Dilip): the top button is for payment-app
// payment through Cashfree. Paste the activated Cashfree payment
// link between the quotes below — this is the only place to change.
// Until then, tapping shows a clear pending message and points to
// the Show QR option directly below (no failing UPI deep link).
const COFFEE_PAYMENT_LINK = '';
const COFFEE_UPI_ID = 'paytm.s27wx4z@pty';
function openCoffeePayment(){
  if (/^https:\/\//i.test(COFFEE_PAYMENT_LINK)) {
    window.open(COFFEE_PAYMENT_LINK, '_blank', 'noopener');
    return;
  }
  const status = document.getElementById('coffeePaymentStatus');
  const qrBtn = document.querySelector('.coffee-show-qr-btn');
  if (status) status.hidden = false;
  toastMsg(typeof gymLang !== 'undefined' && gymLang === 'hi'
    ? 'भुगतान लिंक सक्रिय होना बाकी है। कृपया नीचे Show QR से भुगतान करें।'
    : 'Payment link activation is pending. Please use Show QR below to pay.');
  if (qrBtn) qrBtn.focus({preventScroll:true});
}
function toggleCoffeeFallback(){
  const box = document.getElementById('coffeeFallback');
  const btn = document.querySelector('.coffee-fallback-btn');
  if (!box) return;
  box.hidden = !box.hidden;
  if (btn) {
    btn.setAttribute('aria-expanded', String(!box.hidden));
    const hi = typeof gymLang !== 'undefined' && gymLang === 'hi';
    btn.textContent = box.hidden
      ? (hi ? 'QR दिखाएँ' : 'Show QR')
      : (hi ? 'QR छिपाएँ' : 'Hide QR');
  }
}
function openCoffeeQr(){
  const box = document.getElementById('coffeeQrModal');
  if (!box) return;
  box.hidden = false;
  document.body.style.overflow = 'hidden';
  const btn = box.querySelector('.coffee-actions button');
  if (btn) btn.focus({preventScroll:true});
}
function closeCoffeeQr(){
  const box = document.getElementById('coffeeQrModal');
  if (!box) return;
  box.hidden = true;
  document.body.style.overflow = '';
}
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape') closeCoffeeQr();
});
async function saveCoffeeQr(){
  try {
    const res = await fetchWithTimeout('payment-qr.webp?v=4',{},20000);
    if (!res.ok) throw new Error('qr');
    downloadBlob(await res.blob(), 'gym-cell-payment-qr.webp');
    toastMsg('✅ QR saved. Open your payment app and scan it from the gallery.');
  } catch (e) {
    window.open('payment-qr.webp?v=4', '_blank');
    toastMsg('Long-press the QR to save it, then scan it from your payment app gallery.');
  }
}
async function copyCoffeeUpi(){
  try {
    await navigator.clipboard.writeText(COFFEE_UPI_ID);
    toastMsg('✅ UPI ID copied: paytm.s27wx4z@pty');
  } catch (e) { toastMsg('Copy this UPI ID: paytm.s27wx4z@pty'); }
}
// Early taps (scripts load hone se pehle) ab asal functions se chalao.
window.__gymCoreReady=true;
try{sessionStorage.removeItem('gymcell-boot-reload')}catch(e){}
(function drainGymQueue(){
 const q=Array.isArray(window.__gymQueue)?window.__gymQueue.splice(0):[];
 q.forEach(([name,args])=>{
  try{
   if(name==='showSection')showSection(args[0]);
   else if(typeof window[name]==='function')window[name](...args);
  }catch(e){console.error('queued action',name,e)}
 });
 // Chat/Gallery script core ke baad aata hai; early open hua ho to
 // load par ek baar phir render karke list turant bhar do.
 const open=document.querySelector('section.on');
 if(open&&['chat','gallery','trainer'].includes(open.id)&&document.readyState!=='complete')
  window.addEventListener('load',()=>{try{showSection(open.id)}catch(e){}},{once:true});
})();
