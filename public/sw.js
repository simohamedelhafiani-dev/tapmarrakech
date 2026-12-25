const CACHE = 'kelyani-shell-v19';
const APP_SHELL = ['/', '/index.html', '/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      )
    )
  ).then(async () => {
    await self.clients.claim();
    // Reload already-open installed PWAs after the new worker takes control.
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(
      clients.map((client) => client.navigate(client.url).catch(() => undefined))
    );
  });
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text?.() || '' };
  }

  const title = payload.title || 'KELYANI';
  const options = {
    body: payload.body || 'Vous avez une nouvelle notification.',
    icon: payload.icon || '/icon-192.png',
    badge: payload.badge || '/kelyani-emblem-chocolat.png',
    tag: payload.tag || 'kelyani-loyalty-notification',
    renotify: Boolean(payload.renotify ?? true),
    data: payload.data || { url: '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requestedPath = event.notification.data?.url || '/';
  const safePath = requestedPath === '/dashboard/whatsapp/assistant' || typeof requestedPath === 'string' &&
    /^\/loyalty(?:\/[A-Za-z0-9_-]+)?(?:\?promotion=[A-Za-z0-9_-]+)?$/.test(requestedPath)
      ? requestedPath
      : '/';
  const targetUrl = new URL(safePath, self.location.origin).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Always fetch HTML/app navigation fresh so installed loyalty cards receive
  // new React bundles and UI changes without requiring a reinstall.
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Vite file names change with their content, so a cached copy is never outdated:
  // download each one once.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        // A missing file is answered with index.html: never keep that.
        if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
          cache.put(event.request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Never serve JavaScript/CSS from the old PWA cache. Vite assets are hashed,
  // so fetching them from the network is safe and guarantees new UI code.
  const isAppAsset = url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css');

  if (isAppAsset) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => response)
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() =>
        caches.match(event.request).then(
          (cached) => cached || caches.match('/index.html')
        )
      )
  );
});
