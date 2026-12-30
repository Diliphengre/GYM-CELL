// GYM CELL live 1-to-1 chat (split from app.js for deploy size, 2026-12-30)
// Chat — live 1-to-1 (Dilip, 2026-12-30). No group chat, no mobile
// numbers, admin never sees messages. Unread badge on the Chat icon.
const chatInitial=name=>{const t=String(name||'?').trim();return esc((t[0]||'?').toUpperCase())};
const chatSub=m=>(m.batch?'Batch '+esc(m.batch):'No batch')+' • '+esc(m.shift)+' shift';
let chatMsgs=[],chatPollTimer=null,chatSending=false;
const chatPeerInfo=id=>((S.chat&&S.chat.peers)||{})[id]||{unread:0,lastText:'',lastAt:''};
function updateChatBadge(){
 const b=$('chatBadge');if(!b)return;
 const n=me()&&S.chat?S.chat.unread||0:0;
 b.textContent=n>99?'99+':n;b.style.display=n?'':'none';
}
const chatTime=t=>t?new Date(t).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'';
function renderChatList(){
 updateChatBadge();
 const box=$('chatList');if(!box||!S)return;
 const q=($('chatSearch').value||'').trim().toLowerCase();
 const list=S.members.filter(m=>(!me()||m.id!==S.me.id)&&(!q||m.name.toLowerCase().includes(q)))
  .sort((a,b)=>{
   const la=chatPeerInfo(a.id).lastAt||'',lb=chatPeerInfo(b.id).lastAt||'';
   return lb.localeCompare(la)||a.name.localeCompare(b.name)});
 box.innerHTML=list.length?list.map(m=>{
  const info=chatPeerInfo(m.id);
  const preview=info.lastText?(info.lastFrom===S.me.id?'You: ':'')+info.lastText
   :chatSub(m)+(streakOfMember(m.id)?' • '+streakOfMember(m.id)+' 🔥':'');
  return `<button class="chat-row" onclick="openChatThread('${esc(m.id)}')">
 ${avatarHtml(m,'chat-ava')}
 <span class="chat-row-main"><b>${esc(m.name)}</b><span class="${info.unread?'chat-preview-unread':''}">${esc(preview)}</span></span>
 ${info.lastAt?`<span class="chat-row-side"><span class="chat-row-time">${chatTime(info.lastAt)}</span>${info.unread?`<span class="chat-unread">${info.unread>99?'99+':info.unread}</span>`:''}</span>`:'<span class="chev">›</span>'}
 </button>`}).join('')
 :(S.members.length?'<p class="muted">No other student found with this name.</p>'
  :'<p class="muted">No students have joined yet. The student list will appear here once members join.</p>');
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
  const tick=mine?`<span class="chat-tick ${m.readAt?'read':''}">${m.readAt?'✓✓':'✓'}</span>`:'';
  return head+`<div class="bubble ${mine?'right':'left'} chat-msg">${esc(m.text)}<span class="chat-msg-time">${chatTime(m.at)}${tick}</span></div>`;
 }).join('');
}
function paintChatMsgs(scroll=true){
 const box=$('chatMsgs');if(!box)return;
 const nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<140;
 box.innerHTML=chatBubblesHtml();
 if(scroll||nearBottom)box.scrollTop=box.scrollHeight;
}
async function loadChatThread(scroll=true){
 if(!chatThreadId)return;
 try{
  const d=await api({action:'chatThread',with:chatThreadId});
  const changed=JSON.stringify(d.messages)!==JSON.stringify(chatMsgs);
  chatMsgs=d.messages||[];
  if(S&&d.chat)S.chat=d.chat;
  updateChatBadge();
  if(changed)paintChatMsgs(scroll);
 }catch(e){/* next poll retries */}
}
function startChatPoll(){
 stopChatPoll();
 chatPollTimer=setInterval(()=>{
  if(!chatThreadId||document.hidden)return;
  if(!$('chat')||!$('chat').classList.contains('on'))return;
  loadChatThread(false);
 },4000);
}
function stopChatPoll(){if(chatPollTimer){clearInterval(chatPollTimer);chatPollTimer=null}}
function openChatThread(id){
 const m=S.members.find(x=>x.id===id);if(!m)return;
 chatThreadId=id;chatMsgs=[];
 $('chatListWrap').style.display='none';
 const t=$('chatThread');t.style.display='';
 const blocked=me()&&S.me.chatBlocked;
 t.innerHTML=`<div class="thread-head">
 <button class="back-btn" onclick="closeChatThread()" aria-label="Back to student list">←</button>
 ${avatarHtml(m,'chat-ava small')}
 <div class="th-main"><b>${esc(m.name)}</b><span>${chatSub(m)}</span></div></div>
 <div id="chatWarn"></div>
 <div id="chatMsgs" class="chat-msgs"><p class="muted" style="text-align:center">Loading messages…</p></div>
 <div class="chat-input-row" style="opacity:1"><input id="chatMsgInput" placeholder="Message..." maxlength="500"
  ${blocked?'disabled':''} onkeydown="if(event.key==='Enter')sendChatMsg()">
 <button class="chat-send" aria-label="Send" ${blocked?'disabled':''} onclick="sendChatMsg()">➤</button></div>
 ${blocked?'<p class="muted" style="color:#ffb3ba;font-weight:800">Your chat is blocked. Please contact IC Gym Cell.</p>':''}`;
 if(window.loadProfilePics)loadProfilePics();
 loadChatThread(true);
 startChatPoll();
}
async function sendChatMsg(){
 const input=$('chatMsgInput');if(!input||chatSending)return;
 const text=input.value.trim();if(!text||!chatThreadId)return;
 chatSending=true;
 try{
  const d=await api({action:'chatSend',to:chatThreadId,text});
  if(d.state)S=d.state;
  if(d.warned||d.blocked){
   const warn=$('chatWarn');
   if(warn)warn.innerHTML='<div class="card" style="border-color:rgba(255,90,90,.7);font-weight:800">'+esc(d.message)+'</div>';
   show(d.message,false);
   input.value='';
   if(d.blocked){const id=chatThreadId;openChatThread(id);
    const w2=$('chatWarn');if(w2)w2.innerHTML='<div class="card" style="border-color:rgba(255,90,90,.7);font-weight:800">'+esc(d.message)+'</div>'}
  }else{
   input.value='';
   if(d.messages)chatMsgs=d.messages;
   paintChatMsgs(true);
   renderChatList();
   const inp=$('chatMsgInput');if(inp)inp.focus();
  }
 }catch(e){show(e.message,false)}
 chatSending=false;
}
function closeChatThread(){chatThreadId=null;chatMsgs=[];stopChatPoll();
 const t=$('chatThread');if(t){t.style.display='none';t.innerHTML=''}
 const w=$('chatListWrap');if(w)w.style.display='';
 renderChatList()}
