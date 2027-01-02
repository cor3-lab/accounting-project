// sw.js
// Service Worker offline-first para Proyecto de Contabilidad

const CACHE_NAME = "proyecto-contabilidad-v12";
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
      const results = await Promise.allSettled(
        ASSETS.map(async (asset) => {
          const response = await fetch(asset, { cache: "no-cache" });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status} al precachear ${asset}`);
          }
          await cache.put(asset, response);
        })
      );

      for (const res of results) {
        if (res.status === "rejected") {
          console.warn("No se pudo precachear:", res.reason);
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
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

  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put("./index.html", networkResponse.clone()).catch(() => null);
            return networkResponse;
          }
        } catch {
          // Sin conexión: caer a caché
        }

        const cachedIndex =
          (await caches.match(event.request)) ||
          (await caches.match("./index.html"));
        return cachedIndex || new Response("Sin conexión", { status: 503 });
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);

      const networkFetch = fetch(event.request)
        .then(async (response) => {
          if (response && response.ok && response.type === "basic") {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const fresh = await networkFetch;
      return fresh || new Response("Recurso no disponible offline", { status: 504 });
    })()
  );
});
