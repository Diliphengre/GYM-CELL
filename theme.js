// Light / Dark theme toggle. Dark default; choice remembered.
(function(){
'use strict';
function current(){return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark'}
function paint(){
 var light=current()==='light';
 var btn=document.getElementById('themeBtn');
 if(btn){
  btn.setAttribute('aria-pressed',light?'true':'false');
  btn.setAttribute('aria-label',light?'Switch to dark mode':'Switch to light mode');
  var label=btn.querySelector('.theme-label');
  if(label)label.textContent=light?'Dark':'Light';
  var sun=btn.querySelector('.theme-sun'),moon=btn.querySelector('.theme-moon');
  if(sun)sun.style.display=light?'none':'';
  if(moon)moon.style.display=light?'':'none';
 }
 var meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.setAttribute('content',light?'#f7f1ec':'#0b090c');
}
window.toggleGymTheme=function(){
 var next=current()==='light'?'dark':'light';
 document.documentElement.setAttribute('data-theme',next);
 try{localStorage.setItem('gymcell-theme',next)}catch(e){}
 paint();
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',paint);
else paint();
})();
