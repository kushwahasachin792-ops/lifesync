// Opens the app from the saved copy at once, then fetches any newer files for next time.
const CACHE = "lifesync-v3";
const FILES = ["./", "index.html", "css/styles.css", "js/config.js", "js/store.js", "js/app.js", "vendor/supabase.js", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // never cache account data
  const cache = caches.open(CACHE);
  const fresh = fetch(url.href, { cache: "no-cache" }).then(async (res) => {
    if (res.ok && !url.search) await (await cache).put(e.request, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(cache.then((c) => c.match(e.request, { ignoreSearch: true })).then((saved) => saved || fresh));
});
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil(clients.openWindow("./#alarms")); });
