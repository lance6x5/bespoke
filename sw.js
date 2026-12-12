/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Service worker: works offline after the first visit. Hand-written.
// - The app's own files are precached on install and served network-first,
//   so a fresh copy always wins, with the cache as the offline fallback.
// - Only same-origin GET requests inside this app's scope are handled.
//   Images are never cached: they are blob: URLs in memory, which never
//   reach this worker.
// - Every path is relative to this file, so the app works at a sub-path
//   (GitHub Pages) as well as at the root of a local server.
/* eslint-env serviceworker */

// Bump when the app's files change.
const VERSION = "0.2.0";
const CACHE = `bespoke-${VERSION}`;

// PRECACHE-START (tests/unit/meta.test.js checks this matches the files on disk)
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icons/icon.svg",
  "fonts/cormorant-garamond-latin-400-italic.woff2",
  "fonts/cormorant-garamond-latin-400-normal.woff2",
  "fonts/cormorant-garamond-latin-600-normal.woff2",
  "fonts/karla-latin-400-normal.woff2",
  "fonts/karla-latin-600-normal.woff2",
  "src/app/main.js",
  "src/app/version.js",
  "src/config/presets.js",
  "src/core/crop.js",
  "src/core/fit.js",
  "src/core/jfif.js",
  "src/core/png.js",
  "src/core/settings.js",
  "src/core/signature.js",
  "src/core/units.js",
  "src/image/decode.js",
  "src/image/render.js",
  "src/ui/stage.js",
  "src/ui/styles.css",
];
// PRECACHE-END

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((p) => new Request(p, { cache: "reload" })))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("bespoke-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit ?? Response.error())),
  );
});
