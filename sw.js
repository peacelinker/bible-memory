const cacheName = 'bible-memo-v11';
const root = self.registration.scope;
const css = 'https://cdn.tailwindcss.com/3.4.17';
self.addEventListener('install', event => event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(['./', './q1.js', './manifest.webmanifest'].map(url =>
        new Request(new URL(url, root), { cache: 'reload' })));
    await cache.put(css, await fetch(css, { mode: 'no-cors' }));
    const fonts = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500;700;900&display=swap';
    try { await cache.put(fonts, await fetch(fonts, { mode: 'no-cors' })); } catch { /* System font fallback */ }
    await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
    for (const key of await caches.keys()) {
        if (/^bible-memo-v\d+$/.test(key) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const font = ['fonts.googleapis.com','fonts.gstatic.com','cdn-icons-png.flaticon.com'].includes(url.hostname);
    if (!font && !request.url.startsWith(root) && request.url !== css) return;
    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        const key = [root, root+'index.html'].includes(url.origin+url.pathname) ? root : request;
        const hit = await cache.match(key);
        if (hit) return hit;
        const response = await fetch(request);
        if (font && (response.ok || response.type === 'opaque')) await cache.put(request, response.clone());
        return response;
    })());
});
