/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Offline, part 1: wait for the service worker to install and take control.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, ...(detail ? { detail: String(detail) } : {}) });
  try {
    const reg = await navigator.serviceWorker.ready;
    check("service worker registered within the app's folder", reg.scope === new URL("./", location.href).href, reg.scope);
    const end = Date.now() + 20000;
    while (!navigator.serviceWorker.controller && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
    check("service worker controls the page", !!navigator.serviceWorker.controller);
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith("bespoke-")));
    const n = (await cache.keys()).length;
    check("app files are cached", n >= 15, `${n} entries`);
  } catch (err) {
    check("offline part 1 ran", false, err);
  }
  return results;
})();
