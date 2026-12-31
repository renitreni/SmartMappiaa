const CACHE_NAME = 'smartmappia-shell-v2';
// Written by the page (src/boot.jsx) while the app is in Arabic.
const LANG_CACHE = 'smartmappia-lang';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME && key !== LANG_CACHE).map((key) => caches.delete(key)))
      ),
      self.clients.claim(),
    ])
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match('/'))
  );
});

// The server writes alerts in English. Same rule as trServer() in
// src/lib/i18n.js: exact text first, then the texts that have {values}.
async function arabic(data) {
  const saved = await caches.match('/ar.json', { cacheName: LANG_CACHE });
  if (!saved) return null;
  const messages = await saved.json();
  const translate = (text) => {
    if (!text || messages[text]) return messages[text] || text;
    for (const key of Object.keys(messages)) {
      if (!key.includes('{') || key.replace(/\{\w+\}/g, '').length < 8) continue;
      const parts = key.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const match = new RegExp(`^${parts.join('(.+?)')}$`).exec(text);
      if (!match) continue;
      const names = key.match(/\{\w+\}/g);
      return names.reduce((out, name, i) => out.replace(name, () => match[i + 1]), messages[key]);
    }
    return text;
  };
  return { title: translate(data.title), body: translate(data.body || 'Open Smart Mappia to view the update.') };
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch {
    data = { title: 'Smart Mappia', body: event.data?.text() || 'You have a new update.' };
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windows) => {
        const visible = windows.filter((client) => client.visibilityState === 'visible');
        if (visible.length > 0) {
          visible.forEach((client) =>
            client.postMessage({ type: 'SMARTMAPPIA_NOTIFICATION', payload: data })
          );
          return undefined;
        }
        const ar = await arabic(data).catch(() => null);
        return self.registration.showNotification(ar?.title || data.title || 'Smart Mappia', {
          ...(ar ? { lang: 'ar', dir: 'rtl' } : {}),
          body: ar?.body || data.body || 'Open Smart Mappia to view the update.',
          icon: '/favicon.png',
          badge: '/favicon.png',
          tag: data.tag || `smartmappia-${Date.now()}`,
          renotify: true,
          data: { url: data.url || '/notifications' },
        });
      })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const requested = new URL(event.notification.data?.url || '/notifications', self.location.origin);
      const targetUrl = requested.origin === self.location.origin ? requested.href : `${self.location.origin}/notifications`;
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        existing.navigate(targetUrl);
        return;
      }
      await self.clients.openWindow(targetUrl);
    })()
  );
});
