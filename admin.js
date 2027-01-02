// GYM CELL Admin Panel organisation (split from app.js for deploy size)
let adminBottomOpen=null;
function toggleAdminBottom(which){
 buzzTick();
 if(typeof collapseAdminSections==='function')collapseAdminSections();
 adminBottomOpen=adminBottomOpen===which?null:which;
 renderAdmin();
 const el=document.getElementById('adminBottomRow');
 if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
}
function bioCardHtml(){
 return `<div class="bio-card">
 <div class="bio-card-head">${bioIcons()}<div><h3 style="margin:0">${bioNameFull()}</h3>
 <p class="muted" style="margin:2px 0 0">Open the Admin Panel with your ${isAppleDevice()?'face or fingerprint':'fingerprint or face'} — no PIN typing. Your PIN always keeps working as backup.</p></div></div>
 <div id="bioStatus" style="margin:10px 0"><span class="muted">Checking this device…</span></div>
 <div id="bioPanelBox">
 <label>Device name</label><input id="adminDeviceLabel" value="${esc(bioDeviceLabel())}">
 <button class="bio-btn bio-enable" id="bioEnableBtn" onclick="enableFingerprint()">${bioIcons()}<span class="bio-btn-main">Enable ${bioNameFull()} on this device</span><span class="bio-btn-sub">Tap and approve ${bioName()} on this phone</span></button>
 <p class="muted" style="font-size:13px">Works in the phone browser (${isAppleDevice()?'Safari':'Chrome'}) on this website. If the installed app does not support it, open the website in the browser and enable it there.</p>
 </div>
 ${(adminData.adminCreds||[]).length?(adminData.adminCreds||[]).map(c=>`<div class="card bio-device"><b>📱 ${esc(c.label||'Admin device')}</b><br><span class="muted">Set up ${fmt(c.createdAt)}</span>
 <div style="margin-top:8px"><button class="btn small grey" onclick="delAdminCred('${esc(c.id)}')">Remove this device</button></div></div>`).join('')
 :'<p class="muted">No device set up yet.</p>'}
 </div>`;
}
function adminBottomHtml(){
 const unread=(adminData&&adminData.notifUnread)||0;
 return `<div class="admin-bottom-row" id="adminBottomRow">
 <button class="admin-mini ${adminBottomOpen==='notif'?'open':''}" onclick="toggleAdminBottom('notif')" aria-expanded="${adminBottomOpen==='notif'}">
  <span class="am-ic">🔔${unread?`<span class="am-badge">${unread>99?'99+':unread}</span>`:''}</span><span>Notifications</span><span class="am-chev">${adminBottomOpen==='notif'?'▴':'▾'}</span>
 </button>
 <button class="admin-mini ${adminBottomOpen==='bio'?'open':''}" onclick="toggleAdminBottom('bio')" aria-expanded="${adminBottomOpen==='bio'}">
  <span class="am-ic am-bio">${bioIcons()}</span><span>Face ID</span><span class="am-chev">${adminBottomOpen==='bio'?'▴':'▾'}</span>
 </button>
 </div>
 ${adminBottomOpen==='notif'?notifCardHtml():''}
 ${adminBottomOpen==='bio'?bioCardHtml():''}`;
}

// Well-organised Admin Panel (Dilip, 2026-12-30): sections in a clean
// order as premium collapsible cards — pending work first and open,
// then Members, Notices, Maintenance, Equipment, Workout, Gallery,
// Recent admin actions, and the Notification | Face ID row last.
const adminSecOpen=new Set();
function collapseAdminSections(){
 adminSecOpen.clear();
 document.querySelectorAll('#adminBox details.admin-sec[open]').forEach(d=>{d.open=false});
}
function closeAdminBottom(){
 if(!adminBottomOpen)return;
 adminBottomOpen=null;
 const row=document.getElementById('adminBottomRow');
 if(row){
  row.querySelectorAll('.admin-mini').forEach(b=>{b.classList.remove('open');b.setAttribute('aria-expanded','false');const c=b.querySelector('.am-chev');if(c)c.textContent='▾'});
  let n=row.nextSibling;
  while(n&&!(n.nodeType===1&&n.classList&&n.classList.contains('admin-sec'))){const nx=n.nextSibling;if(n.nodeType===1&&(n.classList.contains('notif-card')||n.classList.contains('bio-card')))n.remove();n=nx}
 }
}
function animateAdminSection(det,open,done){
 const body=det.querySelector('.admin-sec-body');
 const reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!body||reduced||!body.animate){det.open=open;if(done)done();return}
 if(det.dataset.animating)return;
 det.dataset.animating='1';
 body.style.boxSizing='border-box';
 if(open){
  det.open=true;
  const h=body.offsetHeight;
  body.style.overflow='hidden';
  const a=body.animate([{height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px'},{height:h+'px',opacity:1}],{duration:300,easing:'cubic-bezier(.22,.61,.36,1)'});
  a.onfinish=a.oncancel=()=>{body.style.overflow='';body.style.boxSizing='';delete det.dataset.animating;if(done)done()};
 }else{
  const h=body.offsetHeight;
  body.style.overflow='hidden';
  const a=body.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px'}],{duration:260,easing:'cubic-bezier(.22,.61,.36,1)'});
  a.onfinish=a.oncancel=()=>{det.open=false;body.style.overflow='';body.style.boxSizing='';delete det.dataset.animating;if(done)done()};
 }
}
function adminSummaryClick(event,summary){
 event.preventDefault();
 const det=summary.parentElement;if(!det||det.dataset.animating)return;
 buzzTick();
 const key=det.dataset.key;
 const anchorTop=summary.getBoundingClientRect().top;
 const anchorUntil=Date.now()+340;
 const anchor=()=>{if(Date.now()>anchorUntil)return;const d=summary.getBoundingClientRect().top-anchorTop;if(Math.abs(d)>0.5)window.scrollBy(0,d);requestAnimationFrame(anchor)};
 requestAnimationFrame(anchor);
 if(det.open){adminSecOpen.delete(key);animateAdminSection(det,false);return}
 closeAdminBottom();
 document.querySelectorAll('#adminBox details.admin-sec[open]').forEach(d=>{
  if(d!==det){adminSecOpen.delete(d.dataset.key);animateAdminSection(d,false)}
 });
 adminSecOpen.clear();adminSecOpen.add(key);
 animateAdminSection(det,true);
}
function adminSectionToggled(key,open){
 if(open){adminSecOpen.clear();adminSecOpen.add(key)}
 else adminSecOpen.delete(key);
}
function organiseAdminPanel(){
 const box=byId('adminBox');if(!box)return;
 const bottom=box.querySelector('#adminBottomRow');
 const bottomNodes=[];
 if(bottom){let n=bottom;while(n){const nx=n.nextSibling;bottomNodes.push(n);n=nx}}
 const groups={};const order=[];
 const defs=[
  ['joinWindow','Join Window',/^Join Window$/],
  ['join','🙋 Pending join requests',/^Pending join requests/],
  ['profileReq','👤 Profile update requests',/^Profile update requests/],
  ['complaints','🛠️ Complaint & Demand',/^Complaint & Demand/],
  ['attendance','🗓️ Attendance Records',/^Attendance Records/],
  ['download','⬇️ Download Record',/^Download Record/],
  ['certificate','🏆 Monthly Certificate',/^Monthly Certificate/],
  ['feedback','⭐ Feedback',/^Feedback \(/],
  ['bugs','🐞 Bug Reports',/^Bug Reports \(/],
  ['members','👥 Members',/^(Members \(|Add member directly|Chat blocked members)/],
  ['notices','📢 Notices',/^(Post a notice|Manage notices)/],
  ['maintenance','🔧 Maintenance',/^Maintenance record/],
  ['equipment','🏋️ Equipment',/^Equipment list/],
  ['workout','💪 Workout plan',/^Workout plan/],
  ['gallery','📸 Gallery photos',/^Gallery photos/],
  ['whatsapp','💬 WhatsApp group',/^WhatsApp group link/],
  ['danger','⚠️ Danger zone',/^Danger zone/],
  ['security','🔑 Change Admin PIN',/^Change Admin PIN/],
  ['recent','🧾 Recent admin actions',/^Recent admin actions/],
 ];
 defs.forEach(d=>{groups[d[0]]={key:d[0],title:d[1],subs:[]};order.push(d[0])});
 const subPrio=t=>/^Members \(/.test(t)?0:/^Add member/.test(t)?1:/^Chat blocked/.test(t)?2:/^Post a notice/.test(t)?0:1;
 let cur=null;
 [...box.childNodes].forEach(node=>{
  if(bottomNodes.includes(node))return;
  if(node.nodeType===1&&node.tagName==='H3'){
   const t=node.textContent.trim();
   const def=defs.find(d=>d[2].test(t));
   cur={title:t,prio:subPrio(t),nodes:[node]};
   if(def)groups[def[0]].subs.push(cur);else{groups.recent.subs.push(cur)}
   return;
  }
  if(node.nodeType===1&&node.classList&&node.classList.contains('notif-card')&&/Recent admin actions/.test(node.textContent)){
   cur={title:'Recent admin actions',prio:0,nodes:[node],bare:true};
   groups.recent.subs.push(cur);return;
  }
  if(cur)cur.nodes.push(node);
  else if(node.nodeType===1||(node.textContent||'').trim()){
   cur={title:'',prio:0,nodes:[node],bare:true};groups.recent.subs.push(cur);
  }
 });
 box.innerHTML='';
 const renderGroup=(key)=>{
  const g=groups[key];if(!g.subs.length)return;
  g.subs.sort((a,b)=>a.prio-b.prio);
  const counts=g.subs.map(x=>{const m=x.title.match(/\((\d+)\)/);return m?Number(m[1]):0});
  const pending=['join','profileReq','complaints'].includes(key)?counts.reduce((a,b)=>a+b,0):0;
  const fbCount=key==='feedback'?((adminData&&adminData.feedbackUnread!=null)?adminData.feedbackUnread:((adminData&&adminData.feedbacks)||[]).filter(f=>!f.seen).length):key==='bugs'?((adminData&&adminData.bugUnread!=null)?adminData.bugUnread:((adminData&&adminData.bugReports)||[]).filter(r=>(r.status||'new')==='new').length):0;
  const insideNow=key==='attendance'?((adminData&&adminData.visits)||[]).filter(v=>!v.outAt).length:0;
  const joinOpenBadge=key==='joinWindow'?(((adminData&&adminData.settings)||S.settings||{}).joinOpen===true):null;
  const det=document.createElement('details');
  det.className='admin-sec'+(pending?' has-pending':'')+(key==='danger'?' danger-sec':'');
  det.dataset.key=key;
  det.open=adminSecOpen.has(key);
  det.setAttribute('ontoggle',"adminSectionToggled('"+key+"',this.open)");
  const sum=document.createElement('summary');
  sum.setAttribute('onclick','adminSummaryClick(event,this)');
  sum.innerHTML='<span class="as-title">'+esc(g.title)+'</span>'
   +(pending?'<span class="as-badge">'+pending+' pending</span>':fbCount?'<span class="as-badge fb-badge" style="background:#b8860b">'+fbCount+' new</span>':insideNow?'<span class="as-badge" style="background:#1a9e4b">'+insideNow+' inside now</span>':joinOpenBadge!==null?'<span class="as-badge" style="background:'+(joinOpenBadge?'#1a9e4b':'#8a8a8a')+'">'+(joinOpenBadge?'ON':'OFF')+'</span>':'')
   +'<span class="as-chev">▾</span>';
  det.appendChild(sum);
  const body=document.createElement('div');body.className='admin-sec-body';
  g.subs.forEach(sub=>{
   sub.nodes.forEach((node,i)=>{
    if(i===0&&node.tagName==='H3'&&g.subs.length===1)return; // summary is the heading
    body.appendChild(node);
   });
  });
  det.appendChild(body);box.appendChild(det);
 };
 order.filter(k=>k!=='danger').forEach(renderGroup);
 bottomNodes.forEach(n=>box.appendChild(n));
 renderGroup('danger'); // Danger Zone sabse aakhir mein (Dilip, 2026-12-30)
}


// Change Admin PIN: old PIN -> emailed code -> new PIN (Dilip, 2026-12-30)
async function sendTestEmail(){
 buzzTick();
 try{
  await api({action:'adminEmailTest',pin:pin(),adminToken,adminName});
  toastMsg('📧 Test email sent to heydiliphengre@gmail.com.');
 }catch(e){toastMsg(e.message,false)}
}
async function requestPinChangeCode(){
 buzzTick();
 const oldPin=(byId('pinOld')||{}).value||'';
 if(!oldPin)return toastMsg('Please enter the old Admin PIN first.',false);
 try{
  await api({action:'adminPinChangeRequest',pin:pin(),adminToken,adminName,oldPin});
  toastMsg('📧 Code sent to heydiliphengre@gmail.com. It is valid for 10 minutes.');
 }catch(e){toastMsg(e.message,false)}
}
async function confirmPinChange(){
 buzzTick();
 const code=((byId('pinCode')||{}).value||'').trim();
 const newPin=((byId('pinNew')||{}).value||'').trim();
 const confirmNewPin=((byId('pinNew2')||{}).value||'').trim();
 if(!/^\d{6}$/.test(code))return toastMsg('Please enter the 6-digit email code.',false);
 if(!/^\d{6}$/.test(newPin))return toastMsg('New Admin PIN must be exactly 6 digits.',false);
 if(newPin!==confirmNewPin)return toastMsg('New PIN and confirm PIN do not match.',false);
 if(!confirm('Change the Admin PIN now? The old PIN will stop working. Face ID will keep working.'))return;
 try{
  await api({action:'adminPinChangeConfirm',pin:pin(),adminToken,adminName,code,newPin,confirmNewPin});
  toastMsg('✅ Admin PIN changed. Please login again with the new PIN.');
  lockAdmin(false);
 }catch(e){toastMsg(e.message,false)}
}

// Forgot Admin PIN (Dilip, 2026-12-30): code sir ke mail par, phir naya PIN.
function toggleForgotPin(){
 buzzTick();
 const box=byId('forgotPinBox');if(!box)return;
 const open=box.style.display==='none';
 box.style.display=open?'':'none';
 if(open)box.scrollIntoView({behavior:'smooth',block:'center'});
}
async function requestForgotPinCode(){
 buzzTick();
 const btn=byId('forgotSendBtn');if(btn)btn.disabled=true;
 try{
  await api({action:'adminPinForgotRequest'});
  toastMsg('📧 Code sent to heydiliphengre@gmail.com. It is valid for 10 minutes.');
  const c=byId('forgotCode');if(c)c.focus();
 }catch(e){toastMsg(e.message,false)}
 if(btn)btn.disabled=false;
}
async function confirmForgotPin(){
 buzzTick();
 const code=((byId('forgotCode')||{}).value||'').trim();
 const newPin=((byId('forgotNewPin')||{}).value||'').trim();
 const confirmNewPin=((byId('forgotNewPin2')||{}).value||'').trim();
 if(!/^\d{6}$/.test(code))return toastMsg('Please enter the 6-digit email code.',false);
 if(!/^\d{6}$/.test(newPin))return toastMsg('New Admin PIN must be exactly 6 digits.',false);
 if(newPin!==confirmNewPin)return toastMsg('New PIN and confirm PIN do not match.',false);
 if(!confirm('Set this as the new Admin PIN? The old PIN will stop working. Face ID will keep working.'))return;
 try{
  await api({action:'adminPinForgotConfirm',code,newPin,confirmNewPin});
  toastMsg('✅ New Admin PIN set. Please login with the new PIN.');
  ['forgotCode','forgotNewPin','forgotNewPin2'].forEach(id=>{const el=byId(id);if(el)el.value=''});
  const box=byId('forgotPinBox');if(box)box.style.display='none';
  pinEntry='';renderPinDots();
 }catch(e){toastMsg(e.message,false)}
}

// Attendance Records in Admin Panel (Dilip, 2026-12-30): pehle panel
// mein attendance record dikhta hi nahi tha (sirf Records tab mein tha).
let adminAttDate='',adminAttSearch='';
const dayISTClient=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const timeIST=t=>t?new Date(t).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'}):'—';
function fillAdminAttendance(){
 const dl=byId('dlMonth');if(dl&&!dl.value)dl.value=dayISTClient(Date.now()).slice(0,7);
 const cm=byId('certMonth');if(cm&&!cm.value)cm.value=dayISTClient(Date.now()).slice(0,7);
 if(typeof renderCertTop==='function')renderCertTop();
 const box=byId('adminAttendanceBox');if(!box||!adminData)return;
 if(!adminAttDate)adminAttDate=dayISTClient(Date.now());
 const visits=adminData.visits||[];
 const members={};(adminData.members||[]).forEach(m=>members[m.id]=m);
 const visitDays={};
 visits.forEach(v=>{(visitDays[v.memberId]=visitDays[v.memberId]||new Set()).add(dayISTClient(v.inAt))});
 const inside=visits.filter(v=>!v.outAt);
 const dayVisits=visits.filter(v=>dayISTClient(v.inAt)===adminAttDate)
  .filter(v=>{const m=members[v.memberId]||{};return !adminAttSearch||(m.name||'').toLowerCase().includes(adminAttSearch.toLowerCase())})
  .sort((a,b)=>Date.parse(b.inAt)-Date.parse(a.inAt));
 const entries=visits.filter(v=>dayISTClient(v.inAt)===adminAttDate).length;
 const exits=visits.filter(v=>dayISTClient(v.inAt)===adminAttDate&&v.outAt).length;
 box.innerHTML=`
 <div class="row" style="gap:8px">
  <span class="tag green">Inside now: ${inside.length}</span>
  <span class="tag">Entries: ${entries}</span>
  <span class="tag">Exits: ${exits}</span>
 </div>
 ${inside.length?`<p class="muted" style="margin:10px 0 4px"><b>Inside the gym now:</b> ${inside.map(v=>esc((members[v.memberId]||{}).name||'Member')+' (in '+timeIST(v.inAt)+')').join(', ')}</p>`:'<p class="muted" style="margin:10px 0 4px">Nobody is inside the gym right now.</p>'}
 <label>Date</label><input type="date" id="adminAttDate" value="${adminAttDate}" onchange="adminAttDate=this.value;fillAdminAttendance()">
 <label>Search member name</label><input id="adminAttSearch" placeholder="Type a name…" value="${esc(adminAttSearch)}" oninput="adminAttSearch=this.value;fillAdminAttendance();const el=document.getElementById('adminAttSearch');el.focus();el.setSelectionRange(el.value.length,el.value.length)">
 ${dayVisits.length?dayVisits.map(v=>{const m=members[v.memberId]||{};return `<div class="card"><b>${esc(m.name||'Member')}</b>
  <span class="tag ${v.outAt?'':'green'}">${v.outAt?'Out':'IN'}</span><br>
  ${batchTag(m.batch)}<span class="tag">${esc(m.shift||'')}</span>${m.phone?`<span class="tag">📞 ${esc(m.phone)}</span>`:''}<br>
  <span class="muted">In: ${timeIST(v.inAt)} • Out: ${v.outAt?timeIST(v.outAt)+(v.autoOut?' (auto)':''):'still inside'} • Total visit days: ${(visitDays[v.memberId]||new Set()).size}</span></div>`}).join('')
 :'<p class="muted">No attendance records for this date.</p>'}`;
}

// Notice PDF admin helpers
async function readNoticePdf(file){
 if(!file)return null;
 if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name))throw new Error('Only PDF files are allowed for the notice PDF.');
 if(file.size>4*1024*1024)throw new Error('PDF is too large. Please choose a PDF smaller than 4 MB.');
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('This PDF could not be read.'));r.readAsDataURL(file)});
 return {name:file.name,size:file.size,data};
}
async function noticePdfChosen(input){
 const file=input.files&&input.files[0];if(!file)return;
 try{pendingNoticePdf=await readNoticePdf(file);
  byId('nPdfPreview').innerHTML=`<div class="pdf-card"><span class="pdf-ic">📄</span><span class="pdf-meta"><b>${esc(pendingNoticePdf.name)}</b><small>PDF • ${pdfSizeText(pendingNoticePdf.size)} • Ready to post</small></span></div>
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearNoticePdf()">Remove PDF</button></div>`;
 }catch(e){pendingNoticePdf=null;input.value='';byId('nPdfPreview').innerHTML='';toastMsg(e.message,false)}
}
function clearNoticePdf(){pendingNoticePdf=null;const i=byId('nPdf');if(i)i.value='';const p=byId('nPdfPreview');if(p)p.innerHTML=''}
async function changeNoticePdf(id,input){
 const file=input.files&&input.files[0];if(!file)return;
 const n=S.notices.find(x=>x.id===id);if(!n)return;
 try{toastMsg('Uploading PDF…');const pdf=await readNoticePdf(file);
  await adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,pdf:{name:pdf.name,data:pdf.data}},'✅ Notice PDF updated.');
 }catch(e){toastMsg(e.message,false)}
 input.value='';
}
function removeNoticePdf(id){const n=S.notices.find(x=>x.id===id);if(!n)return;
 if(confirm('Remove the PDF from this notice?'))adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,pdf:null},'Notice PDF removed.')}

// Update profile form opens on click (Dilip, 2026-12-30)
let profileFormOpen=false;
function toggleProfileForm(){buzzTick();profileFormOpen=!profileFormOpen;renderProfile();
 if(profileFormOpen){const el=document.getElementById('profileFormCard');if(el)el.scrollIntoView({behavior:'smooth',block:'start'})}}

// Notice admin helpers (split for deploy size)
async function noticeImageChosen(input){
 const file=input.files&&input.files[0];
 if(!file)return;
 byId('nImagePreview').innerHTML='<p class="muted">Compressing image…</p>';
 try{
  pendingNoticeImage=await fileToNoticeImage(file);
  byId('nImagePreview').innerHTML=`<img src="${safeImgAttr(pendingNoticeImage)}" alt="Selected notice image preview">
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearNoticeImage()">Remove image</button></div>
  <p class="muted">Image ready. It will be posted with this notice.</p>`;
 }catch(e){pendingNoticeImage='';input.value='';byId('nImagePreview').innerHTML='';toastMsg(e.message,false)}
}
function clearNoticeImage(){pendingNoticeImage='';const input=byId('nImage');if(input)input.value='';const p=byId('nImagePreview');if(p)p.innerHTML=''}
let postingNotice=false;
async function addNotice(){
 if(postingNotice)return;
 const title=byId('nTitle').value.trim(),message=byId('nMsg').value.trim();
 if(!title||!message){toastMsg('Title and message are required.',false);return}
 postingNotice=true;toastMsg('Posting notice… please wait.');
 try{
  const clientId=globalThis.clientId('n-');
  const ok=await adminAct({action:'noticeAdd',clientId,title,message,by:byId('nBy').value,pinned:!!(byId('nPinned')&&byId('nPinned').checked),image:pendingNoticeImage,...(pendingNoticePdf?{pdf:{name:pendingNoticePdf.name,data:pendingNoticePdf.data}}:{})},'✅ Notice posted.');if(ok){pendingNoticePdf=null;pendingNoticeImage=''}
 }finally{postingNotice=false}
}
async function changeNoticeImage(id,input){
 const file=input.files&&input.files[0];if(!file)return;
 const n=S.notices.find(x=>x.id===id);if(!n)return;
 try{toastMsg('Compressing and uploading image…');const image=await fileToNoticeImage(file);
  await adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,image},'✅ Notice image updated.');
 }catch(e){toastMsg(e.message,false)}
 input.value='';
}
function removeNoticeImage(id){const n=S.notices.find(x=>x.id===id);if(!n)return;
 if(confirm('Remove the image from this notice?'))adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,image:''},'Notice image removed.')}
const pinNotice=(id,pinned)=>adminAct({action:'noticePin',id,pinned},pinned?'📌 Notice pinned on top.':'Notice unpinned.');
const delNotice=id=>{if(confirm('Delete this notice?'))adminAct({action:'noticeDelete',id},'Notice deleted.')};
function editNotice(id){const n=S.notices.find(x=>x.id===id);if(!n)return toastMsg('Notice not found.',false);const title=prompt('Notice title',n.title);if(title===null)return;if(!title.trim())return toastMsg('Notice title cannot be empty.',false);const message=prompt('Notice message',n.message);if(message===null)return;if(!message.trim())return toastMsg('Notice message cannot be empty.',false);adminAct({action:'noticeEdit',id,title:title.trim(),message:message.trim(),by:n.by},'✅ Notice updated.')}

// Profile pic: 1:1 crop (drag + pinch/slider zoom, round preview),
// saved 512x512 (Dilip, 2026-12-30)
const picUrlCache={},picLoading={};
async function loadProfilePics(){
 const imgs=[...document.querySelectorAll('img[data-pic-id]')];
 await Promise.all(imgs.map(async img=>{
  const id=img.dataset.picId,v=img.dataset.picV||'';
  const key=id+'|'+v;
  if(picUrlCache[key]){if(img.src!==picUrlCache[key])setSafeImgSrc(img,picUrlCache[key]);return}
  if(picLoading[key])return;
  picLoading[key]=1;
  try{
   // Version URL mein hai + no-store: nayi photo par purani cached
   // photo kabhi nahi dikhegi.
   const r=await fetchWithTimeout('/api/state?pic='+encodeURIComponent(id)+'&v='+encodeURIComponent(v),
    {cache:'force-cache',headers:{...csrfHeaders(),...(authToken?{Authorization:'Bearer '+authToken}:{})}},20000);
   if(!r.ok)return;
   const url=URL.createObjectURL(await r.blob());
   picUrlCache[key]=url;
   document.querySelectorAll('img[data-pic-id="'+CSS.escape(id)+'"]').forEach(el=>{
    if((el.dataset.picV||'')===v)setSafeImgSrc(el,url)});
  }catch(e){}finally{delete picLoading[key]}
 }));
}
let cropState=null;
function profilePicChosen(input){
 const file=input.files&&input.files[0];input.value='';if(!file)return;
 if(!file.type.startsWith('image/'))return toastMsg('Please choose an image file.',false);
 const url=URL.createObjectURL(file);
 const img=new Image();
 img.onload=()=>{openCrop(img,url)};
 img.onerror=()=>{URL.revokeObjectURL(url);toastMsg('This image could not be read.',false)};
 if(!setSafeImgSrc(img,url)){URL.revokeObjectURL(url);return toastMsg('This image could not be read.',false)}
}
function openCrop(img,url){
 let ov=byId('cropOverlay');
 if(!ov){ov=document.createElement('div');ov.id='cropOverlay';ov.className='crop-overlay';document.body.appendChild(ov)}
 ov.innerHTML=`<div class="crop-sheet">
  <h3 style="margin:0 0 4px">Crop profile photo</h3>
  <p class="muted" style="margin:0 0 12px">Drag the photo to move it. Pinch or use the slider to zoom. The round shape is how it will look.</p>
  <div class="crop-stage" id="cropStage"><canvas id="cropCanvas" width="512" height="512"></canvas><div class="crop-ring"></div></div>
  <label>Zoom</label><input type="range" id="cropZoom" min="100" max="300" value="100">
  <div class="row" style="margin-top:14px">
   <button class="btn grey" onclick="closeCrop()">Cancel</button>
   <button class="btn green" onclick="saveCrop()">Save photo</button>
  </div></div>`;
 ov.classList.add('open');
 const base=Math.max(512/img.naturalWidth,512/img.naturalHeight);
 cropState={img,url,base,zoom:1,x:0,y:0,pointers:new Map(),pinchDist:0};
 drawCrop();
 const stage=byId('cropStage');
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);cropState.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(cropState.pointers.size===2){const p=[...cropState.pointers.values()];cropState.pinchDist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)}};
 stage.onpointermove=e=>{
  if(!cropState.pointers.has(e.pointerId))return;
  const prev=cropState.pointers.get(e.pointerId);
  cropState.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const rect=stage.getBoundingClientRect(),scale=512/rect.width;
  if(cropState.pointers.size===1){
   cropState.x+=(e.clientX-prev.x)*scale;cropState.y+=(e.clientY-prev.y)*scale;clampCrop();drawCrop();
  }else if(cropState.pointers.size===2){
   const p=[...cropState.pointers.values()];
   const d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);
   if(cropState.pinchDist>0){
    cropState.zoom=Math.min(3,Math.max(1,cropState.zoom*d/cropState.pinchDist));
    byId('cropZoom').value=Math.round(cropState.zoom*100);clampCrop();drawCrop();
   }
   cropState.pinchDist=d;
  }
 };
 const end=e=>{cropState.pointers.delete(e.pointerId)};
 stage.onpointerup=end;stage.onpointercancel=end;
 byId('cropZoom').oninput=e=>{cropState.zoom=Number(e.target.value)/100;clampCrop();drawCrop()};
}
function clampCrop(){
 const c=cropState,w=c.img.naturalWidth*c.base*c.zoom,h=c.img.naturalHeight*c.base*c.zoom;
 c.x=Math.min(0,Math.max(512-w,c.x));c.y=Math.min(0,Math.max(512-h,c.y));
}
function drawCrop(){
 const c=cropState,ctx=byId('cropCanvas').getContext('2d');
 const w=c.img.naturalWidth*c.base*c.zoom,h=c.img.naturalHeight*c.base*c.zoom;
 if(c.x===0&&c.y===0){c.x=(512-w)/2;c.y=(512-h)/2}
 clampCrop();
 ctx.fillStyle='#111';ctx.fillRect(0,0,512,512);
 ctx.drawImage(c.img,c.x,c.y,w,h);
}
function closeCrop(){
 const ov=byId('cropOverlay');if(ov)ov.classList.remove('open');
 if(cropState&&cropState.url)URL.revokeObjectURL(cropState.url);
 cropState=null;
}
async function saveCrop(){
 if(!cropState)return;
 const image=byId('cropCanvas').toDataURL('image/jpeg',0.85);
 closeCrop();toastMsg('Saving profile photo…');
 try{
  const d=await api({action:'profilePicSet',image});
  if(d.state)S=d.state;
  Object.keys(picUrlCache).forEach(k=>delete picUrlCache[k]);
  // Crop ki hui photo hi turant dikha do (server se load ka intezaar
  // nahi) — save hote hi profile/members/chat mein nayi photo live.
  if(S.me)picUrlCache[S.me.id+'|'+(S.me.picUpdatedAt||'')]=image;
  render();renderProfile();loadProfilePics();
  toastMsg('✅ Photo updated');
 }catch(e){toastMsg(e.message,false)}
}
async function removeProfilePic(){
 if(!confirm('Remove your profile photo?'))return;
 try{
  const d=await api({action:'profilePicRemove'});
  if(d.state)S=d.state;
  Object.keys(picUrlCache).forEach(k=>delete picUrlCache[k]);
  render();renderProfile();toastMsg('Profile photo removed.');
 }catch(e){toastMsg(e.message,false)}
}

// ---------- Download Record + Complaint/Demand application PDF ----------
// (Dilip, 2026-12-30) PDF browser mein hi banta hai — koi bahar ki
// library nahi, isliye offline/installed app mein bhi chalega. Data
// sirf Admin Panel ke adminData se aata hai (mobile sirf admin ko).
const pdfClean=t=>String(t??'').replace(/[—–]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
 .replace(/₹/g,'Rs.').replace(/[^\x20-\x7E]/g,'').replace(/\s+/g,' ').trim();
const pdfEsc=t=>pdfClean(t).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
function pdfWrap(text,maxChars){
 const words=pdfClean(text).split(' ').filter(Boolean),lines=[];let cur='';
 for(const w of words){
  if(cur&&((cur+' '+w).length>maxChars)){lines.push(cur);cur=w}
  else cur=cur?cur+' '+w:w;
  while(cur.length>maxChars){lines.push(cur.slice(0,maxChars));cur=cur.slice(maxChars)}
 }
 if(cur)lines.push(cur);
 return lines.length?lines:[''];
}
// pages: [{ops:[...], images:[{name,bytes,w,h}], image:{bytes,w,h}|null}]
function buildPdfBlob(pages){
 const enc=new TextEncoder(),chunks=[];let len=0;const offsets=[];
 const push=data=>{const b=typeof data==='string'?enc.encode(data):data;chunks.push(b);len+=b.length};
 push('%PDF-1.4\n');
 const obj=(n,body)=>{offsets[n]=len;push(n+' 0 obj\n');push(body);push('\nendobj\n')};
 // 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold; then per page:
 // page obj, content obj, one obj per image (letterhead logos + photo).
 let nextId=5;
 const laid=pages.map(pg=>{
  const images=(pg.images||(pg.image?[{name:'Im1',...pg.image}]:[])).filter(Boolean);
  const pid=nextId++,cid=nextId++;
  const imgs=images.map(im=>({im,iid:nextId++}));
  return {pg,pid,cid,imgs};
 });
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids ['+laid.map(p=>p.pid+' 0 R').join(' ')+'] /Count '+pages.length+' >>');
 obj(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 obj(4,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 laid.forEach(({pg,pid,cid,imgs})=>{
  const res='/Font << /F1 3 0 R /F2 4 0 R >>'+(imgs.length?
   ' /XObject << '+imgs.map(({im,iid})=>'/'+im.name+' '+iid+' 0 R').join(' ')+' >>':'');
  obj(pid,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+(pg.w||595)+' '+(pg.h||842)+'] /Resources << '+res+' >> /Contents '+cid+' 0 R >>');
  const stream=pg.ops.join('\n');
  offsets[cid]=len;push(cid+' 0 obj\n<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'\nendstream\nendobj\n');
  imgs.forEach(({im,iid})=>{
   offsets[iid]=len;
   push(iid+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+im.w+' /Height '+im.h+
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.bytes.length+' >>\nstream\n');
   push(im.bytes);push('\nendstream\nendobj\n');
  });
 });
 const total=nextId,xrefAt=len;
 let xref='xref\n0 '+total+'\n0000000000 65535 f \n';
 for(let n=1;n<total;n++)xref+=String(offsets[n]||0).padStart(10,'0')+' 00000 n \n';
 push(xref+'trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+xrefAt+'\n%%EOF');
 return new Blob(chunks,{type:'application/pdf'});
}
const pdfText=(t,x,y,size,bold)=>'BT /'+(bold?'F2':'F1')+' '+size+' Tf 0 0 0 rg '+x+' '+y+' Td ('+pdfEsc(t)+') Tj ET';
const pdfCenter=(t,y,size,bold)=>pdfText(t,Math.max(40,297-pdfClean(t).length*size*0.28),y,size,bold);
const pdfLine=(x1,y1,x2,y2)=>'0.6 w 0.45 0.05 0.1 RG '+x1+' '+y1+' m '+x2+' '+y2+' l S';
const pdfTextC=(t,x,y,size,bold,rgb)=>'BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb+' rg '+x+' '+y+' Td ('+pdfEsc(t)+') Tj ET';
const pdfCenterC=(t,y,size,bold,rgb)=>pdfTextC(t,Math.max(40,297-pdfClean(t).length*size*0.28),y,size,bold,rgb);
const pdfRight=(t,y,size,bold)=>pdfText(t,Math.max(40,547-pdfClean(t).length*size*0.56),y,size,bold);
const pdfRule=(y,w,rgb)=>w+' w '+rgb+' RG 48 '+y+' m 547 '+y+' l S';
function downloadBlob(blob,name){
 // Android app: hand the file straight to the native bridge, which
 // saves it into the phone Downloads folder (MediaStore). WebView
 // blob-anchor downloads silently fail on Android.
 if(window.GymCellNative&&GymCellNative.saveBase64){
  const fr=new FileReader();
  fr.onload=()=>{try{GymCellNative.saveBase64(name,String(fr.result).split(',')[1]||'',blob.type||'application/octet-stream')}catch(e){toastMsg('Download failed. Please try again.')}};
  fr.onerror=()=>toastMsg('Download failed. Please try again.');
  fr.readAsDataURL(blob);
  return;
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
const monthLabel=ym=>{const[y,m]=ym.split('-').map(Number);
 return new Date(Date.UTC(y,m-1,1)).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})};
function monthlyData(monthId){
 const el=byId(monthId||'dlMonth');
 const ym=(el&&el.value)||dayISTClient(Date.now()).slice(0,7);
 const members={};(adminData.members||[]).forEach(m=>members[m.id]=m);
 const visits=(adminData.visits||[]).filter(v=>dayISTClient(v.inAt).startsWith(ym))
  .sort((a,b)=>Date.parse(a.inAt)-Date.parse(b.inAt));
 const per={};
 visits.forEach(v=>{
  const p=per[v.memberId]=per[v.memberId]||{m:members[v.memberId]||{name:'Member'},days:new Set(),entries:0,exits:0};
  p.days.add(dayISTClient(v.inAt));p.entries++;if(v.outAt)p.exits++;
 });
 const summary=Object.values(per).sort((a,b)=>b.days.size-a.days.size||b.entries-a.entries||String(a.m.name).localeCompare(String(b.m.name)));
 return {ym,members,visits,summary};
}
function downloadMonthlyExcel(){
 if(!adminData)return toastMsg('Admin Panel data is not loaded yet.',false);
 const {ym,members,visits,summary}=monthlyData();
 const q=v=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;
  return '"'+t.replace(/"/g,'""')+'"'};
 const rows=[['GYM CELL - Government Medical College, Barmer'],
  ['Monthly Attendance Record - '+monthLabel(ym)],[],
  ['Summary'],['Name','Batch','Shift','Mobile','Visit days','Entries','Exits']];
 summary.forEach(p=>rows.push([p.m.name,p.m.batch||'No batch',p.m.shift||'',p.m.phone||'',p.days.size,p.entries,p.exits]));
 rows.push([],['Daily entries'],['Date','Name','Batch','Shift','Mobile','In time','Out time']);
 visits.forEach(v=>{const m=members[v.memberId]||{};
  rows.push([dayISTClient(v.inAt),m.name||'Member',m.batch||'No batch',m.shift||'',m.phone||'',
   timeIST(v.inAt),v.outAt?timeIST(v.outAt)+(v.autoOut?' (auto)':''):'Still inside'])});
 const csv='\uFEFF'+rows.map(r=>r.map(q).join(',')).join('\r\n');
 downloadBlob(new Blob([csv],{type:'text/csv;charset=utf-8'}),'gym-cell-attendance-'+ym+'.csv');
 toastMsg('✅ Monthly attendance Excel (CSV) downloading — '+monthLabel(ym)+'.');
}
function downloadMonthlyPdf(){
 if(!adminData)return toastMsg('Admin Panel data is not loaded yet.',false);
 const {ym,members,visits,summary}=monthlyData();
 const pages=[];let ops=[],y=0;
 const header=()=>{
  ops.push(pdfCenter('GYM CELL - Government Medical College, Barmer',800,15,true));
  ops.push(pdfCenter('Monthly Attendance Record - '+monthLabel(ym),780,12,true));
  ops.push(pdfLine(40,768,555,768));y=748;
 };
 const newPage=()=>{pages.push({ops});ops=[];header()};
 header();
 ops.push(pdfText('Summary: '+summary.length+' members, '+visits.length+' entries',40,y,11,true));y-=20;
 const cols=[40,215,270,330,425,475,520];
 const head=['Name','Batch','Shift','Mobile','Days','Entries','Exits'];
 head.forEach((h,i)=>ops.push(pdfText(h,cols[i],y,10,true)));y-=6;
 ops.push(pdfLine(40,y,555,y));y-=16;
 if(!summary.length){ops.push(pdfText('No attendance in this month.',40,y,11));y-=18}
 summary.forEach(p=>{
  if(y<60)newPage();
  const vals=[String(p.m.name||'').slice(0,30),p.m.batch||'No batch',p.m.shift||'-',p.m.phone||'-',
   String(p.days.size),String(p.entries),String(p.exits)];
  vals.forEach((v,i)=>ops.push(pdfText(v,cols[i],y,10)));y-=16;
 });
 y-=14;if(y<90)newPage();
 ops.push(pdfText('Daily entries',40,y,12,true));y-=20;
 const dcols=[40,110,285,340,400,480];
 const dhead=['Date','Name','Batch','Shift','In','Out'];
 dhead.forEach((h,i)=>ops.push(pdfText(h,dcols[i],y,10,true)));y-=6;
 ops.push(pdfLine(40,y,555,y));y-=16;
 if(!visits.length){ops.push(pdfText('No entries in this month.',40,y,11));y-=18}
 visits.forEach(v=>{
  if(y<60)newPage();
  const m=members[v.memberId]||{};
  const vals=[dayISTClient(v.inAt),String(m.name||'Member').slice(0,30),m.batch||'No batch',
   m.shift||'-',timeIST(v.inAt),v.outAt?timeIST(v.outAt)+(v.autoOut?' (auto)':''):'Still inside'];
  vals.forEach((val,i)=>ops.push(pdfText(val,dcols[i],y,10)));y-=16;
 });
 ops.push(pdfText('Generated from GYM CELL Admin Panel - '+new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}),40,36,9));
 pages.push({ops});
 downloadBlob(buildPdfBlob(pages),'gym-cell-attendance-'+ym+'.pdf');
 toastMsg('✅ Monthly attendance PDF downloading — '+monthLabel(ym)+'.');
}
async function jpegForPdf(dataUrl){
 try{
  const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;if(!setSafeImgSrc(i,dataUrl))rej(new Error('bad image'))});
  const scale=Math.min(1,900/img.naturalWidth);
  const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  cv.getContext('2d').drawImage(img,0,0,w,h);
  const b64=cv.toDataURL('image/jpeg',0.82).split(',')[1];
  const bin=atob(b64),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return {bytes,w,h};
 }catch(e){return null}
}
// Official letterhead logos for the application PDF (Dilip, 2026-12-30:
// "Application me gym logo or uper letter official lagna chahiye").
// GYM CELL logo left, college logo right, fetched once from the site.
function jpegDims(b){
 let i=2;
 while(i<b.length-9){
  if(b[i]!==0xFF){i++;continue}
  const m=b[i+1];
  if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC)
   return {h:(b[i+5]<<8)|b[i+6],w:(b[i+7]<<8)|b[i+8]};
  i+=2+((b[i+2]<<8)|b[i+3]);
 }
 return null;
}
async function jpegFileForPdf(url){
 try{
  const r=await fetchWithTimeout(url,{},20000);
  if(!r.ok)return null;
  const bytes=new Uint8Array(await r.arrayBuffer());
  const d=jpegDims(bytes);
  return d?{bytes,w:d.w,h:d.h}:null;
 }catch(e){return null}
}
let letterheadCache=null;
function letterheadLogos(){
 if(!letterheadCache)
  letterheadCache=Promise.all([jpegFileForPdf('/logo.jpg'),jpegFileForPdf('/college-logo.jpg')]);
 return letterheadCache;
}
async function downloadApplicationPdf(id){
 const c=(adminData&&adminData.complaints||[]).find(x=>x.id===id);
 if(!c)return toastMsg('Complaint / demand not found.',false);
 const typeLabel=c.type==='demand'?'Demand':'Complaint';
 const dateStr=new Date(c.createdAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'long',year:'numeric'});
 const [gymLogo,collegeLogo]=await letterheadLogos();
 const pages=[];let ops=[],y=0,images=[];
 const MAROON='0.48 0.06 0.12',GOLD='0.72 0.53 0.12',GREY='0.38 0.38 0.38';
 const header=()=>{
  images=[];
  if(gymLogo){ops.push('q 66 0 0 66 48 742 cm /Im1 Do Q');images.push({name:'Im1',...gymLogo})}
  if(collegeLogo){ops.push('q 66 0 0 66 481 742 cm /Im2 Do Q');images.push({name:'Im2',...collegeLogo})}
  ops.push(pdfCenterC('GYM CELL',788,27,true,MAROON));
  ops.push(pdfCenterC('Government Medical College, Barmer',766,13.5,true,'0 0 0'));
  ops.push(pdfCenterC('TRAIN STRONG - STAY CONSISTENT',750,9,true,GOLD));
  ops.push(pdfRule(736,2.4,MAROON));
  ops.push(pdfRule(731,0.9,GOLD));
  // footer
  ops.push(pdfRule(56,0.9,GOLD));
  ops.push(pdfCenterC('GYM CELL - Government Medical College, Barmer',42,8.5,false,GREY));
  y=704;
 };
 const newPage=()=>{pages.push({ops,images});ops=[];header()};
 header();
 ops.push(pdfRight('Date: '+dateStr,y,11.5));y-=30;
 ['To,','The Principal and Controller,','Government Medical College, Barmer'].forEach(l=>{
  ops.push(pdfText(l,48,y,12));y-=18});
 y-=12;
 pdfWrap('Subject: Gym '+typeLabel+' - '+c.machine,76).forEach(l=>{
  ops.push(pdfText(l,48,y,12,true));y-=18});
 y-=12;ops.push(pdfText('Respected Sir,',48,y,12));y-=26;
 const intro=c.type==='demand'
  ?'I respectfully submit the following demand for the college gym:'
  :'I respectfully submit the following complaint regarding the college gym:';
 pdfWrap(intro,86).forEach(l=>{ops.push(pdfText(l,48,y,12));y-=18});
 y-=6;
 pdfWrap(c.detail,86).forEach(l=>{
  if(y<260)newPage();
  ops.push(pdfText(l,48,y,12));y-=18});
 let complaintImage=c.image||'';
 if(!complaintImage&&c.hasImage){
  try{const d=await api({action:'complaintImage',id:c.id,pin:pin(),adminToken});complaintImage=d.image||''}catch(e){}
 }
 if(complaintImage){
  const jpg=await jpegForPdf(complaintImage);
  if(jpg){
   const dw=Math.min(300,jpg.w),dh=dw*jpg.h/jpg.w;
   if(y-dh<240)newPage();
   y-=8;
   ops.push('q '+dw+' 0 0 '+dh+' 48 '+(y-dh)+' cm /Im3 Do Q');
   images.push({name:'Im3',bytes:jpg.bytes,w:jpg.w,h:jpg.h});
   y-=dh+12;
   ops.push(pdfText('Photo attached with the '+typeLabel.toLowerCase()+'.',48,y,10));y-=22;
  }
 }
 if(y<220)newPage();
 y-=10;ops.push(pdfText('Thanking you.',48,y,12));y-=32;
 ops.push(pdfText('Yours faithfully,',48,y,12));y-=54;
 ops.push(pdfLine(48,y+14,228,y+14));
 ops.push(pdfText('(Signature)',48,y,10));y-=26;
 ops.push(pdfText(pdfClean(c.name),48,y,12,true));y-=18;
 if(c.designation){ops.push(pdfText(c.designation,48,y,11));y-=17}
 ops.push(pdfText('Batch: '+(c.batch||'No batch')+(c.shift?'   Shift: '+c.shift+' shift':''),48,y,11));y-=17;
 if(c.phone){ops.push(pdfText('Mobile: '+c.phone,48,y,11));y-=17}
 pages.push({ops,images});
 const safe=pdfClean(c.name).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')||'member';
 downloadBlob(buildPdfBlob(pages),'gym-cell-'+typeLabel.toLowerCase()+'-application-'+safe+'.pdf');
 toastMsg('✅ '+typeLabel+' application PDF downloading.');
}


// ---------- Monthly Certificate (Dilip, 2026-12-30) ----------
// Mahine ke sabse regular member (sabse zyada visit days) ka premium
// A4 landscape PDF certificate; top 3 mein se kisi ka bhi download ho.
function monthStreak(daysSet){
 // Longest run of consecutive visit days inside that month (review fix:
 // certificate must not show today's streak for an old month).
 const days=[...daysSet].sort();let best=0,run=0,prev='';
 for(const d of days){const y=new Date(d+'T00:00:00Z');y.setUTCDate(y.getUTCDate()-1);
  run=(prev&&y.toISOString().slice(0,10)===prev)?run+1:1;best=Math.max(best,run);prev=d}
 return best;
}
const rankOrdinal=r=>({1:'1st',2:'2nd',3:'3rd'}[r]||(r+'th'));
function competitionBreakdownClient(days,longestStreak){
 const streakBonus=(longestStreak>=7?20:0)+(longestStreak>=15?40:0)+(longestStreak>=30?80:0);
 const consistencyBonus=(days>=20?30:0)+(days>=25?50:0);
 const attendancePoints=days*10;
 return {days,longestStreak,attendancePoints,streakBonus,consistencyBonus,
  points:attendancePoints+streakBonus+consistencyBonus};
}
function certTopMembers(){
 const {ym,summary}=monthlyData('certMonth');
 const ranked=summary.map(p=>{
  const streak=monthStreak(p.days);
  const breakdown=competitionBreakdownClient(p.days.size,streak);
  return {...p,streak,breakdown,points:breakdown.points};
 }).sort((a,b)=>b.points-a.points||b.days.size-a.days.size||b.streak-a.streak||
  String(a.m.name||'').localeCompare(String(b.m.name||'')));
 let previous=null;
 ranked.forEach((p,index)=>{
  const tied=previous&&p.points===previous.points&&p.days.size===previous.days.size&&p.streak===previous.streak;
  p.rank=tied?previous.rank:index+1;
  p.certificateType=p.rank<=3?'place':p.rank<=10?'appreciation':'none';
  p.eligible=p.rank<=10;
  previous=p;
 });
 return {ym,top:ranked.filter(p=>p.eligible),ranked};
}
function renderCertTop(){
 const box=byId('certTopList');if(!box||!adminData)return;
 const {ym,top}=certTopMembers();
 if(!top.length){box.innerHTML='<p class="muted">No attendance in '+esc(monthLabel(ym))+' yet — the top members will appear here.</p>';return}
 const medals={1:'🥇',2:'🥈',3:'🥉'};
 box.innerHTML=top.map((p,i)=>{
  const st=p.streak,b=p.breakdown;
  const title=p.certificateType==='place'
   ?`${medals[p.rank]||''} ${rankOrdinal(p.rank)} — ${esc(p.m.name||'Member')}`
   :`Regular Member Appreciation — ${esc(p.m.name||'Member')}`;
  const label=p.certificateType==='place'
   ?`${rankOrdinal(p.rank)} Place — Most Regular Member of ${esc(monthLabel(ym))}.`
   :`Regular Member Appreciation Certificate — ${esc(monthLabel(ym))} (Rank ${p.rank}).`;
  return `<div class="card"><b>${title}</b>
  <span class="tag">${p.points} points</span><span class="tag">${p.days.size} visit ${p.days.size===1?'day':'days'}</span><span class="tag">${p.entries} ${p.entries===1?'entry':'entries'}</span>${st?`<span class="tag streak">${st} 🔥</span>`:''}${badgeFor(st)?`<span class="tag badge">${badgeFor(st)}</span>`:''}<br>
  ${batchTag(p.m.batch)}<span class="tag">${esc(p.m.shift||'')} shift</span>
  <span class="muted">${label} Achieved: attended on ${p.days.size} ${p.days.size===1?'day':'days'}, ${p.entries} ${p.entries===1?'entry':'entries'}, longest streak ${st} ${st===1?'day':'days'}, ${p.points} Championship Points (Attendance ${b.attendancePoints} + Streak bonus ${b.streakBonus} + Consistency bonus ${b.consistencyBonus}).</span>
  <div style="margin-top:8px"><button class="btn small green" onclick="downloadCertificate(${i})">⬇ Download Certificate (PDF)</button></div></div>`;
 }).join('');
}
async function makeCertificateBlob(cert){
 // cert: {name,batch,shift,designation,ym,days,entries,streak,rank}
 const [gymLogo,collegeLogo]=await letterheadLogos();
 const W=842,H=595,CX=W/2;
 const MAROON='0.48 0.06 0.12',GOLD='0.72 0.53 0.12',DARK='0.16 0.13 0.13',GREY='0.38 0.38 0.38';
 const ops=[],images=[];
 const center=(t,y,size,bold,rgb)=>pdfTextC(t,Math.max(30,CX-pdfClean(t).length*size*0.28),y,size,bold,rgb||DARK);
 // cream background + gold double frame + maroon inner line
 ops.push('0.99 0.97 0.92 rg 0 0 '+W+' '+H+' re f');
 ops.push('3.2 w '+GOLD+' RG 26 26 '+(W-52)+' '+(H-52)+' re S');
 ops.push('1.1 w '+MAROON+' RG 40 40 '+(W-80)+' '+(H-80)+' re S');
 ops.push('0.6 w '+GOLD+' RG 47 47 '+(W-94)+' '+(H-94)+' re S');
 // corner diamonds
 [[40,H-40],[W-40,H-40],[40,40],[W-40,40]].forEach(([x,y])=>{
  ops.push(GOLD+' rg '+(x)+' '+(y+9)+' m '+(x+9)+' '+y+' l '+x+' '+(y-9)+' l '+(x-9)+' '+y+' l f');
 });
 if(gymLogo){ops.push('q 84 0 0 84 66 '+(H-150)+' cm /Im1 Do Q');images.push({name:'Im1',...gymLogo})}
 if(collegeLogo){ops.push('q 84 0 0 84 '+(W-150)+' '+(H-150)+' cm /Im2 Do Q');images.push({name:'Im2',...collegeLogo})}
 ops.push(center('GYM CELL',H-82,34,true,MAROON));
 ops.push(center('Government Medical College, Barmer',H-106,15,true,DARK));
 ops.push(center('TRAIN STRONG - STAY CONSISTENT',H-126,10,true,GOLD));
 ops.push('1.6 w '+GOLD+' RG '+(CX-190)+' '+(H-142)+' m '+(CX+190)+' '+(H-142)+' l S');
 ops.push(center(cert.certificateType==='appreciation'||cert.rank>3?'Certificate of Appreciation':'Certificate of Achievement',H-182,30,true,MAROON));
 ops.push(center('This certificate is proudly presented to',H-212,13,false,GREY));
 const name=pdfClean(cert.name||'Member');
 const nameSize=name.length>26?26:name.length>18?32:38;
 ops.push(center(name,H-258,nameSize,true,DARK));
 ops.push('1 w '+GOLD+' RG '+(CX-230)+' '+(H-272)+' m '+(CX+230)+' '+(H-272)+' l S');
 const batchLine=(cert.designation?pdfClean(cert.designation)+'  •  ':'')+
  'Batch: '+(cert.batch||'No batch')+(cert.shift?'  •  '+cert.shift+' shift':'');
 ops.push(center(batchLine.replace(/•/g,'-'),H-296,13,false,DARK));
 const rankLine=(cert.certificateType==='appreciation'||cert.rank>3)
  ?'Regular Member Appreciation - '+monthLabel(cert.ym)
  :rankOrdinal(cert.rank)+' Place - Most Regular Member of '+monthLabel(cert.ym);
 ops.push(center(rankLine,H-330,17,true,MAROON));
 const badge=pdfClean(badgeFor(cert.streak||0));
 const detail='Achievement: attended the gym on '+cert.days+' '+(cert.days===1?'day':'days')+
  ' with '+cert.entries+' '+(cert.entries===1?'entry':'entries')+' in '+monthLabel(cert.ym)+
  (cert.streak?', longest streak '+cert.streak+' '+(cert.streak===1?'day':'days'):'')+
  (badge?', earned the '+badge+' badge':'')+', with '+(cert.points||0)+' Championship Points.';
 pdfWrap(detail,92).forEach((l,i)=>ops.push(center(l,H-356-i*18,12.5,false,DARK)));
 ops.push(center('Your consistency and discipline inspire every member of GMC Barmer. Keep going!',H-402,12,false,GREY));
 // signatures
 const dateStr=new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'long',year:'numeric'});
 ops.push(center('Date: '+dateStr,168,11.5,false,DARK));
 // Teen signature ki khali jagah (Dilip, 2026-12-30): IC Gym Cell,
 // Sports Incharge, Principal and Controller. Signature sir baad mein
 // bhejenge, tab seedha certificate par lagenge — upload option nahi hai.
 const sig=(cx,name2,post)=>{
  ops.push('0.9 w '+GREY+' RG '+(cx-100)+' 132 m '+(cx+100)+' 132 l S');
  ops.push(pdfTextC(name2,Math.max(30,cx-pdfClean(name2).length*11.5*0.28),114,11.5,true,DARK));
  ops.push(pdfTextC(post,Math.max(30,cx-pdfClean(post).length*9.5*0.28),98,9.5,false,GREY));
 };
 sig(170,'Dilip Hengre','Nursing Officer / IC Gym Cell');
 sig(CX,'Dr. Yog Prakash Bairwa','Assistant Professor & Sports Incharge');
 sig(W-170,'Dr. Anoop Singh Gurjar','Principal and Controller, GMC Barmer');
 ops.push(center('GYM CELL - Government Medical College, Barmer',66,9,false,GREY));
 return buildPdfBlob([{ops,images,w:W,h:H}]);
}
async function downloadCertificate(index){
 if(!adminData)return toastMsg('Admin Panel data is not loaded yet.',false);
 const {ym,top}=certTopMembers();
 const p=top[index];
 if(!p)return toastMsg('No member found for this certificate.',false);
 const blob=await makeCertificateBlob({name:p.m.name,batch:p.m.batch,shift:p.m.shift,
  designation:p.m.designation,ym,days:p.days.size,entries:p.entries,streak:p.streak,rank:p.rank,
  points:p.points,certificateType:p.certificateType});
 const safe=pdfClean(p.m.name).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')||'member';
 downloadBlob(blob,'gym-cell-certificate-'+safe+'-'+ym+'.pdf');
 toastMsg('🏆 Certificate downloading for '+p.m.name+' — '+monthLabel(ym)+'.');
}

// Complaint & Demand form helpers (split from app.js for deploy size)
async function complaintPhotoChosen(input){
 const file=input.files&&input.files[0];
 if(!file)return;
 byId('cPhotoPreview').innerHTML='<p class="muted">Compressing photo…</p>';
 try{
  pendingComplaintImage=await fileToNoticeImage(file);
  byId('cPhotoPreview').innerHTML=`<img src="${safeImgAttr(pendingComplaintImage)}" alt="Selected complaint photo preview">
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearComplaintPhoto()">Remove photo</button></div>
  <p class="muted">Photo ready. It will be sent with your complaint.</p>`;
 }catch(e){pendingComplaintImage='';input.value='';byId('cPhotoPreview').innerHTML='';toastMsg(e.message,false)}
}
function clearComplaintPhoto(){pendingComplaintImage='';const input=byId('cPhoto');if(input)input.value='';const p=byId('cPhotoPreview');if(p)p.innerHTML=''}
let busyComplaint=false;
async function sendComplaint(){
 if(busyComplaint)return;
 const type=byId('cType')?byId('cType').value:'complaint';
 if(!me()&&!byId('cName').value.trim())return toastMsg('Please enter your name.',false);
 if(!byId('cMachine').value.trim())return toastMsg(type==='demand'?'Please write what you are demanding.':'Please write the machine / equipment name.',false);
 if(!byId('cDetail').value.trim())return toastMsg(type==='demand'?'Please describe your demand.':'Please describe the problem.',false);
 const pe=phoneError(byId('cPhone').value,true);if(pe)return toastMsg(pe,false);
 busyComplaint=true;
 try{const d=await api({action:'complaintAdd',type,name:byId('cName').value,batch:byId('cBatch')?byId('cBatch').value:'',
   shift:byId('cShift')?byId('cShift').value:'',machine:byId('cMachine').value,
   detail:byId('cDetail').value,phone:phoneDigits(byId('cPhone').value),image:pendingComplaintImage,website:(byId('cWebsite')||{}).value||''});
  S=d.state;render();
  byId('cMachine').value='';byId('cDetail').value='';clearComplaintPhoto();
  if(!me()){byId('cName').value='';if(byId('cBatch'))byId('cBatch').value='';if(byId('cShift'))byId('cShift').value='';byId('cPhone').value=''}
  toastMsg(type==='demand'?'✅ Demand sent. It will appear in the list below after the admin approves it.':'✅ Complaint sent. It will appear in the Maintenance list after the admin approves it.');
 }catch(e){toastMsg(e.message,false)}
 busyComplaint=false;
}
// Logged-in member ke naam/batch/shift/mobile Complaint & Demand form
// mein apne aap bhar jate hain (khali field hi bharta hai, typing nahi mit-ti).
function fillComplaintForm(){
 if(!me())return;
 const set=(id,v)=>{const el=byId(id);if(el&&v&&!el.value)el.value=v};
 set('cName',S.me.name);set('cBatch',S.me.batch);set('cShift',S.me.shift);set('cPhone',phoneDigits(S.me.phone));
}

// ---------- Feedback form (Dilip, 2026-12-30) ----------
// Naam login member ka apne aap, sitaare rating, message Admin Panel mein.
let feedbackStars=0,busyFeedback=false;
function setFeedbackStars(n){
 feedbackStars=n;buzzTick();
 document.querySelectorAll('#fbStars .star-btn').forEach(b=>{
  const on=Number(b.dataset.star)<=n;
  b.textContent=on?'★':'☆';b.classList.toggle('on',on);
 });
 const tx=byId('fbStarText');
 if(tx)tx.textContent=['','1 star','2 stars','3 stars','4 stars','5 stars'][n]||'Tap the stars';
}
function fillFeedbackForm(){
 fillMyFeedback();
 fillBugForm();
 if(!me())return;
 const el=byId('fbName');
 if(el&&S.me.name&&!el.value)el.value=S.me.name;
}
// Member apna feedback + Admin reply yahin dekhta hai. Naya reply
// Feedback tab par badge ke saath saaf dikhta hai.
function fillMyFeedback(){
 const box=byId('myFeedbackBox');if(!box)return;
 const list=(S&&S.myFeedbacks)||[];
 const unread=list.filter(f=>f.reply&&!f.replySeen).length;
 document.querySelectorAll('nav button[data-t="more"] .fb-reply-badge').forEach(e=>e.remove());
 if(unread){const btn=document.querySelector('nav button[data-t="more"]');
  if(btn)btn.insertAdjacentHTML('beforeend','<span class="fb-reply-badge">'+unread+'</span>');}
 if(!me()||!list.length){box.innerHTML='';return}
 box.innerHTML='<h3 style="margin-top:20px">My feedback &amp; replies</h3>'+list.map(f=>
  '<div class="card'+(f.reply&&!f.replySeen?' fb-reply-new':'')+'"><span class="tag" style="color:#ffd97a">'
  +'★'.repeat(Math.max(0,Math.min(5,f.rating||0)))+'☆'.repeat(5-Math.max(0,Math.min(5,f.rating||0)))+'</span> '
  +'<span class="muted">'+fmt(f.createdAt)+'</span><p>'+esc(f.message)+'</p>'
  +(f.reply?'<div class="fb-reply"><b>Reply from '+esc(f.replyBy||'IC Gym Cell')+'</b>'
    +(f.replySeen?'':' <span class="tag green">New reply</span>')
    +'<p>'+esc(f.reply)+'</p><span class="muted">'+fmt(f.replyAt)+'</span></div>'
    :'<span class="muted">No reply yet.</span>')
  +'</div>').join('');
}
let fbReplySeenBusy=false;
async function markFeedbackRepliesSeen(){
 if(fbReplySeenBusy||!me())return;
 if(!((S&&S.myFeedbacks)||[]).some(f=>f.reply&&!f.replySeen))return;
 fbReplySeenBusy=true;
 try{await api({action:'feedbackReplySeen'});
  (S.myFeedbacks||[]).forEach(f=>{if(f.reply)f.replySeen=true});fillMyFeedback();
 }catch(e){}
 fbReplySeenBusy=false;
}
// Admin: har feedback par Mark as read checkmark + Reply
async function markFeedbackRead(id,checked){
 const f=((adminData&&adminData.feedbacks)||[]).find(x=>x.id===id);
 const prev=f?!!f.seen:null,prevUnread=adminData?adminData.feedbackUnread:null;
 if(f)f.seen=!!checked;
 if(adminData&&prev!==null&&prev!==!!checked)adminData.feedbackUnread=Math.max(0,(adminData.feedbackUnread||0)+(checked?-1:1));
 renderAdmin();buzzTick();
 try{
  const d=await api({action:'feedbackMarkSeen',pin:pin(),adminToken,ids:[id],seen:!!checked});
  if(adminData&&typeof d.feedbackUnread==='number')adminData.feedbackUnread=d.feedbackUnread;
  renderAdmin();
  toastMsg(checked?'✅ Feedback marked as read.':'Feedback marked as unread.');
 }catch(e){if(f)f.seen=prev;if(adminData)adminData.feedbackUnread=prevUnread;toastMsg(e.message,false);renderAdmin()}
}
async function replyFeedback(id){
 const el=byId('fbReply-'+id);const reply=el?el.value.trim():'';
 if(!reply)return toastMsg('Please write a reply first.',false);
 try{
  const d=await api({action:'feedbackReply',pin:pin(),adminToken,adminName,id,reply});
  adminData=await api({action:'adminState',pin:pin(),adminToken});
  renderAdmin();
  toastMsg(d.pushed?'✅ Reply sent — notification gaya member ke phone par.':'✅ Reply sent — member ko app mein dikhega.');
 }catch(e){toastMsg(e.message,false)}
}
async function sendFeedback(){
 if(busyFeedback)return;
 if(!me()&&!byId('fbName').value.trim())return toastMsg('Please enter your name.',false);
 if(!feedbackStars)return toastMsg('Please choose a star rating.',false);
 if(!byId('fbMsg').value.trim())return toastMsg('Please write your feedback.',false);
 busyFeedback=true;
 try{
  const d=await api({action:'feedbackAdd',name:byId('fbName').value,rating:feedbackStars,message:byId('fbMsg').value,website:(byId('fbWebsite')||{}).value||''});
  S=d.state;render();
  byId('fbMsg').value='';setFeedbackStars(0);
  if(!me())byId('fbName').value='';
  toastMsg('⭐ Thank you! Your feedback has been sent to the IC Gym Cell.');
 }catch(e){toastMsg(e.message,false)}
 busyFeedback=false;
}
const delFeedback=id=>{
 const f=((adminData&&adminData.feedbacks)||[]).find(x=>x.id===id);
 if(confirm('Delete this feedback'+(f?' from '+f.name:'')+'? This cannot be undone.'))
  adminAct({action:'feedbackDelete',id},'Feedback deleted.');
};
// ---------- Report a Bug with screenshot (Dilip, 2026-12-31) ----------
let pendingBugScreenshot='',busyBug=false,bugClientId='';
function bugNewClientId(){return clientId('bug-')}
function bugDeviceLabel(){
 const ua=navigator.userAgent||'';
 const os=/iPhone|iPad|iPod/i.test(ua)?'iPhone/iPad':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Macintosh/i.test(ua)?'Mac':'Device';
 const br=/CriOS|Chrome/i.test(ua)?'Chrome':/FxiOS|Firefox/i.test(ua)?'Firefox':/Safari/i.test(ua)?'Safari':'Browser';
 const standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
 return os+' • '+br+(standalone?' • Installed app':'');
}
function fillBugForm(){
 const wrap=byId('bugNameWrap'),name=byId('bugName');
 if(wrap)wrap.style.display=me()?'none':'';
 if(name&&me()&&S.me.name&&!name.value)name.value=S.me.name;
 fillMyBugReports();
}
function fillMyBugReports(){
 const box=byId('myBugBox');if(!box)return;
 const list=(S&&S.myBugReports)||[];
 const fbUnread=((S&&S.myFeedbacks)||[]).filter(f=>f.reply&&!f.replySeen).length;
 const bugUnread=list.filter(r=>r.memberSeen===false).length;
 document.querySelectorAll('nav button[data-t="more"] .fb-reply-badge').forEach(e=>e.remove());
 if(fbUnread+bugUnread){const btn=document.querySelector('nav button[data-t="more"]');
  if(btn)btn.insertAdjacentHTML('beforeend','<span class="fb-reply-badge">'+(fbUnread+bugUnread)+'</span>');}
 if(!me()||!list.length){box.innerHTML='';return}
 const statusText=r=>r.status==='resolved'?'Resolved':r.status==='read'?'Read by Admin':'Sent — waiting';
 const statusCls=r=>r.status==='resolved'?'green':r.status==='read'?'amber':'red';
 box.innerHTML='<h3 style="margin-top:20px">My bug reports</h3>'+list.map(r=>
  '<div class="card'+(r.memberSeen===false?' fb-reply-new':'')+'"><span class="tag '+statusCls(r)+'">'+statusText(r)+'</span> '
  +(r.hasScreenshot?'<span class="tag">Screenshot sent</span> ':'')
  +'<span class="muted">'+fmt(r.createdAt)+(r.page?' • '+esc(r.page):'')+'</span><p>'+esc(r.description)+'</p>'
  +(r.reply?'<div class="fb-reply"><b>Reply from '+esc(r.replyBy||'IC Gym Cell')+'</b>'
    +(r.memberSeen===false?' <span class="tag green">New reply</span>':'')
    +'<p>'+esc(r.reply)+'</p><span class="muted">'+fmt(r.replyAt)+'</span></div>':'')
  +(r.status==='resolved'?'<p class="muted">✅ Resolved'+(r.resolvedBy?' by '+esc(r.resolvedBy):'')+(r.resolvedAt?' • '+fmt(r.resolvedAt):'')+'</p>':'')
  +'</div>').join('');
}
let bugSeenBusy=false;
async function markBugRepliesSeen(){
 if(bugSeenBusy||!me())return;
 if(!((S&&S.myBugReports)||[]).some(r=>r.memberSeen===false))return;
 bugSeenBusy=true;
 try{await api({action:'bugReplySeen'});
  (S.myBugReports||[]).forEach(r=>{r.memberSeen=true});fillMyBugReports();
 }catch(e){}
 bugSeenBusy=false;
}
async function bugScreenshotChosen(input){
 const file=input.files&&input.files[0];if(!file)return;
 const btn=byId('bugShotBtn');if(btn)btn.textContent='Compressing screenshot…';
 try{
  pendingBugScreenshot=await fileToNoticeImage(file,1080,520000);
  byId('bugShotPreview').innerHTML='<img src="'+safeImgAttr(pendingBugScreenshot)+'" alt="Bug screenshot preview">'
   +'<div class="row" style="margin-top:8px"><button type="button" class="btn small grey" onclick="document.getElementById(\'bugShotInput\').click()">Change screenshot</button>'
   +'<button type="button" class="btn small" onclick="clearBugScreenshot()">Remove screenshot</button></div>';
  if(btn)btn.textContent='📷 Screenshot added';
 }catch(e){pendingBugScreenshot='';toastMsg(e.message,false);if(btn)btn.textContent='📷 Add screenshot';}
 input.value='';
}
function clearBugScreenshot(){
 pendingBugScreenshot='';
 const input=byId('bugShotInput');if(input)input.value='';
 const p=byId('bugShotPreview');if(p)p.innerHTML='';
 const btn=byId('bugShotBtn');if(btn)btn.textContent='📷 Add screenshot';
}
async function sendBugReport(){
 if(busyBug)return;
 const desc=byId('bugDesc').value.trim();
 if(!desc)return toastMsg('Please describe what went wrong.',false);
 busyBug=true;
 const btn=byId('bugSendBtn');if(btn){btn.disabled=true;btn.textContent='Sending…';}
 if(!bugClientId)bugClientId=bugNewClientId();
 try{
  const appScript=document.querySelector('script[src^="app.js"]');
  const d=await api({action:'bugAdd',clientId:bugClientId,
   name:me()?S.me.name:byId('bugName').value,
   description:desc,screenshot:pendingBugScreenshot||undefined,website:(byId('bugWebsite')||{}).value||'',
   context:{page:window.__bugLastPage||'more',
    appVersion:appScript?('app '+appScript.getAttribute('src')):'',
    device:bugDeviceLabel(),screen:window.innerWidth+'x'+window.innerHeight,
    language:(typeof gymLang!=='undefined'?gymLang:'en')}});
  if(d.state)S=d.state;
  byId('bugDesc').value='';if(!me())byId('bugName').value='';
  clearBugScreenshot();bugClientId='';
  render();fillBugForm();
  toastMsg('🐞 Thank you! Your bug report has been sent to the Admin Panel.');
 }catch(e){toastMsg(e.message,false)}
 busyBug=false;
 if(btn){btn.disabled=false;btn.textContent='Send Bug Report';}
}
// Admin bug report actions
async function setBugStatus(id,status){
 const r=((adminData&&adminData.bugReports)||[]).find(x=>x.id===id);
 const prev=r?(r.status||'new'):null,prevUnread=adminData?adminData.bugUnread:null;
 if(r)r.status=status;
 if(adminData&&prev!==null)adminData.bugUnread=Math.max(0,(adminData.bugReports||[]).filter(x=>(x.status||'new')==='new').length);
 renderAdmin();buzzTick();
 try{
  await api({action:'bugStatus',pin:pin(),adminToken,adminName,id,status});
  toastMsg(status==='resolved'?'✅ Bug report marked resolved.':status==='read'?'✅ Bug report marked as read.':'Bug report marked as new.');
  api({action:'adminState',pin:pin(),adminToken}).then(fresh=>{adminData=fresh;if(adminUnlocked)renderAdmin()}).catch(()=>{});
 }catch(e){if(r)r.status=prev;if(adminData)adminData.bugUnread=prevUnread;toastMsg(e.message,false);renderAdmin()}
}
async function replyBug(id){
 const el=byId('bugReply-'+id);const reply=el?el.value.trim():'';
 if(!reply)return toastMsg('Please write a reply first.',false);
 try{
  const d=await api({action:'bugReply',pin:pin(),adminToken,adminName,id,reply});
  adminData=await api({action:'adminState',pin:pin(),adminToken});
  renderAdmin();
  toastMsg(d.pushed?'✅ Reply sent — notification gaya member ke phone par.':'✅ Reply sent — member ko app mein dikhega.');
 }catch(e){toastMsg(e.message,false)}
}
const delBug=id=>{
 const r=((adminData&&adminData.bugReports)||[]).find(x=>x.id===id);
 if(confirm('Delete this bug report'+(r?' from '+r.name:'')+'? Its screenshot will also be deleted. This cannot be undone.'))
  adminAct({action:'bugDelete',id},'Bug report deleted.');
};
const delComplaint=id=>{
 const c=((adminData&&adminData.complaints)||[]).find(x=>x.id===id);
 const label=c?(c.type==='demand'?'demand':'complaint'):'complaint / demand';
 if(confirm('Delete this '+label+(c?' about "'+c.machine+'"':'')+'?'+(c&&c.status==='approved'?' Its Maintenance list entry will also be deleted.':'')+' This cannot be undone.'))
  adminAct({action:'complaintDelete',id},'🗑️ '+(label==='demand'?'Demand':'Complaint')+' deleted.');
};
