// sw.js
// Service Worker offline-first para Proyecto de Contabilidad

const CACHE_NAME = "proyecto-contabilidad-v8";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/config.js",
  "./js/db/seed.js",
  "./js/db/indexeddb.js",
  "./js/domain/accounts.js",
  "./js/domain/accounting.js",
  "./js/domain/notes.js",
  "./js/domain/workspaces.js",
  "./js/domain/transfers.js",
  "./js/domain/universalChart.js",
  "./js/ui/actionMenu.js",
  "./js/ui/chartView.js",
  "./js/ui/universalChartView.js",
  "./js/ui/entryView.js",
  "./js/ui/journalView.js",
  "./js/ui/notesDrawer.js",
  "./js/ui/notesHost.js",
  "./js/ui/app.js",
  "./js/sync/googleSync.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of ASSETS) {
        try {
          await cache.add(asset);
        } catch (err) {
          console.warn("No se pudo precachear:", asset, err);
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
