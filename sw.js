/* קניות ניו יורק — service worker
   Bump CACHE_VERSION whenever shell files (index.html, icons, manifest) change,
   so the new version is precached and used on the next open. */
const CACHE_VERSION = "v3";
const SHELL_CACHE = "nyc-shop-shell-" + CACHE_VERSION;
const OCR_CACHE = "nyc-shop-ocr-v1";

const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./favicon.png",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(SHELL.map(async (url) => {
      try {
        const res = await fetch(url, { cache: "reload" });
        if (res && res.ok) await cache.put(url, res.clone());
      } catch (err) {
        /* A missing optional file should not fail the install. */
      }
    }));
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, OCR_CACHE]);
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("nyc-shop-") && !keep.has(k))
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

function isOcrUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname === "tessdata.projectnaptha.com") return true;
    if (u.hostname === "cdn.jsdelivr.net" && /tesseract/i.test(u.pathname)) return true;
    if (u.hostname === "unpkg.com" && /tesseract/i.test(u.pathname)) return true;
    return false;
  } catch (err) {
    return false;
  }
}

async function cacheFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const res = await fetch(request);
    if (res && res.ok && (res.type === "basic" || res.type === "cors")) {
      cache.put(request, res.clone());
    }
    return res;
  } catch (err) {
    if (fallbackUrl) {
      const fb = await cache.match(fallbackUrl, { ignoreSearch: true })
        || await cache.match("./index.html", { ignoreSearch: true })
        || await cache.match("./", { ignoreSearch: true });
      if (fb) return fb;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.pathname.endsWith("/sw.js")) return;

  if (isOcrUrl(req.url)) {
    event.respondWith(cacheFirst(req, OCR_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isNav = req.mode === "navigate"
    || req.destination === "document"
    || url.pathname.endsWith("/")
    || url.pathname.endsWith("/index.html");
  event.respondWith(cacheFirst(req, SHELL_CACHE, isNav ? "./index.html" : null));
});
