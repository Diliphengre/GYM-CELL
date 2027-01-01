// GYM CELL service worker — makes the web app installable (PWA) on
// PC Chrome/Edge and Android Chrome.
// Network-first for the app shell so live updates are always fresh;
// the cache is only an offline fallback. /api/ is NEVER cached.
// Heavy trainer animation chunks (trainer-hd-*.bin, ~65 KB each) are
// deliberately NOT precached: they are cached cache-first at runtime
// the first time the trainer actually needs them, so install stays
// light and one missing chunk can never block the whole precache.
const CACHE = 'gym-cell-v90';
const CORE = ['/', '/index.html', '/style.css?v=63', '/style2.css?v=66', '/style3.css?v=78', '/exercise3d.css?v=1', '/app.js?v=70', '/admin.js?v=56', '/app2.js?v=73', '/chat.js?v=48', '/trainer.js?v=68', '/i18n.js?v=75', '/exercise3d.js?v=1', '/manifest.json', '/terms.html', '/privacy.html', '/refund.html', '/contact.html',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
  '/trainer-videos/trainer-poster.jpg?v=1', '/trainer-poster.png?v=45', '/college-logo.jpg', '/hero.jpg', '/logo.jpg', '/principal.jpg', '/yog.jpg', '/dilip.jpg'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Resilient per-URL precache: each URL succeeds or fails on its
    // own (cache.addAll is all-or-nothing — one 404 mid-deploy used
    // to leave the new worker with an empty cache). Failures are
    // logged, never fatal; the fetch handler re-caches on demand.
    const results = await Promise.allSettled(CORE.map(async url => {
      const res = await fetch(url, { cache: 'reload' });
      if (!res || !res.ok) throw new Error(url + ' -> HTTP ' + (res && res.status));
      await cache.put(url, res);
      return url;
    }));
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
      console.warn('[gym-cell sw] precache: ' + (CORE.length - failed.length) + '/' + CORE.length +
        ' cached; failed:', failed.map(r => String((r.reason && r.reason.message) || r.reason)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // CDN etc. untouched
  if (url.pathname.startsWith('/api/')) return;          // live data, never cached
  if (url.pathname.startsWith('/exercise3d-data/')) return; // selected 3D clip only; browser HTTP cache handles it
  // Exercise MP4s use HTTP range requests; let the browser handle them.
  if (url.pathname.startsWith('/trainer-videos/') && url.pathname.endsWith('.mp4')) return;
  if (/trainer-(hd-\d+\.bin|poster\.png|transparent\.webp|transparent-poster\.png)$/.test(url.pathname)) {
    // HD trainer animation chunks: cache-first (version query badalne par naya).
    // Cached at runtime on first use, not precached (see header note).
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    })));
    return;
  }
  // Everything else (shell, JS/CSS, photos, payment QR) is network-first
  // so updates and a changed QR are never served stale; cache is the
  // offline / mid-deploy fallback only.
  event.respondWith(
    // cache:'reload' bypasses the browser HTTP cache so a broken/404
    // image or old page from an earlier moment can never stick.
    fetch(req, { cache: 'reload' })
      .then(async res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
          return res;
        }
        // Server error/404 (e.g. mid-deploy): serve the last good copy
        // of images/pages instead of a broken photo.
        const hit = await caches.match(req, { ignoreSearch: true });
        return hit || res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('/index.html') : Response.error())))
  );
});

// Admin push alerts: new join request / complaint / photo / chat block.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = data.title || 'GYM CELL';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'You have a new update in the Admin Panel.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'gymcell-admin',
    data: { url: data.url || '/#admin' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/#admin';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) { client.navigate(url).catch(() => {}); return client.focus(); }
      }
      return clients.openWindow(url);
    })
  );
});
