/* Pocketbook service worker.
 *
 * Scope: make the installed PWA feel instant and survive going offline.
 *   - /_next/static/* and icons: cache-first (content-hashed, immutable).
 *   - Page navigations: network-first; fall back to the last-seen copy of
 *     that page, then to /offline.html. A page is only cached when the
 *     server marked it as rendered for a signed-in user (`x-pb-session: 1`,
 *     set by proxy.ts — the worker can't read the httpOnly session cookie).
 *     Any sign of a signed-out state (a navigation to /auth/*, a redirect to
 *     login, or `x-pb-session: 0`) drops every cached page, so one user's
 *     finances can't be served offline to the next person on the device.
 *   - Everything else (API routes, auth, server actions, RSC payloads,
 *     non-GET): never touched, always straight to the network.
 *
 * Messages from the page:
 *   { type: "SKIP_WAITING" }  activate a waiting worker (update toast)
 *   { type: "CLEAR_CACHES" }  drop every cache (sent on sign-out so cached
 *                             pages can't leak to the next user)
 *
 * Bump VERSION to invalidate all caches on deploy-time SW changes.
 */
// v2: pages cached by v1 predate the session check, so drop them.
const VERSION = "v2";
const STATIC_CACHE = `pb-static-${VERSION}`;
const PAGE_CACHE = `pb-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const MAX_PAGES = 30;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      // Don't skipWaiting here: the update toast lets the user choose when to swap.
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" }))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) {
        if (!keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (type === "CLEAR_CACHES") {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        // Re-seed the offline fallback so the next offline visit still works.
        .then(() =>
          caches
            .open(STATIC_CACHE)
            .then((c) => c.add(new Request(OFFLINE_URL, { cache: "reload" })))
            .catch(() => {}),
        ),
    );
  }
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icon/") ||
    url.pathname === "/apple-icon" ||
    url.pathname === "/icon"
  );
}

// Pages we must never keep a copy of.
function isUncacheablePage(url) {
  return url.pathname.startsWith("/auth") || url.pathname.startsWith("/api/");
}

function clearPages() {
  return caches.delete(PAGE_CACHE).catch(() => false);
}

function isSignedOutResponse(res) {
  if (res.headers.get("x-pb-session") === "0") return true;
  if (res.redirected) {
    try {
      return new URL(res.url).pathname.startsWith("/auth");
    } catch {
      return false;
    }
  }
  return false;
}

async function trimPages(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PAGES; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        // Opening the login/signup screens means there is no session (the
        // proxy redirects signed-in users away from /auth): forget pages.
        if (url.pathname.startsWith("/auth")) await clearPages();
        try {
          const res = await fetch(request);
          if (isSignedOutResponse(res)) {
            await clearPages();
            return res;
          }
          // Only keep clean, same-URL, successful pages rendered for a
          // signed-in user.
          if (
            res.ok &&
            !res.redirected &&
            !isUncacheablePage(url) &&
            res.headers.get("x-pb-session") === "1" &&
            (res.headers.get("content-type") || "").includes("text/html")
          ) {
            const cache = await caches.open(PAGE_CACHE);
            await cache.put(request, res.clone());
            await trimPages(cache);
          }
          return res;
        } catch {
          const cached = await caches.match(request, { cacheName: PAGE_CACHE });
          if (cached) return cached;
          const offline = await caches.match(OFFLINE_URL);
          return (
            offline ||
            new Response("You are offline.", {
              status: 503,
              headers: { "content-type": "text/plain" },
            })
          );
        }
      })(),
    );
  }
});
