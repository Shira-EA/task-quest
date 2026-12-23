// Offline support: keep the app and the libraries it loads, so Task Quest opens without a connection.
// Data itself is kept offline by Firestore's own cache (see firebase-adapter.js).
const CACHE = "taskquest-v28";
// Reminders while the app is closed: Firebase Cloud Messaging shows the notification the server sent
// (tapping it opens the app). Off until the web push key is set in firebase-config.js.
importScripts("./firebase-config.js");
if (self.FIREBASE_VAPID_KEY) {
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
  firebase.initializeApp(self.FIREBASE_CONFIG);
  firebase.messaging();
}
const SHELL = ["./", "./index.html", "./firebase-config.js", "./firebase-adapter.js", "./manifest.webmanifest", "./game.js",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
// GitHub Pages lets browsers reuse files for 10 minutes, which would hand an update the old copy.
// So the app's own files always skip that: "reload" on install, and a quick freshness check (no-cache) on every fetch.
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// App files: network first (so updates show), falling back to the cache when offline.
// Libraries and fonts from CDNs: cache first (they're pinned versions and never change).
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname.endsWith("googleapis.com") && url.pathname.includes("/google.firestore")) return;
  const cdn = /(^|\.)(gstatic\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)$/.test(url.hostname);
  if (cdn) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(e.request.url, { cache: "no-cache" }).then(res => res.redirected ? fetch(e.request) : res).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request).then(hit => hit || caches.match("./index.html"))));
  }
});
