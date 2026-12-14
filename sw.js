// Service worker: lets the app open offline and install on phones.
// Network first (so updates show right away), cache as fallback.
const CACHE = 'homebase-v38';
const ASSETS = [
  './', './index.html', './styles.css', './config.js',
  './js/helpers.js', './js/store-demo.js', './js/store-supabase.js', './js/state.js', './js/shell.js', './js/todo.js', './js/messages.js', './js/settings.js', './js/startup.js', './js/push.js', './js/calendar.js', './js/google-calendar.js', './js/week.js', './js/repeat.js', './js/themes.js', './js/trips.js', './js/calendar-search.js', './js/about.js', './js/widgets.js', './js/hub.js', './js/weather.js', './js/retirement.js', './js/main.js',
  './manifest.webmanifest', './gcal.html', './covers/sage.svg', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // never cache Supabase/Google calls
  e.respondWith(
    // cache: 'no-cache' asks GitHub whether the file changed every time, so updates show right away
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});

// ---------- push notifications ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focused = wins.find((c) => c.focused);
    if (focused) {
      // App is open on screen: just refresh it, no banner.
      focused.postMessage({ type: 'refresh' });
      return;
    }
    await self.registration.showNotification(d.title || 'Home Base', {
      body: d.body || 'New message',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: d.tag || 'chat', // newer messages replace the older banner (task reminders use their own)
      renotify: true,       // but still buzz for each one
      data: { url: d.url || './#messages' },
    });
    // Icon number where supported (Android draws its own badge from the notification).
    if (d.unread && 'setAppBadge' in self.navigator) {
      try { await self.navigator.setAppBadge(d.unread); } catch {}
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './#messages', self.registration.scope);
  target.searchParams.set('from', 'notification'); // tells the app to open this screen, not Home
  const url = target.href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (app) {
      app.postMessage({ type: 'open', hash: target.hash || '#messages' });
      try { await app.focus(); } catch {}
      return;
    }
    await clients.openWindow(url);
  })());
});
