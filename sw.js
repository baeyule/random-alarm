// Random Alarm service worker: lets the app open without internet.
const CACHE = 'random-alarm-v4';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './icon-monochrome-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // only handle this app's own files; cloud (Supabase) and QR requests go straight to the network
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // network first so updates show up, cache when offline
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

// alarm notification sent by the server at alarm time (works when the app is closed or the screen is off)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '랜덤 알람', {
    body: d.body || '알람 시간이에요. 눌러서 노래를 들어요',
    tag: d.k || 'alarm', renotify: true, requireInteraction: true,
    icon: 'icon-192.png', badge: 'icon-monochrome-512.png',
    vibrate: [800, 300, 800, 300, 800], data: { k: d.k || '' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.postMessage({ type: 'alarm-open' }); return c.focus(); }
    }
    return self.clients.openWindow(self.registration.scope + '?from=alarm');
  }));
});
