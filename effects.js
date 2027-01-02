// Premium tap + scroll effects. Passive listeners only: a tap is never
// delayed, blocked or re-routed by an effect.
(function(){
'use strict';
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
// Progressive blur is a static readability layer, so it is added
// even for reduced motion (CSS keeps it fully visible there).
var progBlur=document.createElement('div');progBlur.className='gc-progressive-blur';
progBlur.setAttribute('aria-hidden','true');
progBlur.innerHTML='<i></i><i></i><i></i><i></i>';
document.body.appendChild(progBlur);
if(reduced)return;
var interactive='button,a,[role="button"],summary,.dash-card,.trainer-card,.chat-row,.member-card,.notice-card,.gallery-card';
function pressTarget(e){
 var t=e.target&&e.target.closest?e.target.closest(interactive):null;
 if(!t||t.disabled||t.getAttribute('aria-disabled')==='true')return null;
 if(t.closest('input,textarea,select'))return null;
 return t;
}
document.addEventListener('pointerdown',function(e){
 var t=pressTarget(e);if(!t)return;
 t.classList.add('gc-pressing');
 var clear=function(){t.classList.remove('gc-pressing');
  document.removeEventListener('pointerup',clear,true);
  document.removeEventListener('pointercancel',clear,true)};
 document.addEventListener('pointerup',clear,true);
 document.addEventListener('pointercancel',clear,true);
 // Ripple only where clipping cannot hide a badge/lens: skip the
 // liquid-glass bottom pill and menu tab bar (glow + scale there).
 if(t.closest('.page-pill,#tabs'))return;
 var r=t.getBoundingClientRect();if(r.width<24||r.height<18)return;
 if(getComputedStyle(t).position==='static')t.classList.add('gc-ripple-host');
 else if(getComputedStyle(t).overflow!=='hidden')t.classList.add('gc-ripple-host');
 var s=document.createElement('span');s.className='gc-ripple';
 var d=Math.max(r.width,r.height)*2.15;
 s.style.width=s.style.height=d+'px';
 s.style.left=((e.clientX||r.left+r.width/2)-r.left)+'px';
 s.style.top=((e.clientY||r.top+r.height/2)-r.top)+'px';
 t.appendChild(s);setTimeout(function(){s.remove()},560);
},{passive:true,capture:true});

// Smooth reveal for cards entering the viewport. Above-the-fold cards
// are left untouched; dynamically rendered cards are armed in batches.
var revealSel='.card,.stat,.dash-card,.trainer-card,.admin-sec,.contact-always,.member-card,.notice-card,.leader-row,.gallery-card,.equipment-card,.maintenance-card';
var io=('IntersectionObserver' in window)?new IntersectionObserver(function(entries){
 entries.forEach(function(en){
  if(en.isIntersecting){var el=en.target;el.classList.add('gc-in');io.unobserve(el);setTimeout(function(){el.classList.remove('gc-reveal','gc-in')},620)}
 });
},{threshold:.06,rootMargin:'0px 0px -4% 0px'}):null;
function arm(root){
 if(!io)return;
 var els=[];
 if(root.nodeType===1&&root.matches&&root.matches(revealSel))els.push(root);
 if(root.querySelectorAll)root.querySelectorAll(revealSel).forEach(function(el){els.push(el)});
 var vh=window.innerHeight||800,count=0;
 els.forEach(function(el){
  if(count>=90||el.dataset.gcReveal||el.closest('.page-pill,#tabs,#splash'))return;
  el.dataset.gcReveal='1';count++;
  var r=el.getBoundingClientRect();
  if(r.top>vh+40&&r.height>0){el.classList.add('gc-reveal');io.observe(el)}
 });
}
function startReveal(){
 arm(document.body);
 var queued=false;
 new MutationObserver(function(muts){
  if(queued)return;queued=true;
  requestAnimationFrame(function(){
   queued=false;
   muts.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1)arm(n)})});
  });
 }).observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startReveal);
else startReveal();

// Subtle parallax glow + scroll progress, rAF-throttled and passive.
var progress=document.createElement('div');progress.className='gc-scroll-progress';
var glow=document.createElement('div');glow.className='gc-scroll-glow';
document.body.appendChild(glow);document.body.appendChild(progress);
var ticking=false;
function onScroll(){
 if(ticking)return;ticking=true;
 requestAnimationFrame(function(){
  ticking=false;
  var y=window.scrollY||0;
  var max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
  progress.style.transform='scaleX('+Math.min(1,y/max)+')';
  document.documentElement.style.setProperty('--gc-hero-y',Math.min(26,y*.045)+'px');
  document.documentElement.style.setProperty('--gc-scroll-glow',Math.min(1,y/700));
  document.documentElement.style.setProperty('--gc-prog-blur',Math.min(1,y/110));
  document.body.classList.toggle('gc-scrolled',y>24);
 });
}
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('resize',onScroll,{passive:true});
onScroll();

// Specular tracking: highlight follows pointer, or phone tilt
// when the browser already allows it. Permission is never
// requested or forced; pointer is the fallback everywhere.
var specX=32,specY=18,specTX=32,specTY=18,specRaf=0;
function specStep(){
 specRaf=0;
 specX+=(specTX-specX)*.16;specY+=(specTY-specY)*.16;
 document.documentElement.style.setProperty('--gc-spec-x',specX.toFixed(1)+'%');
 document.documentElement.style.setProperty('--gc-spec-y',specY.toFixed(1)+'%');
 if(Math.abs(specTX-specX)>.25||Math.abs(specTY-specY)>.25)specRaf=requestAnimationFrame(specStep);
}
function specTo(x,y){
 specTX=Math.max(8,Math.min(92,x));specTY=Math.max(6,Math.min(88,y));
 if(!specRaf)specRaf=requestAnimationFrame(specStep);
}
document.addEventListener('pointermove',function(e){
 if(e.pointerType==='touch')return;
 specTo(e.clientX/Math.max(1,window.innerWidth)*100,
        e.clientY/Math.max(1,window.innerHeight)*100);
},{passive:true});
window.addEventListener('deviceorientation',function(e){
 if(e.gamma==null||e.beta==null)return;
 specTo(50+e.gamma*.85,42+(e.beta-42)*.55);
},{passive:true});

// Origin-aware menus/sheets + toggle squash. The last tapped
// control is remembered; anything that opens right after grows
// out of that exact spot.
var lastTrigger=null;
document.addEventListener('pointerdown',function(e){
 var t=e.target&&e.target.closest?e.target.closest('button,a,[role="button"],summary'):null;
 if(t)lastTrigger=t;
},{passive:true,capture:true});
var menuSel='.pic-menu:not([hidden]),#langMenu:not([hidden]),'+
 '.who-overlay.open .who-sheet,.crop-overlay.open .crop-sheet,'+
 '.coffee-chooser:not([hidden]) .coffee-chooser-sheet,'+
 '.greeting-overlay.open .greeting-sheet';
function originize(el){
 if(!el||el.dataset.gcOriginBusy)return;
 var r=el.getBoundingClientRect();if(r.width<10||r.height<10)return;
 var ox=50,oy=0;
 if(lastTrigger&&document.contains(lastTrigger)){
  var tr=lastTrigger.getBoundingClientRect();
  ox=Math.max(0,Math.min(100,(tr.left+tr.width/2-r.left)/r.width*100));
  oy=Math.max(0,Math.min(100,(tr.top+tr.height/2-r.top)/r.height*100));
 }
 el.style.setProperty('--gc-origin-x',ox+'%');
 el.style.setProperty('--gc-origin-y',oy+'%');
 el.dataset.gcOriginBusy='1';
 el.classList.remove('gc-origin-in');void el.offsetWidth;
 el.classList.add('gc-origin-in');
 setTimeout(function(){el.classList.remove('gc-origin-in');delete el.dataset.gcOriginBusy},380);
}
document.addEventListener('click',function(e){
 var sw=e.target&&e.target.closest?e.target.closest('.join-switch'):null;
 if(sw){sw.classList.remove('gc-squash');void sw.offsetWidth;sw.classList.add('gc-squash');
  setTimeout(function(){sw.classList.remove('gc-squash')},460)}
 requestAnimationFrame(function(){
  document.querySelectorAll(menuSel).forEach(originize);
 });
},true);

// Rubber banding + momentum projection on horizontal rails.
// Past either edge the rail follows at half speed (max 30px)
// and springs back; a flick projects where it will land from
// its release speed and settles on the nearest item.
var railSel='#tabs,.day-chips,.ex3d-chips';
function railOf(t){return t&&t.closest?t.closest(railSel):null}
var drag=null;
function dragStart(rail,x){
 drag={rail:rail,startX:x,lastX:x,lastT:performance.now(),vel:0,
       startScroll:rail.scrollLeft,rubber:0};
 rail.classList.add('gc-rubber');
}
function dragMove(x){
 if(!drag)return;
 var rail=drag.rail,now=performance.now(),dt=Math.max(1,now-drag.lastT);
 drag.vel=(x-drag.lastX)/dt;drag.lastX=x;drag.lastT=now;
 var dx=x-drag.startX,max=rail.scrollWidth-rail.clientWidth;
 var past=0;
 if(max<=2)past=dx;
 else if(drag.startScroll<=1&&dx>0)past=dx;
 else if(drag.startScroll>=max-1&&dx<0)past=dx;
 if(past){
  drag.rubber=Math.max(-30,Math.min(30,past*.42));
  rail.classList.add('gc-rubbering');
  rail.style.translate=drag.rubber+'px 0';
 }else if(drag.rubber){
  drag.rubber=0;rail.style.translate='';
  rail.classList.remove('gc-rubbering');
 }
}
function dragEnd(){
 if(!drag)return;
 var rail=drag.rail,vel=drag.vel,rubber=drag.rubber;drag=null;
 rail.classList.remove('gc-rubbering');
 if(rubber)rail.style.translate='';
 var max=rail.scrollWidth-rail.clientWidth;
 if(max<=2||Math.abs(vel)<.28)return;
 // Projected landing point from flick speed, then nearest item.
 var projected=rail.scrollLeft-vel*210;
 var items=rail.querySelectorAll('button');
 var target=Math.max(0,Math.min(max,projected));
 if(items.length){
  var centre=projected+rail.clientWidth/2,best=null,bestD=1e9;
  items.forEach(function(it){
   var c=it.offsetLeft+it.offsetWidth/2,d=Math.abs(c-centre);
   if(d<bestD){bestD=d;best=it}
  });
  if(best)target=Math.max(0,Math.min(max,
   best.offsetLeft-best.offsetWidth/2-rail.clientWidth/2+best.offsetWidth));
 }
 var from=rail.scrollLeft,start=performance.now(),dur=460;
 (function glide(now){
  var p=Math.min(1,(now-start)/dur),ease=1-Math.pow(1-p,3);
  rail.scrollLeft=from+(target-from)*ease;
  if(p<1&&!drag)requestAnimationFrame(glide);
 })(start);
}
document.addEventListener('pointerdown',function(e){
 var rail=railOf(e.target);if(rail&&e.isPrimary)dragStart(rail,e.clientX);
},{passive:true});
document.addEventListener('pointermove',function(e){
 if(drag&&e.isPrimary)dragMove(e.clientX);
},{passive:true});
document.addEventListener('pointerup',function(){dragEnd()},{passive:true});
document.addEventListener('pointercancel',function(){dragEnd()},{passive:true});
})();
