const SHELL_CACHE = "hse-v2-shell-v2";
const ASSET_CACHE = "hse-v2-assets-v2";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/images/hse-icon-192.png",
  "/images/hse-icon-512.png",
  "/images/hse-apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch("/");
      if (!response.ok) throw new Error("HSE V2 app shell could not be cached");
      const html = await response.clone().text();
      const shellCache = await caches.open(SHELL_CACHE);
      await shellCache.put("/", response);
      await shellCache.addAll(APP_SHELL.filter((url) => url !== "/"));

      const buildAssets = Array.from(
        html.matchAll(/(?:src|href)=["']([^"']*\/assets\/[^"']+)["']/g),
        (match) => new URL(match[1], self.location.origin).href
      );
      if (buildAssets.length) {
        const assetCache = await caches.open(ASSET_CACHE);
        await assetCache.addAll(buildAssets);
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("hse-v2-") && key !== SHELL_CACHE && key !== ASSET_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() => caches.match("/", { ignoreVary: true }).then((cached) => cached || Response.error()))
    );
    return;
  }

  const isBuildAsset = url.pathname.startsWith("/assets/");
  const isAppImage = url.pathname.startsWith("/images/hse-") ||
    url.pathname === "/images/SPINDO_nobg.png";
  if (!isBuildAsset && !isAppImage) return;
  if (!["script", "style", "font", "image"].includes(request.destination)) return;

  event.respondWith(
    caches.open(ASSET_CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })
  );
});
