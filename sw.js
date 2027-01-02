// Bump this release identifier after changing ANY shell asset.
// Only public, same-scope static assets are cached. No notes or API responses.
const RELEASE = "2027-01-02-v1.79.0";
const scope = new URL(self.registration.scope);
const prefix = "kai-vision-shell:" + scope.pathname + ":";
const cacheName = prefix + RELEASE;
const assets = [
  "index.html", "desk.html", "welcome.css", "welcome.js", "desk.css",
  "app.mjs", "notepad.mjs", "pad-data.mjs", "pad-export.mjs", "pdf-ink.mjs", "engine.mjs", "planner.mjs", "exam.mjs", "review.mjs", "notebook.mjs", "focus.mjs", "focus-ui.mjs", "integrity.mjs", "ocr.mjs", "sync.mjs", "sync-client.mjs", "profile.mjs", "backup.mjs",
  "cloud.mjs", "supabase.mjs", "pdf.min.mjs", "pdf.worker.min.mjs",
  "ocr-assets/tesseract.mjs", "ocr-assets/worker.min.js", "ocr-assets/tesseract-core-lstm.js",
  "ocr-assets/tesseract-core-lstm.wasm", "ocr-assets/eng.traineddata.gz",
  "pwa.js", "manifest.webmanifest", "vision-192.png", "vision-512.png", "vision-mask.png", "quick-notepad.png", "quick-library.png", "quick-quiz.png"
];
// Use the same versioned entry point for online and offline launches.
const entry = new URL("app.mjs",scope).href;
const entryURL = entry + "?v=69";
const allowed = new Set(assets.map(path => new URL(path, scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll([...allowed].map(url => new Request(url === entry ? entryURL : url, {
        cache:"reload", credentials:"omit"
      })));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("message", event => {
  if (event.data === "ACTIVATE_UPDATE") self.skipWaiting();
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Never fetch/cache user-specific requests, including the auth and backup APIs.
  if (url.pathname === scope.pathname && event.request.mode === "navigate") {
    url.pathname += "index.html";
  }
  url.search = "";
  url.hash = "";
  if (!allowed.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(url.href === entry ? entryURL : url.href);
    // The allowlist is pre-cached atomically. If browser storage was evicted,
    // fall back to the network; do not cache arbitrary runtime responses.
    return response || fetch(event.request);
  })());
});
