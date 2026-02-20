/* SwiftDocs Ultra - minimal PWA service worker */
const CACHE_VERSION = "swiftdocs-ultra-v1";
const BASE = self.registration.scope;
const PRECACHE = [
  BASE,
  new URL("index.html", BASE).toString(),
  new URL("manifest.webmanifest", BASE).toString(),
  new URL("icons/icon-192.png", BASE).toString(),
  new URL("icons/icon-512.png", BASE).toString(),
  new URL("icons/maskable-512.png", BASE).toString()
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/**
 * Strategy:
 * - Navigation requests: network-first, fallback to cache.
 * - Same-origin assets: cache-first.
 * - Cross-origin (CDN): stale-while-revalidate (best effort).
 */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== "GET") return;

  // SPA navigation
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(new URL("index.html", BASE).toString(), copy));
        return res;
      }).catch(() => caches.match(new URL("index.html", BASE).toString()))
    );
    return;
  }

  // Same-origin assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // CDN / cross-origin: stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        return res;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
