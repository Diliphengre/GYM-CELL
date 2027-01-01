import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const style = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// Android WebView may report prefers-reduced-motion and the native
// splash covers the opening moments, so the app (GymCellApp UA only)
// must keep the splash + header animation, for ~1.6s, while browsers
// keep honouring reduced motion.
test('GymCellApp UA marker is set before the stylesheet loads', () => {
  const marker = index.indexOf("classList.add('gymcell-app')");
  const sheet = index.indexOf('rel="stylesheet" href="style.css');
  assert.ok(marker > -1 && sheet > -1 && marker < sheet);
  assert.match(index, /\/GymCellApp\/i\.test\(navigator\.userAgent\)/);
});

test('splash stays ~1.6s in JS and CSS fallback, tap-to-skip kept', () => {
  assert.match(index, /setTimeout\(hide,1600\)/);
  assert.doesNotMatch(index, /setTimeout\(hide,850\)/);
  assert.match(index, /sp\.addEventListener\('click',hide\)/);
  assert.match(style, /animation:splashOut \.35s ease 1\.6s forwards/);
});

test('reduced-motion exception is scoped to the app splash + header only', () => {
  const block = style.slice(style.indexOf('Android app WebView animation exception'));
  assert.match(block, /@media \(prefers-reduced-motion:reduce\)\{/);
  assert.match(block, /html\.gymcell-app #splash\{display:flex!important/);
  assert.match(block, /html\.gymcell-app #splash \.s-barbell\{animation:barbellLift/);
  assert.match(block, /html\.gymcell-app #splash \.s-title span\{animation:letterIn/);
  assert.match(block, /html\.gymcell-app h1 \.hl\{animation:headWave 2\.9s ease-in-out infinite!important/);
  assert.match(block, /html\.gymcell-app h1 \.lift-letter\{animation:letterLift 2\.3s ease-in-out infinite!important/);
  // No unscoped re-enable leaks into browsers / other animations.
  for (const line of block.split('\n')) {
    if (line.includes('animation:') && line.includes('!important')) {
      assert.ok(line.includes('html.gymcell-app'), line);
    }
  }
  // The general reduced-motion protections are still present.
  assert.match(style, /@media \(prefers-reduced-motion:reduce\)\{#splash\{display:none!important\}\}/);
  assert.match(style, /@media \(prefers-reduced-motion:reduce\)\{h1 \.hl,h1 \.lift-letter\{animation:none!important\}\}/);
});

test('style.css version and service-worker cache stay in sync', () => {
  const inIndex = index.match(/style\.css\?v=(\d+)/);
  const inSw = sw.match(/\/style\.css\?v=(\d+)/);
  assert.ok(inIndex && inSw);
  assert.equal(inIndex[1], inSw[1]);
  assert.match(sw, /const CACHE = 'gym-cell-v\d+';/);
});
