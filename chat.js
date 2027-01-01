// GYM CELL live 1-to-1 chat (split from app.js for deploy size, 2026-12-30)
// Chat — live 1-to-1 (Dilip, 2026-12-30). No group chat, no mobile
// numbers, admin never sees messages. Unread badge on the Chat icon.
const chatInitial=name=>{const t=String(name||'?').trim();return esc((t[0]||'?').toUpperCase())};
const chatSub=m=>(m.batch?'Batch '+esc(m.batch):'No batch')+' • '+esc(m.shift)+' shift';
let chatMsgs=[],chatPollTimer=null,chatSending=false,chatNewFromId=null,chatFirstLoad=true,chatRequestState='';
const chatDecCache={},chatPreviewCache={};let chatPendingPhoto='';
const chatPeerInfo=id=>((S.chat&&S.chat.peers)||{})[id]||{unread:0,lastText:'',lastAt:''};
function updateChatBadge(){
 const b=byId('chatBadge');if(!b)return;
 const n=me()&&S.chat?(S.chat.unread||0)+((S.chat.requests||[]).length):0;
 b.textContent=n>99?'99+':n;b.style.display=n?'':'none';
}
// Tick status (Dilip, 2026-12-30): ✓ Sent, ✓✓ Delivered (grey),
// ✓✓ Seen (green) — shabd bhi saath dikhta hai.
const chatStatusHtml=m=>{
 if(m.readAt)return '<span class="chat-tick seen">✓✓ Seen</span>';
 if(m.deliveredAt)return '<span class="chat-tick delivered">✓✓ Delivered</span>';
 return '<span class="chat-tick sent">✓ Sent</span>';
};
const chatTime=t=>t?new Date(t).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'';
function renderChatList(){
 updateChatBadge();
 const box=byId('chatList');if(!box||!S)return;
 const q=(byId('chatSearch').value||'').trim().toLowerCase();
 const reqFrom=new Set(((S.chat&&S.chat.requests)||[]).map(r=>r.from));
 const reqIds=[...reqFrom].filter(id=>{const m=S.members.find(x=>x.id===id);return m&&(!q||m.name.toLowerCase().includes(q))});
 const reqHtml=reqIds.length?`<div class="card chat-requests"><b>Message Requests (${reqIds.length})</b>
  ${reqIds.map(id=>{const m=S.members.find(x=>x.id===id);if(!m)return '';
   const info=chatPeerInfo(id);
   return `<button class="chat-row" onclick="openChatThread('${esc(id)}')">${avatarHtml(m,'chat-ava')}
   <span class="chat-row-main"><b>${esc(m.name)}</b><span>${info.lastKind==='photo'?'Photo':esc(chatPreviewText(id,info)||info.lastText||'Encrypted message')}</span></span>
   <span class="chat-unread">1</span></button>`}).join('')}
  <p class="muted" style="margin:8px 0 0">Accept karne par hi chat shuru hogi. Aap seedha Block ya Delete bhi kar sakte hain.</p></div>`:'';
 const list=S.members.filter(m=>(!me()||m.id!==S.me.id)&&!reqFrom.has(m.id)&&(!q||m.name.toLowerCase().includes(q)))
  .sort((a,b)=>{
   const la=chatPeerInfo(a.id).lastAt||'',lb=chatPeerInfo(b.id).lastAt||'';
   return lb.localeCompare(la)||a.name.localeCompare(b.name)});
 box.innerHTML=reqHtml+(list.length?list.map(m=>{
  const info=chatPeerInfo(m.id);
  const lastTick=info.lastAt&&info.lastFrom===S.me.id?chatStatusHtml({deliveredAt:info.lastDeliveredAt,readAt:info.lastReadAt})+' ':'';
  const preview=info.lastAt?((info.lastFrom===S.me.id?'You: ':'')+(info.lastKind==='photo'?'Photo':(chatPreviewText(m.id,info)||info.lastText||'Encrypted message')))
   :chatSub(m)+(streakOfMember(m.id)?' • '+streakOfMember(m.id)+' 🔥':'');
  return `<button class="chat-row" onclick="openChatThread('${esc(m.id)}')">
 ${avatarHtml(m,'chat-ava')}
 <span class="chat-row-main"><b>${esc(m.name)}</b><span class="${info.unread?'chat-preview-unread':''}">${lastTick}${esc(preview)}</span></span>
 ${info.lastAt?`<span class="chat-row-side"><span class="chat-row-time">${chatTime(info.lastAt)}</span>${info.unread?`<span class="chat-unread">${info.unread>99?'99+':info.unread}</span>`:''}</span>`:'<span class="chev">›</span>'}
 </button>`}).join('')
 :(S.members.length?'<p class="muted">No other member found with this name.</p>'
  :'<p class="muted">No members have joined yet. The member list will appear here once members join.</p>'));
 if(window.loadProfilePics)loadProfilePics();
 if(chatThreadId&&!S.members.some(m=>m.id===chatThreadId))closeChatThread();
}
function chatBubblesHtml(){
 if(!chatMsgs.length)return '<p class="muted" style="text-align:center;padding:22px 10px">No messages yet. Say hello and share your workout idea ❤️</p>';
 let lastDay='';
 return chatMsgs.map(m=>{
  const day=new Date(m.at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
  const head=day!==lastDay?`<div class="chat-day">${esc(day)}</div>`:'';
  lastDay=day;
  const mine=me()&&m.from===S.me.id;
  const tick=mine?chatStatusHtml(m):'';
  const newTag=chatNewFromId&&m.id===chatNewFromId?'<div class="chat-new-tag" id="chatNewTag">New messages</div>':'';
  const d=chatDecCache[m.id];
  let body;
  if(d&&safeImageSrc(d.image))body=`<img class="chat-photo" src="${safeImgAttr(d.image)}" alt="Chat photo" onclick="openNoticeImage(this.src)">${d.text?esc(d.text):''}`;
  else if(d)body=esc(d.text||'');
  else if(m.enc)body='<span class="muted">🔒 This message can\'t be opened on this phone.</span>';
  else body=esc(m.text||'');
  return head+newTag+`<div class="bubble ${mine?'right':'left'} chat-msg">${body}<span class="chat-msg-time">${chatTime(m.at)}${tick}</span></div>`;
 }).join('');
}
function paintChatMsgs(scroll=true){
 const box=byId('chatMsgs');if(!box)return;
 const nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<140;
 box.innerHTML=chatBubblesHtml();
 const tag=byId('chatNewTag');
 if(scroll&&chatFirstLoad&&tag){tag.scrollIntoView({block:'center'});chatFirstLoad=false;return}
 if(scroll||nearBottom)box.scrollTop=box.scrollHeight;
}
let chatLoadBusyFor=null;
async function loadChatThread(scroll=true){
 if(!chatThreadId||chatLoadBusyFor===chatThreadId)return;
 const forId=chatThreadId;chatLoadBusyFor=forId;
 try{
  const d=await api({action:'chatThread',with:forId});
  if(chatThreadId!==forId)return;
  const changed=JSON.stringify(d.messages)!==JSON.stringify(chatMsgs);
  if(chatFirstLoad&&d.firstUnreadId)chatNewFromId=d.firstUnreadId;
  chatMsgs=d.messages||[];
  chatRequestState=d.request||'';
  if(changed||chatFirstLoad)await decryptChatMsgs(chatThreadId,chatMsgs);
  paintChatRequestBanner();
  if(S&&d.chat)S.chat=d.chat;
  updateChatBadge();
  if(changed)paintChatMsgs(scroll);
 }catch(e){/* next poll retries */}
 finally{if(chatLoadBusyFor===forId)chatLoadBusyFor=null}
}
function startChatPoll(){
 stopChatPoll();
 chatPollTimer=setInterval(()=>{
  if(!chatThreadId||document.hidden)return;
  if(!byId('chat')||!byId('chat').classList.contains('on'))return;
  loadChatThread(false);
 },4000);
}
function stopChatPoll(){if(chatPollTimer){clearInterval(chatPollTimer);chatPollTimer=null}}
function openChatThread(id){
 const m=S.members.find(x=>x.id===id);if(!m)return;
 chatThreadId=id;chatMsgs=[];chatNewFromId=null;chatFirstLoad=true;
 byId('chatListWrap').style.display='none';
 const t=byId('chatThread');t.style.display='';
 const blocked=me()&&S.me.chatBlocked;
 const iBlocked=(S.me.blockedIds||[]).includes(id);
 t.innerHTML=`<div class="thread-head">
 <button class="back-btn" onclick="closeChatThread()" aria-label="Back to member list">←</button>
 ${avatarHtml(m,'chat-ava small')}
 <div class="th-main"><b>${esc(m.name)}</b><span>Encrypted chat</span></div>
 <div class="chat-menu-wrap"><button class="back-btn" onclick="toggleChatMenu(event)" aria-label="Chat options" aria-haspopup="menu">⋮</button>
 <div id="chatMenu" class="pic-menu chat-menu" role="menu" hidden>
  ${iBlocked?`<button type="button" role="menuitem" onclick="toggleChatMenu();chatBlockToggle('${esc(id)}',false)">Unblock ${esc(m.name)}</button>`
   :`<button type="button" role="menuitem" class="pic-menu-delete" onclick="toggleChatMenu();chatBlockToggle('${esc(id)}',true)">Block ${esc(m.name)}</button>`}
 </div></div></div>
 <p class="muted chat-e2e-note">Messages and photos are encrypted on your phone — only you two can read them. If the other member has not opened the app yet, the first message is sealed to a temporary key held by the server until they claim it; that key is then deleted from the server. If you change your phone, old messages will not open on the new phone.</p>
 <div id="chatWarn"></div><div id="chatReqBanner"></div>
 <div id="chatMsgs" class="chat-msgs"><p class="muted" style="text-align:center">Loading messages…</p></div>
 <div id="chatPhotoPreview"></div>
 <input id="chatCam" type="file" accept="image/*" capture="environment" style="display:none" onchange="chatPhotoChosen(this)">
 <input id="chatGal" type="file" accept="image/*" style="display:none" onchange="chatPhotoChosen(this)">
 <div class="chat-input-row" style="opacity:1">
 <button class="chat-cam-btn" aria-label="Send a live photo" ${blocked||iBlocked?'disabled':''} onclick="document.getElementById('chatCam').click()"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button>
 <button class="chat-cam-btn" aria-label="Choose photo from gallery" ${blocked||iBlocked?'disabled':''} onclick="document.getElementById('chatGal').click()"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 5-5 3 3 3-3 3 3"/></svg></button>
 <input id="chatMsgInput" placeholder="${iBlocked?'You blocked this member':'Message...'}" maxlength="500"
  ${blocked||iBlocked?'disabled':''} onkeydown="if(event.key==='Enter')sendChatMsg()">
 <button class="chat-send" aria-label="Send" ${blocked||iBlocked?'disabled':''} onclick="sendChatMsg()">➤</button></div>
 ${blocked?'<p class="muted" style="color:#ffb3ba;font-weight:800">Your chat is blocked. Please contact IC Gym Cell.</p>':''}
 ${iBlocked?`<p class="muted" style="color:#ffb3ba;font-weight:800">You blocked ${esc(m.name)}. They cannot message you. <button class="btn small grey" onclick="chatBlockToggle('${esc(id)}',false)">Unblock</button></p>`:''}`;
 if(window.loadProfilePics)loadProfilePics();
 loadChatThread(true);
 startChatPoll();
}
async function sendChatMsg(){
 const input=byId('chatMsgInput');if(!input||chatSending)return;
 const text=input.value.trim();if(!text||!chatThreadId)return;
 if(chatAbusiveHit(text)){input.value='';await reportChatAbuse();return}
 chatSending=true;
 try{
  const enc=await encryptForPeer(chatThreadId,{text});
  const d=await api({action:'chatSend',to:chatThreadId,kind:'text',enc:enc.enc,iv:enc.iv,eph:enc.eph,wk:enc.wk,wkIv:enc.wkIv,wkSelf:enc.wkSelf,wkSelfIv:enc.wkSelfIv});
  if(d.state)S=d.state;
  if(d.blocked){toastMsg(d.message,false);openChatThread(chatThreadId)}
  else{
   input.value='';
   if(d.messages){chatMsgs=d.messages;await decryptChatMsgs(chatThreadId,chatMsgs)}
   paintChatMsgs(true);renderChatList();
   if(d.requestSent){chatRequestState='sent';paintChatRequestBanner();toastMsg('Request sent. Chat will start after they accept.')}
   const inp=byId('chatMsgInput');if(inp)inp.focus();
  }
 }catch(e){toastMsg(e.message,false)}
 chatSending=false;
}
async function reportChatAbuse(){
 try{
  const d=await api({action:'chatAbuseReport'});
  if(d.state)S=d.state;
  const warn=byId('chatWarn');
  if(warn)warn.innerHTML='<div class="card" style="border-color:rgba(255,90,90,.7);font-weight:800">'+esc(d.message)+'</div>';
  toastMsg(d.message,false);
  if(d.blocked&&chatThreadId){const id=chatThreadId;openChatThread(id);
   const w2=byId('chatWarn');if(w2)w2.innerHTML='<div class="card" style="border-color:rgba(255,90,90,.7);font-weight:800">'+esc(d.message)+'</div>'}
 }catch(e){toastMsg(e.message,false)}
}
async function chatPhotoChosen(input){
 const file=input.files&&input.files[0];input.value='';
 if(!file||!chatThreadId)return;
 try{
  chatPendingPhoto=await fileToNoticeImage(file,900,340000);
  const box=byId('chatPhotoPreview');
  if(box)box.innerHTML=`<div class="card chat-photo-preview"><img src="${safeImgAttr(chatPendingPhoto)}" alt="Photo preview">
   <input id="chatPhotoCaption" placeholder="Add a caption (optional)" maxlength="200">
   <div class="row" style="margin-top:8px"><button class="btn small green" onclick="sendChatPhoto()">Send photo</button>
   <button class="btn small grey" onclick="cancelChatPhoto()">Cancel</button></div></div>`;
 }catch(e){toastMsg(e.message,false)}
}
function cancelChatPhoto(){chatPendingPhoto='';const b=byId('chatPhotoPreview');if(b)b.innerHTML=''}
async function sendChatPhoto(){
 if(!chatPendingPhoto||!chatThreadId||chatSending)return;
 const caption=(byId('chatPhotoCaption')||{}).value||'';
 if(caption.trim()&&chatAbusiveHit(caption)){cancelChatPhoto();await reportChatAbuse();return}
 chatSending=true;
 try{
  const enc=await encryptForPeer(chatThreadId,{text:caption.trim(),image:chatPendingPhoto});
  const d=await api({action:'chatSend',to:chatThreadId,kind:'photo',enc:enc.enc,iv:enc.iv,eph:enc.eph,wk:enc.wk,wkIv:enc.wkIv,wkSelf:enc.wkSelf,wkSelfIv:enc.wkSelfIv});
  if(d.state)S=d.state;
  cancelChatPhoto();
  if(d.messages){chatMsgs=d.messages;await decryptChatMsgs(chatThreadId,chatMsgs)}
  paintChatMsgs(true);renderChatList();
  toastMsg('Photo sent 🔒');
 }catch(e){toastMsg(e.message,false)}
 chatSending=false;
}
function toggleChatMenu(ev){
 if(ev)ev.stopPropagation();
 const m=byId('chatMenu');if(m)m.hidden=!m.hidden;
}
document.addEventListener('click',()=>{const m=byId('chatMenu');if(m&&!m.hidden)m.hidden=true});
async function chatBlockToggle(id,block){
 const m=S.members.find(x=>x.id===id);const name=m?m.name:'this member';
 if(block&&!confirm('Block '+name+'?\n\nThey will not be able to message you. Old chat will still show. You can unblock anytime.'))return;
 try{
  const d=await api({action:block?'chatBlock':'chatUnblock',id});
  if(d.state)S=d.state;
  toastMsg(block?name+' blocked. They cannot message you now.':name+' unblocked.');
  renderChatList();
  if(chatThreadId===id)openChatThread(id);
  if(window.renderProfile)renderProfile();
 }catch(e){toastMsg(e.message,false)}
}
function closeChatThread(){chatThreadId=null;chatMsgs=[];chatNewFromId=null;chatFirstLoad=true;stopChatPoll();
 const t=byId('chatThread');if(t){t.style.display='none';t.innerHTML=''}
 const w=byId('chatListWrap');if(w)w.style.display='';
 renderChatList()}

// ---- Encrypted chat (Dilip, 2026-12-30; copy corrected 2027-01-01) ----
// Har member ki key usi ke phone par banti hai. Private key phone se
// bahar nahi jati, public key server par rehti hai. Message/photo
// phone par encrypt hota hai — server/Admin sirf band data dekhta hai.
// Phone badalne par purani chat naye phone par nahi khulegi.
const chatAbusiveWords=['fuck','fucking','fucker','motherfucker','bitch','bastard','asshole','dickhead','pussy','cunt','whore','slut','madarchod','behenchod','bhenchod','bhosdike','bhosdi','chutiya','chutiye','gaandu','gandu','randi','harami','chodu','laude','lawde','gaand'];
const chatSqueeze=w=>w.replace(/(.)\1+/g,'$1');
function chatAbusiveHit(text){
 const norm=String(text||'').toLowerCase().replace(/[@4]/g,'a').replace(/0/g,'o')
  .replace(/[1!|]/g,'i').replace(/3/g,'e').replace(/5/g,'s').replace(/7/g,'t').replace(/\$/g,'s').replace(/\*/g,'');
 const tokens=norm.split(/[^a-z]+/).filter(Boolean);
 const forms=new Set();
 for(const tok of tokens){forms.add(tok);forms.add(chatSqueeze(tok))}
 let run='';
 for(const tok of tokens){
  if(tok.length<=2){run+=tok;forms.add(run);forms.add(chatSqueeze(run))}
  else run='';
 }
 const collapsed=tokens.join('');
 for(const w of chatAbusiveWords){
  if(forms.has(w)||forms.has(chatSqueeze(w)))return true;
  if(w.length>=7&&collapsed.includes(w))return true;
 }
 return false;
}
const b64FromBuf=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const bufFromB64=b64=>{const s=atob(b64);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u.buffer};
let chatKeyPair=null,chatKeyFor='',chatKeyBusy=null,chatExtraKeys=[];
const chatSharedCache={};
// Private keys live as NON-EXTRACTABLE CryptoKeys in IndexedDB
// (audit fix, 2027-01-01): page script can use them to decrypt but
// cannot read/export the key material. Legacy extractable JWKs in
// localStorage are migrated once (imported non-extractable, stored,
// read back to verify, then the localStorage copy is deleted).
// If IndexedDB/CryptoKey storage is unavailable (old browser), the
// legacy localStorage path remains as fallback so chats never break.
function chatIdbOpen(){
 return new Promise((resolve,reject)=>{
  if(!window.indexedDB)return reject(new Error('no indexedDB'));
  const rq=indexedDB.open('gymcell-chat-keys',1);
  rq.onupgradeneeded=()=>{rq.result.createObjectStore('keys')};
  rq.onsuccess=()=>resolve(rq.result);
  rq.onerror=()=>reject(rq.error||new Error('indexedDB open failed'));
 });
}
async function chatIdbGet(id){
 const db=await chatIdbOpen();
 return new Promise((resolve,reject)=>{
  const rq=db.transaction('keys').objectStore('keys').get(id);
  rq.onsuccess=()=>resolve(rq.result||null);
  rq.onerror=()=>reject(rq.error);
 });
}
async function chatIdbPut(id,val){
 const db=await chatIdbOpen();
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('keys','readwrite');
  tx.objectStore('keys').put(val,id);
  tx.oncomplete=()=>resolve();
  tx.onerror=()=>reject(tx.error);
  tx.onabort=()=>reject(tx.error||new Error('indexedDB write aborted'));
 });
 const back=await chatIdbGet(id);
 if(!back||!back.priv||!back.pubJwk||back.pubJwk.x!==val.pubJwk.x)
  throw new Error('indexedDB key verify failed');
 return back;
}
const chatImportPriv=jwk=>crypto.subtle.importKey('jwk',jwk,
 {name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
async function ensureChatKey(){
 if(!me()||!window.crypto||!crypto.subtle)return null;
 if(chatKeyPair&&chatKeyFor===S.me.id)return chatKeyPair;
 if(chatKeyBusy)return chatKeyBusy;
 chatKeyBusy=(async()=>{
  const myId=S.me.id;
  const storeKey='gymcell-chat-key-'+myId,exKey='gymcell-chat-extra-'+myId;
  let record=null;try{record=await chatIdbGet(myId)}catch(e){}
  let legacy=null,legacyExtras=[];
  try{legacy=JSON.parse(localStorage.getItem(storeKey)||'null')}catch(e){}
  try{legacyExtras=JSON.parse(localStorage.getItem(exKey)||'[]')}catch(e){}
  // Sealed pre-key claim: kisi ne key banne se pehle message bheja ho
  // to uski private key server se le lo, server se delete ho jati hai.
  let claim=null;
  try{const c=await api({action:'chatKeyClaim'});if(c&&c.priv&&c.pub)claim=c}catch(e){}
  const extras=[],seenPub=new Set();
  const addExtra=async(privOrJwk,pubJwk)=>{
   if(!pubJwk||!pubJwk.x||seenPub.has(pubJwk.x))return;
   seenPub.add(pubJwk.x);
   try{extras.push({priv:privOrJwk&&privOrJwk.type==='private'?privOrJwk:await chatImportPriv(privOrJwk),pubJwk})}catch(e){}
  };
  let main=null;
  if(record&&record.priv&&record.pubJwk)main={priv:record.priv,pubJwk:record.pubJwk};
  else if(legacy&&legacy.priv&&legacy.pub)
   main={priv:await chatImportPriv(legacy.priv),pubJwk:legacy.pub};
  if(main)seenPub.add(main.pubJwk.x);
  for(const x of (record&&record.extras)||[])await addExtra(x.priv,x.pubJwk);
  for(const x of legacyExtras)await addExtra(x.priv,x.pub);
  let claimIsMain=false,claimIsExtra=false;
  if(claim){
   if(main&&(main.pubJwk.x!==claim.pub.x||main.pubJwk.y!==claim.pub.y)){
    await addExtra(claim.priv,claim.pub);claimIsExtra=true;
   }else if(!main){
    main={priv:await chatImportPriv(claim.priv),pubJwk:claim.pub};
    seenPub.add(main.pubJwk.x);claimIsMain=true;
   }
  }
  if(!main){
   const kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
   const pub=await crypto.subtle.exportKey('jwk',kp.publicKey);
   main={priv:kp.privateKey,pubJwk:{kty:'EC',crv:'P-256',x:pub.x,y:pub.y}};
   try{
    await chatIdbPut(myId,{priv:main.priv,pubJwk:main.pubJwk,extras});
   }catch(e){
    // No IndexedDB CryptoKey storage: fall back to an extractable
    // key in localStorage (legacy behaviour) rather than losing chat.
    const kp2=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);
    const priv=await crypto.subtle.exportKey('jwk',kp2.privateKey);
    const pub2=await crypto.subtle.exportKey('jwk',kp2.publicKey);
    main={priv:kp2.privateKey,pubJwk:{kty:'EC',crv:'P-256',x:pub2.x,y:pub2.y}};
    try{localStorage.setItem(storeKey,JSON.stringify({priv,pub:main.pubJwk}))}catch(e2){}
   }
  }else{
   try{
    await chatIdbPut(myId,{priv:main.priv,pubJwk:main.pubJwk,extras});
    // Verified in IndexedDB: drop the extractable localStorage copies.
    try{localStorage.removeItem(storeKey);localStorage.removeItem(exKey)}catch(e){}
   }catch(e){
    // Keep legacy copies; persist a freshly claimed key there so the
    // sealed first message is not lost on this browser.
    try{
     if(claimIsMain)localStorage.setItem(storeKey,JSON.stringify({priv:claim.priv,pub:claim.pub}));
     else if(claimIsExtra){
      const ex=legacyExtras.filter(x=>!(x.pub&&x.pub.x===claim.pub.x));
      ex.push({priv:claim.priv,pub:claim.pub});
      localStorage.setItem(exKey,JSON.stringify(ex.slice(-5)));
     }
    }catch(e2){}
   }
  }
  chatExtraKeys=extras;
  chatKeyPair=main;chatKeyFor=myId;
  const mine=S.me.chatPubKey;
  if(!mine||mine.x!==main.pubJwk.x||mine.y!==main.pubJwk.y){
   try{await api({action:'chatKeySet',pubKey:main.pubJwk});S.me.chatPubKey=main.pubJwk}catch(e){}
  }
  return chatKeyPair;
 })();
 try{return await chatKeyBusy}finally{chatKeyBusy=null}
}
async function chatSharedKey(peerId){
 const peer=S.members.find(m=>m.id===peerId);
 if(!peer||!peer.chatPubKey)throw new Error('Chat is getting ready. Please try again in a moment.');
 const fp=peerId+':'+peer.chatPubKey.x;
 if(chatSharedCache[fp])return chatSharedCache[fp];
 const mine=await ensureChatKey();
 if(!mine)throw new Error('Encrypted chat is not supported in this browser. Please open GYM CELL in Safari or Chrome.');
 const peerPub=await crypto.subtle.importKey('jwk',peer.chatPubKey,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const key=await crypto.subtle.deriveKey({name:'ECDH',public:peerPub},mine.priv,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 chatSharedCache[fp]=key;
 return key;
}
async function deriveAes(priv,pubJwk){
 const pub=await crypto.subtle.importKey('jwk',pubJwk,{name:'ECDH',namedCurve:'P-256'},false,[]);
 return crypto.subtle.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptForPeer(peerId,payload){
 const peer=S.members.find(m=>m.id===peerId);
 if(peer&&peer.chatPubKey){
  const key=await chatSharedKey(peerId);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(payload)));
  return {enc:b64FromBuf(ct),iv:b64FromBuf(iv.buffer)};
 }
 // Dusre member ki key abhi bani hi nahi (kabhi chat/app nahi khola):
 // server se sealed pre-key lo, message band karke server par rakho.
 // Wo app kholega to key uske phone ko mil jayegi aur message khul
 // jayega. Bhejne wale ko Sent dikhega, error nahi (Dilip, 2026-12-30).
 const mine=await ensureChatKey();
 if(!mine)throw new Error('Encrypted chat is not supported in this browser. Please open GYM CELL in Safari or Chrome.');
 const pre=await api({action:'chatPreKey',to:peerId});
 if(!pre||!pre.pubKey)throw new Error('Chat is getting ready. Please try again in a moment.');
 if(!pre.sealed&&peer){peer.chatPubKey=pre.pubKey;return encryptForPeer(peerId,payload)}
 const rawKey=crypto.getRandomValues(new Uint8Array(32));
 const aes=await crypto.subtle.importKey('raw',rawKey,{name:'AES-GCM'},false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(JSON.stringify(payload)));
 const ephPair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);
 const ephPub=await crypto.subtle.exportKey('jwk',ephPair.publicKey);
 const wrapWith=async aesKey=>{
  const wiv=crypto.getRandomValues(new Uint8Array(12));
  const wk=await crypto.subtle.encrypt({name:'AES-GCM',iv:wiv},aesKey,rawKey);
  return {wk:b64FromBuf(wk),wkIv:b64FromBuf(wiv.buffer)};
 };
 const forPeer=await wrapWith(await deriveAes(ephPair.privateKey,pre.pubKey));
 const forSelf=await wrapWith(await deriveAes(mine.priv,mine.pubJwk));
 return {enc:b64FromBuf(ct),iv:b64FromBuf(iv.buffer),
  eph:{kty:'EC',crv:'P-256',x:ephPub.x,y:ephPub.y},
  wk:forPeer.wk,wkIv:forPeer.wkIv,wkSelf:forSelf.wk,wkSelfIv:forSelf.wkIv};
}
async function decryptSealed(m){
 const mine=await ensureChatKey();if(!mine)return null;
 const privs=[mine,...chatExtraKeys];
 try{
  const extras=JSON.parse(localStorage.getItem('gymcell-chat-extra-'+S.me.id)||'[]');
  for(const x of extras)if(!privs.some(p=>p.pubJwk&&x.pub&&p.pubJwk.x===x.pub.x))
   privs.push({priv:await chatImportPriv(x.priv),pubJwk:x.pub});
 }catch(e){}
 const tries=[];
 for(const p of privs)if(m.eph&&m.wk)tries.push([p.priv,m.eph,m.wk,m.wkIv]);
 if(m.wkSelf)tries.push([mine.priv,mine.pubJwk,m.wkSelf,m.wkSelfIv]);
 for(const [priv,pub,wk,wkIv] of tries){
  try{
   const wrapKey=await deriveAes(priv,pub);
   const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(bufFromB64(wkIv))},wrapKey,bufFromB64(wk));
   const aes=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);
   const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(bufFromB64(m.iv))},aes,bufFromB64(m.enc));
   return JSON.parse(new TextDecoder().decode(pt));
  }catch(e){}
 }
 return null;
}
async function decryptChatMsgs(peerId,msgs){
 for(const m of msgs){
  if(chatDecCache[m.id])continue;
  if(!m.enc){chatDecCache[m.id]={text:m.text||''};continue}
  try{
   if(m.eph){const d=await decryptSealed(m);if(d){chatDecCache[m.id]=d;continue}}
   const key=await chatSharedKey(peerId);
   const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(bufFromB64(m.iv))},key,bufFromB64(m.enc));
   chatDecCache[m.id]=JSON.parse(new TextDecoder().decode(pt));
  }catch(e){/* purani key / dusra phone — band rahega */}
 }
}
function chatPreviewText(peerId,info){
 if(!info.lastEnc)return '';
 const ck=peerId+':'+info.lastAt;
 if(chatPreviewCache[ck])return chatPreviewCache[ck];
 decryptChatMsgs(peerId,[{id:'preview-'+ck,enc:info.lastEnc,iv:info.lastIv,eph:info.lastEph,wk:info.lastWk,wkIv:info.lastWkIv,wkSelf:info.lastWkSelf,wkSelfIv:info.lastWkSelfIv}]).then(()=>{
  const d=chatDecCache['preview-'+ck];
  if(d&&d.text){chatPreviewCache[ck]=d.text;renderChatList()}
 }).catch(()=>{});
 return 'Encrypted message';
}
// ---- Member chat notifications (push, app band ho tab bhi) ----
const urlB64ToUint8Chat=s=>{const pad='='.repeat((4-s.length%4)%4);const b=(s+pad).replace(/-/g,'+').replace(/_/g,'/');
 const raw=atob(b);const out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out};
// Single active session: purana device logout ho to chat ki memory wali
// private state saaf (key phone par rehti hai, server chat delete nahi).
function clearChatSessionState(){
 // Decrypted text/photos, previews and shared keys are wiped from
 // memory on logout/session-revoke. The private key itself stays on
 // this phone (non-extractable, in IndexedDB) so the same member
 // logging back in here can still open old messages; another member
 // on this phone gets only their own key and cannot read them.
 chatKeyPair=null;chatKeyFor='';chatExtraKeys=[];chatMsgs=[];
 chatNewFromId=null;chatRequestState='';chatPendingPhoto='';chatFirstLoad=true;
 for(const k of Object.keys(chatDecCache))delete chatDecCache[k];
 for(const k of Object.keys(chatPreviewCache))delete chatPreviewCache[k];
 for(const k of Object.keys(chatSharedCache))delete chatSharedCache[k];
 const pv=byId('chatPhotoPreview');if(pv)pv.innerHTML='';
 stopChatPoll();updateChatBadge();
}
// Login ke baad is device ki push subscription chup-chaap dobara register:
// server login par purani subscriptions hata deta hai, taki chat/feedback
// alert sirf abhi wale (live session) phone par aayein.
let pushResyncBusy=false;
async function resyncMemberPush(){
 if(pushResyncBusy||!me())return;
 pushResyncBusy=true;
 try{
  if(!('Notification' in window)||Notification.permission!=='granted')return;
  const sub=await memberPushSub();
  if(sub)await api({action:'memberPushSubscribe',subscription:sub.toJSON()});
 }catch(e){}finally{pushResyncBusy=false}
}
async function memberPushSub(){
 try{
  if(!('serviceWorker' in navigator)||!('PushManager' in window))return null;
  const reg=await navigator.serviceWorker.ready;
  return await reg.pushManager.getSubscription();
 }catch(e){return null}
}
async function refreshChatNotifCard(){
 const box=byId('chatNotifCard');if(!box||!me())return;
 // Bada box hide (Dilip, 2026-12-30): sirf ek chhoti line, kaam waisa hi.
 const isIphone=/iphone|ipad/i.test(navigator.userAgent);
 const standalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)){
  box.innerHTML='<span>Chat notifications</span><span class="muted">'
   +(isIphone&&!standalone?'Turn on from the Home Screen app':'Not available in this browser')+'</span>';
  return;
 }
 if(Notification.permission==='denied'){
  box.innerHTML='<span>Chat notifications</span><span class="muted">Turned off in phone settings</span>';
  return;
 }
 const sub=await memberPushSub();
 box.innerHTML='<span>Chat notifications <b class="'+(sub?'notif-on':'muted')+'">'+(sub?'On':'Off')+'</b></span>'
  +(sub?'<button class="notif-mini-btn" onclick="disableMemberPush()">Turn off</button>'
       :'<button class="notif-mini-btn" onclick="enableMemberPush()">Turn on</button>');
}
async function enableMemberPush(){
 try{
  if(!S.me.pushKey)throw new Error('Notifications are not set up on the server yet.');
  const perm=await Notification.requestPermission();
  if(perm!=='granted')throw new Error('Please allow notifications to get chat alerts.');
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64ToUint8Chat(S.me.pushKey)});
  await api({action:'memberPushSubscribe',subscription:sub.toJSON()});
  toastMsg('Chat notifications on. New messages will alert you even when the app is closed.');
 }catch(e){toastMsg(e.message,false)}
 refreshChatNotifCard();
}
async function disableMemberPush(){
 try{
  const sub=await memberPushSub();
  if(sub){await api({action:'memberPushUnsubscribe',endpoint:sub.endpoint});await sub.unsubscribe()}
  toastMsg('Chat notifications off on this phone.');
 }catch(e){toastMsg(e.message,false)}
 refreshChatNotifCard();
}

// ---- Message Requests (Dilip, 2026-12-30) ----
function paintChatRequestBanner(){
 const box=byId('chatReqBanner');if(!box||!chatThreadId)return;
 const m=S.members.find(x=>x.id===chatThreadId);
 const name=m?m.name:'this member';
 const input=byId('chatMsgInput');
 if(chatRequestState==='incoming'){
  box.innerHTML=`<div class="card chat-req-banner"><b>Message request from ${esc(name)}</b>
   <p class="muted" style="margin:6px 0 10px">Accept karne par chat shuru hogi. Aap seedha Block ya Delete bhi kar sakte hain.</p>
   <div class="row"><button class="btn small green" onclick="chatRequestDecide('accept')">Accept</button>
   <button class="btn small grey" onclick="chatRequestDecide('delete')">Delete</button>
   <button class="btn small" onclick="chatRequestDecide('block')">Block</button></div></div>`;
  if(input){input.disabled=true;input.placeholder='Accept the request to reply'}
 }else if(chatRequestState==='sent'){
  box.innerHTML=`<div class="card chat-req-banner"><b>Request sent</b>
   <p class="muted" style="margin:6px 0 0">${esc(name)} ke accept karne ke baad hi chat shuru hogi. Tab tak aur message nahi bhej sakte.</p></div>`;
  if(input){input.disabled=true;input.placeholder='Request sent — waiting for accept'}
 }else{
  box.innerHTML='';
  if(input&&!S.me.chatBlocked&&!(S.me.blockedIds||[]).includes(chatThreadId)){input.disabled=false;input.placeholder='Message...'}
 }
}
async function chatRequestDecide(decision){
 if(!chatThreadId)return;
 const m=S.members.find(x=>x.id===chatThreadId);
 if(decision==='block'&&!confirm('Block '+(m?m.name:'this member')+'?\n\nThey will not be able to message you.'))return;
 if(decision==='delete'&&!confirm('Delete this message request?'))return;
 try{
  const d=await api({action:'chatRequestDecide',id:chatThreadId,decision});
  if(d.state)S=d.state;
  if(decision==='accept'){chatRequestState='';toastMsg('Request accepted. Chat shuru ho gayi ❤️');
   renderChatList();loadChatThread(true);paintChatRequestBanner()}
  else{toastMsg(decision==='block'?'Blocked. They cannot message you.':'Request deleted.');
   closeChatThread()}
 }catch(e){toastMsg(e.message,false)}
}
