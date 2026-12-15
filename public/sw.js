/* Bayo merchant app service worker. Registered from the dashboard with scope "/dashboard".
 * Does three things only:
 *  1. push: shows a new-order notification (title, body, url, tag from the server's JSON payload);
 *  2. notificationclick: focuses an open dashboard window (or opens one) on the notification's url;
 *  3. offline: when a dashboard page can't load, shows a tiny offline page.
 * It never caches API responses or signed-in pages: the only cached thing is the offline page,
 * which the dashboard writes (in the merchant's language) into OFFLINE_CACHE.
 */
const OFFLINE_CACHE = "bayo-offline-v1";
const OFFLINE_URL = "/dashboard/~offline";
const SCOPE_PATH = "/dashboard";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("bayo-offline-") && k !== OFFLINE_CACHE).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          /* not supported */
        }
      }
      await self.clients.claim();
    })(),
  );
});

/** Only same-origin dashboard paths; anything else opens the dashboard home. */
function safeUrl(raw) {
  try {
    const u = new URL(raw || SCOPE_PATH, self.location.origin);
    if (u.origin === self.location.origin && (u.pathname === SCOPE_PATH || u.pathname.startsWith(SCOPE_PATH + "/"))) return u.href;
  } catch {
    /* fall through */
  }
  return new URL(SCOPE_PATH, self.location.origin).href;
}

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof d.title === "string" && d.title ? d.title : "Bayo";
  const options = {
    body: typeof d.body === "string" ? d.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { url: safeUrl(d.url) },
  };
  if (typeof d.tag === "string" && d.tag) {
    options.tag = d.tag;
    options.renotify = true;
  }
  if (d.dir === "rtl" || d.dir === "ltr") options.dir = d.dir;
  if (typeof d.lang === "string") options.lang = d.lang;
  // Every push must show a notification (userVisibleOnly), so this always runs.
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of wins) {
        let path = "";
        try {
          path = new URL(c.url).pathname;
        } catch {
          continue;
        }
        if (path !== SCOPE_PATH && !path.startsWith(SCOPE_PATH + "/")) continue;
        try {
          const focused = await c.focus();
          if (focused && "navigate" in focused) {
            await focused.navigate(url);
            return;
          }
        } catch {
          /* uncontrolled window: open a fresh one below */
        }
        break;
      }
      await self.clients.openWindow(url);
    })(),
  );
});

// The browser replaced the subscription (expired or rotated): subscribe again with the same key and tell the server.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
      if (!key) return;
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
    })().catch(() => {}),
  );
});

const FALLBACK_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  "<title>بايو</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#ecebf1;color:#1c1433;text-align:center;padding:24px}" +
  "@media(prefers-color-scheme:dark){body{background:#110d1d;color:#edeaf6}}button{font:inherit;padding:12px 22px;border-radius:999px;border:0;background:#4f2bf5;color:#fff}</style></head>" +
  '<body><main><h1>ماكو إنترنت · No connection</h1><p><button onclick="location.reload()">↻</button></p></main></body></html>';

async function offlinePage() {
  try {
    const hit = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
    if (hit) return hit;
  } catch {
    /* no cache storage */
  }
  return new Response(FALLBACK_HTML, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// Network first for dashboard page loads; the offline page only when the network fails. Nothing is cached here.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate" || req.method !== "GET") return;
  const path = new URL(req.url).pathname;
  if (path !== SCOPE_PATH && !path.startsWith(SCOPE_PATH + "/")) return;
  event.respondWith(
    (async () => {
      try {
        const pre = await event.preloadResponse;
        if (pre) return pre;
        return await fetch(req);
      } catch {
        return offlinePage();
      }
    })(),
  );
});
