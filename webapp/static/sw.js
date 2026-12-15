// Tahoe Gym service worker: lets the app be installed and open offline.
// App code: network first (updates show at once), cache as the offline fallback.
// vendor/ (MediaPipe runtime, models, fonts) never changes for a version: cache first.
// /api/ is never cached: the analysis needs the local server (the static build analyses in a worker).
const VERSION = "tahoe-v12";
const SHELL = ["./", "index.html", "style.css", "app.js", "store.js", "exercises.js", "charts.js", "replay.js", "demo.js", "muscles.js", "body3d.js", "engine.js", "fatigue.js",
  "tools.js", "fx.js", "gestures.js", "voice.js", "i18n.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "vendor/fonts/montserrat.css"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.includes("/vendor/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html"))));
});
