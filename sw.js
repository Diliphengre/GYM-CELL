// GYM CELL service worker — makes the web app installable (PWA) on
// PC Chrome/Edge and Android Chrome.
// Network-first for everything so live updates are always fresh;
// the cache is only an offline fallback. /api/ is NEVER cached.
const CACHE = 'gym-cell-v89';
const CORE = ['/', '/index.html', '/style.css?v=63', '/style2.css?v=65', '/style3.css?v=78', '/exercise3d.css?v=1', '/app.js?v=69', '/admin.js?v=55', '/app2.js?v=72', '/chat.js?v=47', '/trainer.js?v=67', '/i18n.js?v=74', '/exercise3d.js?v=1', '/manifest.json', '/terms.html', '/privacy.html', '/refund.html', '/contact.html',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
  '/trainer-videos/trainer-poster.jpg?v=1', '/trainer-transparent.webp?v=1', '/payment-qr.webp?v=4', '/trainer-poster.png?v=45', '/trainer-hd-0.bin?v=45', '/trainer-hd-1.bin?v=45', '/trainer-hd-2.bin?v=45', '/trainer-hd-3.bin?v=45', '/trainer-hd-4.bin?v=45', '/trainer-hd-5.bin?v=45', '/trainer-hd-6.bin?v=45', '/trainer-hd-7.bin?v=45', '/trainer-hd-8.bin?v=45', '/trainer-hd-9.bin?v=45', '/college-logo.jpg', '/hero.jpg', '/logo.jpg', '/principal.jpg', '/yog.jpg', '/dilip.jpg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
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
  if (/trainer-(hd-\d+\.bin|poster\.png|transparent\.webp|transparent-poster\.png)$|payment-qr\.webp$/.test(url.pathname)) {
    // HD trainer animation chunks: cache-first (version query badalne par naya)
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    })));
    return;
  }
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
