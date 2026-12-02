const CACHE_NAME = "vsa-customer-v2";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./assets/vsa-logo.jpg", "./assets/icon-192.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.pathname.indexOf("/admin") === 0) return;
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const net = fetch(e.request).then((res) => {
        if (res && res.ok) {
          const cp = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, cp));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
