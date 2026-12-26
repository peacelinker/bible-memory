const root = self.registration.scope,
  prefix = "cg-" + root,
  name = prefix + version;
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll(
          files.map((f) => new Request(new URL(f, root), { cache: "reload" })),
        ),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if ((k.startsWith(prefix) && k !== name) || /^bible-memo-v\d+$/.test(k))
          await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(root)) return;
  const url = e.request.mode === "navigate" ? root : e.request.url;
  e.respondWith(
    caches
      .open(name)
      .then(async (c) => (await c.match(url)) || fetch(e.request)),
  );
});
