// Offline support for the public website: after one visit, the page and the AI model work with no signal.
const CACHE = "nawras-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

const keep = async (req, res) => { if (res.ok && res.status === 200) (await caches.open(CACHE)).put(req, res.clone()).catch(() => {}); return res; };
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || e.request.headers.has("range")) return;
  const fonts = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if ((u.origin !== location.origin && !fonts) || u.pathname.startsWith("/api/") || u.pathname.startsWith("/video/")) return;
  const fixed = fonts || u.pathname.startsWith("/assets/") || u.pathname.startsWith("/model/");   // these files never change
  const saved = () => caches.match(e.request, { ignoreSearch: e.request.mode === "navigate" });
  e.respondWith(fixed
    ? saved().then((r) => r || fetch(e.request).then((res) => keep(e.request, res)))
    : fetch(e.request).then((res) => keep(e.request, res)).catch(async () => (await saved()) || Response.error()));
});
// the page sends the list of files it needs; answer when all of them are saved
self.addEventListener("message", (e) => {
  if (e.data?.type !== "save") return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const ok = await Promise.all(e.data.urls.map(async (u) => (await c.match(u)) || c.add(u).then(() => true, () => false)));
    e.source?.postMessage({ type: "saved", ok: ok.every(Boolean) });
  })());
});
