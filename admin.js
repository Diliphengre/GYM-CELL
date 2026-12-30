// GYM CELL Admin Panel organisation (split from app.js for deploy size)
let adminBottomOpen=null;
function toggleAdminBottom(which){
 buzzTick();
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
const adminSecOpen=new Set(['join','profileReq','complaints','attendance']);
function adminSectionToggled(key,open){if(open)adminSecOpen.add(key);else adminSecOpen.delete(key)}
function organiseAdminPanel(){
 const box=$('adminBox');if(!box)return;
 const bottom=box.querySelector('#adminBottomRow');
 const bottomNodes=[];
 if(bottom){let n=bottom;while(n){const nx=n.nextSibling;bottomNodes.push(n);n=nx}}
 const groups={};const order=[];
 const defs=[
  ['join','🙋 Pending join requests',/^Pending join requests/],
  ['profileReq','👤 Profile update requests',/^Profile update requests/],
  ['complaints','🛠️ Student Complaints',/^Student Complaints/],
  ['attendance','🗓️ Attendance Records',/^Attendance Records/],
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
  const insideNow=key==='attendance'?((adminData&&adminData.visits)||[]).filter(v=>!v.outAt).length:0;
  const det=document.createElement('details');
  det.className='admin-sec'+(pending?' has-pending':'')+(key==='danger'?' danger-sec':'');
  det.open=adminSecOpen.has(key);
  det.setAttribute('ontoggle',"adminSectionToggled('"+key+"',this.open)");
  const sum=document.createElement('summary');
  sum.innerHTML='<span class="as-title">'+esc(g.title)+'</span>'
   +(pending?'<span class="as-badge">'+pending+' pending</span>':insideNow?'<span class="as-badge" style="background:#1a9e4b">'+insideNow+' inside now</span>':'')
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
async function requestPinChangeCode(){
 buzzTick();
 const oldPin=($('pinOld')||{}).value||'';
 if(!oldPin)return show('Please enter the old Admin PIN first.',false);
 try{
  await api({action:'adminPinChangeRequest',pin:pin(),adminToken,adminName,oldPin});
  show('📧 Code sent to heydiliphengre@gmail.com. It is valid for 10 minutes.');
 }catch(e){show(e.message,false)}
}
async function confirmPinChange(){
 buzzTick();
 const code=(($('pinCode')||{}).value||'').trim();
 const newPin=(($('pinNew')||{}).value||'').trim();
 const confirmNewPin=(($('pinNew2')||{}).value||'').trim();
 if(!/^\d{6}$/.test(code))return show('Please enter the 6-digit email code.',false);
 if(!/^\d{6}$/.test(newPin))return show('New Admin PIN must be exactly 6 digits.',false);
 if(newPin!==confirmNewPin)return show('New PIN and confirm PIN do not match.',false);
 if(!confirm('Change the Admin PIN now? The old PIN will stop working. Face ID will keep working.'))return;
 try{
  await api({action:'adminPinChangeConfirm',pin:pin(),adminToken,adminName,code,newPin,confirmNewPin});
  show('✅ Admin PIN changed. Please login again with the new PIN.');
  lockAdmin(false);
 }catch(e){show(e.message,false)}
}

// Attendance Records in Admin Panel (Dilip, 2026-12-30): pehle panel
// mein attendance record dikhta hi nahi tha (sirf Records tab mein tha).
let adminAttDate='',adminAttSearch='';
const dayISTClient=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const timeIST=t=>t?new Date(t).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'}):'—';
function fillAdminAttendance(){
 const box=$('adminAttendanceBox');if(!box||!adminData)return;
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
  $('nPdfPreview').innerHTML=`<div class="pdf-card"><span class="pdf-ic">📄</span><span class="pdf-meta"><b>${esc(pendingNoticePdf.name)}</b><small>PDF • ${pdfSizeText(pendingNoticePdf.size)} • Ready to post</small></span></div>
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearNoticePdf()">Remove PDF</button></div>`;
 }catch(e){pendingNoticePdf=null;input.value='';$('nPdfPreview').innerHTML='';show(e.message,false)}
}
function clearNoticePdf(){pendingNoticePdf=null;const i=$('nPdf');if(i)i.value='';const p=$('nPdfPreview');if(p)p.innerHTML=''}
async function changeNoticePdf(id,input){
 const file=input.files&&input.files[0];if(!file)return;
 const n=S.notices.find(x=>x.id===id);if(!n)return;
 try{show('Uploading PDF…');const pdf=await readNoticePdf(file);
  await adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,pdf:{name:pdf.name,data:pdf.data}},'✅ Notice PDF updated.');
 }catch(e){show(e.message,false)}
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
 $('nImagePreview').innerHTML='<p class="muted">Compressing image…</p>';
 try{
  pendingNoticeImage=await fileToNoticeImage(file);
  $('nImagePreview').innerHTML=`<img src="${pendingNoticeImage}" alt="Selected notice image preview">
  <div class="row" style="margin-top:8px"><button class="btn small grey" onclick="clearNoticeImage()">Remove image</button></div>
  <p class="muted">Image ready. It will be posted with this notice.</p>`;
 }catch(e){pendingNoticeImage='';input.value='';$('nImagePreview').innerHTML='';show(e.message,false)}
}
function clearNoticeImage(){pendingNoticeImage='';const input=$('nImage');if(input)input.value='';const p=$('nImagePreview');if(p)p.innerHTML=''}
let postingNotice=false;
async function addNotice(){
 if(postingNotice)return;
 const title=$('nTitle').value.trim(),message=$('nMsg').value.trim();
 if(!title||!message){show('Title and message are required.',false);return}
 postingNotice=true;show('Posting notice… please wait.');
 try{
  const clientId='n'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  await adminAct({action:'noticeAdd',clientId,title,message,by:$('nBy').value,image:pendingNoticeImage,...(pendingNoticePdf?{pdf:{name:pendingNoticePdf.name,data:pendingNoticePdf.data}}:{})},'✅ Notice posted.');pendingNoticePdf=null;
 }finally{postingNotice=false}
}
async function changeNoticeImage(id,input){
 const file=input.files&&input.files[0];if(!file)return;
 const n=S.notices.find(x=>x.id===id);if(!n)return;
 try{show('Compressing and uploading image…');const image=await fileToNoticeImage(file);
  await adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,image},'✅ Notice image updated.');
 }catch(e){show(e.message,false)}
 input.value='';
}
function removeNoticeImage(id){const n=S.notices.find(x=>x.id===id);if(!n)return;
 if(confirm('Remove the image from this notice?'))adminAct({action:'noticeEdit',id,title:n.title,message:n.message,by:n.by,image:''},'Notice image removed.')}
const delNotice=id=>{if(confirm('Delete this notice?'))adminAct({action:'noticeDelete',id},'Notice deleted.')};
function editNotice(id){const n=S.notices.find(x=>x.id===id);const title=prompt('Notice title',n.title);if(title===null)return;const message=prompt('Notice message',n.message);if(message===null)return;adminAct({action:'noticeEdit',id,title,message,by:n.by},'✅ Notice updated.')}

// Profile pic: 1:1 crop (drag + pinch/slider zoom, round preview),
// saved 512x512 (Dilip, 2026-12-30)
const picUrlCache={};
async function loadProfilePics(){
 const imgs=document.querySelectorAll('img[data-pic-id]');
 for(const img of imgs){
  const id=img.dataset.picId,v=img.dataset.picV||'';
  const key=id+'|'+v;
  if(picUrlCache[key]){if(img.src!==picUrlCache[key])img.src=picUrlCache[key];continue}
  try{
   const r=await fetch('/api/state?pic='+encodeURIComponent(id),{headers:authToken?{Authorization:'Bearer '+authToken}:{}});
   if(!r.ok)continue;
   const url=URL.createObjectURL(await r.blob());
   picUrlCache[key]=url;img.src=url;
  }catch(e){}
 }
}
let cropState=null;
function profilePicChosen(input){
 const file=input.files&&input.files[0];input.value='';if(!file)return;
 if(!file.type.startsWith('image/'))return show('Please choose an image file.',false);
 const url=URL.createObjectURL(file);
 const img=new Image();
 img.onload=()=>{openCrop(img,url)};
 img.onerror=()=>{URL.revokeObjectURL(url);show('This image could not be read.',false)};
 img.src=url;
}
function openCrop(img,url){
 let ov=$('cropOverlay');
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
 const stage=$('cropStage');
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
    $('cropZoom').value=Math.round(cropState.zoom*100);clampCrop();drawCrop();
   }
   cropState.pinchDist=d;
  }
 };
 const end=e=>{cropState.pointers.delete(e.pointerId)};
 stage.onpointerup=end;stage.onpointercancel=end;
 $('cropZoom').oninput=e=>{cropState.zoom=Number(e.target.value)/100;clampCrop();drawCrop()};
}
function clampCrop(){
 const c=cropState,w=c.img.naturalWidth*c.base*c.zoom,h=c.img.naturalHeight*c.base*c.zoom;
 c.x=Math.min(0,Math.max(512-w,c.x));c.y=Math.min(0,Math.max(512-h,c.y));
}
function drawCrop(){
 const c=cropState,ctx=$('cropCanvas').getContext('2d');
 const w=c.img.naturalWidth*c.base*c.zoom,h=c.img.naturalHeight*c.base*c.zoom;
 if(c.x===0&&c.y===0){c.x=(512-w)/2;c.y=(512-h)/2}
 clampCrop();
 ctx.fillStyle='#111';ctx.fillRect(0,0,512,512);
 ctx.drawImage(c.img,c.x,c.y,w,h);
}
function closeCrop(){
 const ov=$('cropOverlay');if(ov)ov.classList.remove('open');
 if(cropState&&cropState.url)URL.revokeObjectURL(cropState.url);
 cropState=null;
}
async function saveCrop(){
 if(!cropState)return;
 const image=$('cropCanvas').toDataURL('image/jpeg',0.85);
 closeCrop();show('Saving profile photo…');
 try{
  const d=await api({action:'profilePicSet',image});
  if(d.state)S=d.state;
  Object.keys(picUrlCache).forEach(k=>delete picUrlCache[k]);
  render();renderProfile();show('✅ Profile photo saved.');
 }catch(e){show(e.message,false)}
}
async function removeProfilePic(){
 if(!confirm('Remove your profile photo?'))return;
 try{
  const d=await api({action:'profilePicRemove'});
  if(d.state)S=d.state;
  Object.keys(picUrlCache).forEach(k=>delete picUrlCache[k]);
  render();renderProfile();show('Profile photo removed.');
 }catch(e){show(e.message,false)}
}
