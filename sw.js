// GYM CELL service worker — makes the web app installable (PWA) on
// PC Chrome/Edge and Android Chrome.
// Network-first for the app shell so live updates are always fresh;
// the cache is only an offline fallback. /api/ is NEVER cached.
// Heavy trainer animation chunks (trainer-hd-*.bin, ~65 KB each) are
// deliberately NOT precached: they are cached cache-first at runtime
// the first time the trainer actually needs them, so install stays
// light and one missing chunk can never block the whole precache.
const CACHE = 'gym-cell-v128';
const CORE = ['/', '/index.html', '/style.css?v=70', '/style2.css?v=67', '/style3.css?v=88', '/exercise3d.css?v=3', '/effects.css?v=1', '/theme.css?v=6', '/app.js?v=80', '/admin.js?v=62', '/app2.js?v=88', '/chat.js?v=52', '/trainer.js?v=71', '/i18n.js?v=84', '/exercise3d.js?v=3', '/effects.js?v=1', '/theme.js?v=1', '/manifest.json', '/icon-192.png', '/college-logo.jpg', '/hero.jpg', '/logo.jpg', '/dilip-signature.webp?v=1'];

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
  // Versioned JS/CSS and static images: cache-first + background
  // revalidate. A version bump is a new URL, so updates stay fresh
  // while repeat opens/taps never wait on the network.
  const versioned = url.searchParams.has('v') && /\.(?:js|css|png|jpg|jpeg|webp)$/.test(url.pathname);
  const staticImage = /\.(?:png|jpg|jpeg|webp|svg)$/.test(url.pathname);
  if (versioned || staticImage) {
    event.respondWith(caches.match(req).then(hit => {
      const refresh = fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => hit || Response.error());
      return hit || refresh;
    }));
    return;
  }
  // HTML/pages stay network-first so a new release is picked up at once.
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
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
