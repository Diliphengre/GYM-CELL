import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const app2 = readFileSync(new URL('../app2.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('early Admin/login/nav taps are queued before defer scripts load', () => {
  assert.match(index, /window\.__gymQueue=q/);
  assert.match(index, /stub\('openAdmin'/);
  assert.match(index, /stub\('doLogin'/);
  assert.match(index, /closest\('#tabs button'\)/);
  assert.match(app2, /window\.__gymCoreReady=true/);
  assert.match(app2, /drainGymQueue/);
});

test('Admin PIN screen opens before render work and render errors cannot kill navigation', () => {
  const openAdmin = app2.slice(app2.indexOf('function openAdmin()'), app2.indexOf('function goBack()'));
  assert.ok(openAdmin.indexOf("showSection('admin')") < openAdmin.indexOf('refreshWebauthnButton'));
  assert.match(app2, /requestAnimationFrame\(\(\)=>\{[\s\S]*renderSectionNow/);
  assert.match(app2, /catch\(e\)\{console\.error\('section render'/);
});

test('member login Enter, busy reset and Android token persistence', () => {
  assert.match(app, /e\.target\.id==='lPin'[\s\S]*doLogin\(\)/);
  assert.match(app, /finally\{busyLogin=false/);
  assert.match(app, /IS_GYMCELL_APP&&authToken/);
  assert.doesNotMatch(app, /authToken=''\}catch\(e\)\{\} \/\/ HttpOnly/);
});

test('app/app2 versions stay in sync with service worker', () => {
  for (const file of ['app.js', 'app2.js']) {
    const inIndex = index.match(new RegExp(file.replace('.', '\\.') + '\\?v=(\\d+)'));
    const inSw = sw.match(new RegExp('/' + file.replace('.', '\\.') + '\\?v=(\\d+)'));
    assert.ok(inIndex && inSw, file);
    assert.equal(inIndex[1], inSw[1], file);
  }
});
test('menu tabs only on menu page', () => {
  const css = readFileSync(new URL('../style3.css', import.meta.url), 'utf8');
  assert.match(css, /body:not\(\.page-menu\) #tabs\{display:none!important\}/);
  assert.match(app2, /MENU_SECTIONS\.includes\(id\)\?'page-menu':id==='profile'\?'page-profile':'page-section'/);
});
test('Admin Panel accordion: one section open, return collapses all', () => {
  const admin = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');
  assert.match(admin, /const adminSecOpen=new Set\(\);/);
  assert.match(admin, /function collapseAdminSections\(\)/);
  assert.match(admin, /adminSummaryClick\(event,this\)/);
  assert.match(admin, /querySelectorAll\('#adminBox details\.admin-sec\[open\]'\)/);
  assert.match(app2, /wasAdmin&&id!=='admin'\)\|\|id==='admin'/);
  assert.match(app2, /collapseAdminSections\(\)/);
});
