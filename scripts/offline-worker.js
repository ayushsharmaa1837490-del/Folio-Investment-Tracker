// CACHE and ASSETS are injected by the build. Only public, static files are allowed.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          ASSETS.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("folio-shell-") && key !== CACHE)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (
    request.mode === "navigate" &&
    ["/", "/index.html"].includes(url.pathname)
  ) {
    event.respondWith(
      fetch(request).catch(async () => {
        if (url.searchParams.get("demo") !== "1")
          return Response.redirect(new URL("/?demo=1", url.origin));
        return (await caches.open(CACHE)).match("/index.html");
      }),
    );
  } else if (
    ASSETS.includes(url.pathname) &&
    url.pathname !== "/index.html" &&
    !url.search
  ) {
    event.respondWith(
      caches
        .open(CACHE)
        .then(async (cache) => (await cache.match(request)) || fetch(request)),
    );
  }
});
