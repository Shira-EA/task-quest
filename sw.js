// Offline support: keep the app and the libraries it loads, so Task Quest opens without a connection.
// Data itself is kept offline by Firestore's own cache (see firebase-adapter.js).
const CACHE = "taskquest-v31";
importScripts("./firebase-config.js");
// Reminders, whether the app is open or closed: the phone always pops them up, an app on screen shows them too, and then the
// phone reports that it did (shownAt), so Shira and Dina hear about it when it didn't (functions/index.js). Firebase's own
// helper isn't used here, because it pops nothing up while any page of this address is on screen, even another app's.
// The messages to the page keep Firebase's format: onMessage in firebase-adapter.js reads them.
const pages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.filter(c => c.url.startsWith(self.registration.scope)));
self.addEventListener("push", e => {
  const m = e.data.json(), { title, ...n } = m.notification;
  e.waitUntil(self.registration.showNotification(title, { ...n, data: m }).then(() => Promise.all([
    pages().then(l => l.filter(c => c.visibilityState === "visible").forEach(c => c.postMessage({ ...m, isFirebaseMessaging: true, messageType: "push-received" }))),
    m.data && m.data.rid && confirmShown(m.data.rid).catch(() => new Promise(r => setTimeout(r, 5e3)).then(() => confirmShown(m.data.rid))).catch(() => {}) // one more try
  ])));
});
// A tap goes to the app if it's open, or opens it at the reminder.
self.addEventListener("notificationclick", e => {
  const m = e.notification.data || {}, d = m.data || {}; e.notification.close();
  e.waitUntil(pages().then(([p]) => p ? p.focus().then(() => p.postMessage({ ...m, messageType: "notification-clicked" }))
    : self.clients.openWindow("./" + (d.rid ? "#r=" + d.rid + (d.taskId ? "&task=" + d.taskId : "") : ""))));
});
// Written as the person signed in on this phone: Firebase keeps the sign-in in this database.
async function confirmShown(rid) {
  const { apiKey, projectId } = self.FIREBASE_CONFIG;
  const user = await new Promise((ok, no) => {
    const open = indexedDB.open("firebaseLocalStorageDb"); open.onerror = no; open.onupgradeneeded = () => open.transaction.abort(); // never signed in here
    open.onsuccess = () => { const get = open.result.transaction("firebaseLocalStorage").objectStore("firebaseLocalStorage").get("firebase:authUser:" + apiKey + ":[DEFAULT]"); get.onerror = no; get.onsuccess = () => { open.result.close(); ok(get.result.value); }; };
  });
  const send = (url, method, body, headers) => fetch(url, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
  const t = user.stsTokenManager, token = t.expirationTime > Date.now() + 60e3 ? t.accessToken
    : (await send("https://securetoken.googleapis.com/v1/token?key=" + apiKey, "POST", { grant_type: "refresh_token", refresh_token: t.refreshToken })).id_token;
  await send("https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents/reminders/" + rid + "?updateMask.fieldPaths=shownAt&currentDocument.exists=true",
    "PATCH", { fields: { shownAt: { integerValue: String(Date.now()) } } }, { Authorization: "Bearer " + token });
}
const SHELL = ["./", "./index.html", "./firebase-config.js", "./firebase-adapter.js", "./manifest.webmanifest", "./game.js",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
// GitHub Pages lets browsers reuse files for 10 minutes, which would hand an update the old copy.
// So the app's own files always skip that: "reload" on install, and a quick freshness check (no-cache) on every fetch.
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("taskquest-") && k !== CACHE).map(k => caches.delete(k)))));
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
