const CACHE_NAME = "fixmystreet-cache-v1";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/src/main.tsx",
  "/src/index.css"
];

// Install Event: Precache static assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[Service Worker] Pre-caching offline shell assets");
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: Clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log("[Service Worker] Removing old cache:", name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event: Cache-First for static assets, Network-First for API calls
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests or browser extension/other schemes
  if (request.method !== "GET" || !url.protocol.startsWith("http")) {
    return;
  }

  // Handle API Requests
  if (url.pathname.startsWith("/api/")) {
    // Exceptions for routes we don't want to cache or handle offline
    if (
      url.pathname.includes("/auth/me") ||
      url.pathname.includes("/auth/login") ||
      url.pathname.includes("/analytics")
    ) {
      return;
    }

    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone response and save to cache for offline view
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Offline fallback from Cache
          return caches.match(request).then((cachedResponse) => {
            if (cachedResponse) {
              return cachedResponse;
            }
            // Return custom JSON if offline and no cache
            return new Response(
              JSON.stringify({ error: "Offline mode. Live server currently unreachable." }),
              {
                status: 503,
                headers: { "Content-Type": "application/json" }
              }
            );
          });
        })
    );
    return;
  }

  // Handle Static Assets (Vite modules, style files, index.html)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return from cache, but fetch in background to keep cache up-to-date (Stale-While-Revalidate)
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse.ok) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, networkResponse);
              });
            }
          })
          .catch(() => {
            // Silently ignore network failures when background updating
          });
        return cachedResponse;
      }

      // If not in cache, fetch and add to cache
      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // If offline and request is for index.html or document, return root cache
          if (request.mode === "navigate") {
            return caches.match("/");
          }
        });
    })
  );
});
