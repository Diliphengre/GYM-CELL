// Premium tap + scroll effects. Passive listeners only: a tap is never
// delayed, blocked or re-routed by an effect.
(function(){
'use strict';
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  document.body.classList.toggle('gc-scrolled',y>24);
 });
}
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('resize',onScroll,{passive:true});
onScroll();
})();
