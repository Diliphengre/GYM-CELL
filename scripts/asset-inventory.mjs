#!/usr/bin/env node
// Asset inventory: which local files the app references, whether they
// exist on disk, and every binary asset with its size.
//
// Why: deploys must ship the FULL source tree. A text-only snapshot
// (e.g. pushing file contents through an API that cannot carry
// binaries) silently drops images/videos/.bin chunks and the live
// app breaks. Run `npm run assets` before any deploy/push and make
// sure every binary listed here is included.
//
// Exit code 1 if a referenced asset is missing and is not served by
// a vercel.json rewrite.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['index.html', 'terms.html', 'privacy.html', 'refund.html', 'contact.html',
  'legal.html', 'app.js', 'app2.js', 'admin.js', 'chat.js', 'trainer.js', 'i18n.js',
  'exercise3d.js', 'style.css', 'style2.css', 'style3.css', 'exercise3d.css',
  'sw.js', 'manifest.json', 'README.md'];
// Only match asset paths that start at a quote/paren/= /space boundary,
// so code fragments like `r.json()` or `el.html` are not false positives.
// Extension order matters: json/html before js, else manifest.json
// would truncate to manifest.js.
const ASSET_RE = /(?<=["'(=/])[A-Za-z0-9_./-]+\.(?:json|html|png|jpe?g|webp|gif|svg|mp4|bin|ico|css|txt|js)(?:\?v=\d+)?/g;
// Save-as download names (a.download = 'gym-cell-poster.jpg'), not URLs.
const DOWNLOAD_NAME_RE = /^gym-cell-[a-z-]+\.(?:jpg|webp|png)$/;

// Paths served by a rewrite to an /api function, not by a local file.
const rewriteBacked = new Set();
try {
  const cfg = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
  for (const r of cfg.rewrites || []) {
    if (String(r.destination).startsWith('/api/')) rewriteBacked.add(r.source.replace(/^\//, ''));
  }
} catch { /* vercel.json unreadable: treat nothing as rewrite-backed */ }

const referenced = new Map(); // path -> Set of referencing files
for (const file of SCAN) {
  const full = join(root, file);
  if (!existsSync(full)) continue;
  const text = readFileSync(full, 'utf8');
  for (const match of text.matchAll(ASSET_RE)) {
    let p = match[0].split('?')[0].replace(/^\.?\//, '');
    if (p.includes('://') || p.startsWith('api/') || p === file) continue;
    if (DOWNLOAD_NAME_RE.test(p)) continue;
    // Real asset names here have exactly one dot; `event.data.json`
    // and `r.json` are method calls, not files.
    if ((p.split('/').pop().match(/\./g) || []).length !== 1) continue;
    // Skip fragments of longer identifiers / template pieces.
    if (!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(p)) continue;
    if (!referenced.has(p)) referenced.set(p, new Set());
    referenced.get(p).add(file);
  }
}

let missing = 0;
console.log('Referenced local assets:');
for (const [p, from] of [...referenced].sort()) {
  const onDisk = existsSync(join(root, p));
  const viaRewrite = rewriteBacked.has(p);
  // Comment references like `api/state.js` scan as `state.js`.
  const apiModule = !onDisk && p.endsWith('.js') && existsSync(join(root, 'api', p));
  const status = onDisk ? 'ok' : viaRewrite ? 'rewrite -> /api (no local file needed)'
    : apiModule ? 'ok (api/ module)' : 'MISSING';
  if (!onDisk && !viaRewrite && !apiModule) missing++;
  console.log(`  ${status.padEnd(38)} ${p}  (from ${[...from].join(', ')})`);
}

const BINARY_RE = /\.(?:png|jpe?g|webp|gif|mp4|bin|ico|apk|ipa)$/i;
const binaries = [];
(function walk(dir, rel) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.vercel') continue;
    const r = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) walk(join(dir, entry.name), r);
    else if (BINARY_RE.test(entry.name)) binaries.push([r, statSync(join(dir, entry.name)).size]);
  }
})(root, '');

const total = binaries.reduce((s, [, n]) => s + n, 0);
console.log(`\nBinary assets (${binaries.length} files, ${(total / 1024).toFixed(0)} KB total) — ` +
  'ALL must be in the deploy/push; a text-only snapshot drops these:');
for (const [p, n] of binaries.sort()) console.log(`  ${String(n).padStart(8)}  ${p}`);

if (missing) {
  console.error(`\nFAIL: ${missing} referenced asset(s) missing with no rewrite covering them.`);
  process.exit(1);
}
console.log('\nOK: every referenced asset exists locally or is rewrite-backed.');
