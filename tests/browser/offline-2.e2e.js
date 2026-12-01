/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Offline, part 2: with the server stopped, the app still loads and runs.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, ...(detail ? { detail: String(detail) } : {}) });
  const end = Date.now() + 10000;
  while (!window.__bespoke && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
  check("the app runs with the server stopped", !!window.__bespoke && document.querySelector("h1").textContent === "Bespoke");
  check("the presets loaded offline", document.getElementById("preset").options.length >= 3);
  return results;
})();
