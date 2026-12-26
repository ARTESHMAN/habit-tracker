const CACHE_NAME = "momentum-os-v3-5";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./css/variables.css",
  "./css/base.css",
  "./css/layout.css",
  "./css/components.css",
  "./css/responsive.css",
  "./js/app.js",
  "./js/core/constants.js",
  "./js/core/events.js",
  "./js/core/schema.js",
  "./js/core/migrations.js",
  "./js/core/storage.js",
  "./js/core/state.js",
  "./js/core/i18n.js",
  "./js/utils/date.js",
  "./js/utils/format.js",
  "./js/utils/dom.js",
  "./js/services/backup.js",
  "./js/services/export.js",
  "./js/services/sync.js",
  "./js/services/notifications.js",
  "./js/services/audio.js",
  "./js/engine/planner.js",
  "./js/engine/habits.js",
  "./js/engine/rpg.js",
  "./js/modules/dashboard.js",
  "./js/modules/tasks.js",
  "./js/modules/projects.js",
  "./js/modules/habits.js",
  "./js/modules/planner.js",
  "./js/modules/calendar.js",
  "./js/modules/focus.js",
  "./js/modules/rpg.js",
  "./js/modules/skills.js",
  "./js/modules/goals.js",
  "./js/modules/analytics.js",
  "./js/modules/journal.js",
  "./js/modules/settings.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first for same-origin app assets so GitHub Pages updates appear immediately,
// falling back to cache automatically when offline.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((c) => c || caches.match("./index.html")))
  );
});
