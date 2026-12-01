/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Tiny in-page test harness. Results go to window.__testResults for
// scripts/test-browser.mjs, and to the page for manual runs.

/** @type {{ name: string, fn: () => unknown }[]} */
const queue = [];

/** @param {string} name @param {() => unknown} fn */
export function test(name, fn) {
  queue.push({ name, fn });
}

/** @param {unknown} cond @param {string} [msg] @returns {asserts cond} */
export function assert(cond, msg = "assertion failed") {
  if (!cond) throw new Error(msg);
}

export async function run() {
  /** @type {{ name: string, ok: boolean, detail?: string }[]} */
  const results = [];
  for (const t of queue) {
    try {
      // A test may return a string: shown as a note on a passing result.
      const note = await t.fn();
      results.push({ name: t.name, ok: true, ...(typeof note === "string" ? { detail: note } : {}) });
    } catch (err) {
      results.push({ name: t.name, ok: false, detail: err instanceof Error ? err.message : String(err) });
    }
  }
  const out = document.getElementById("out");
  if (out) out.textContent = results.map((r) => `${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail ? ` (${r.detail})` : ""}`).join("\n");
  /** @type {any} */ (window).__testResults = results;
}

/** A small seeded random generator, so test images are the same every run. @param {number} seed */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/**
 * A synthetic photo (no faces): background, shapes, gradient and sensor-like
 * noise, so JPEG sizes behave like a real photo's.
 * @param {number} w @param {number} h @param {number} [noise]  noise amplitude
 */
export function syntheticPhoto(w, h, noise = 18) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: true }));
  ctx.fillStyle = "#EEEEEA";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#7A5A44";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.4, w * 0.16, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, h * 0.6, 0, h);
  g.addColorStop(0, "#335");
  g.addColorStop(1, "#113");
  ctx.fillStyle = g;
  ctx.fillRect(w * 0.2, h * 0.62, w * 0.6, h * 0.38);
  const img = ctx.getImageData(0, 0, w, h);
  const rnd = random(42);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * noise;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * A photographed signature: grayish paper with a shadow, and a dark scrawl.
 * Returns the canvas and where the ink was drawn.
 * @param {number} w @param {number} h
 */
export function syntheticSignature(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#D8D4CC");
  g.addColorStop(1, "#8F8B84");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const ink = { x: w * 0.3, y: h * 0.4, width: w * 0.4, height: h * 0.2 };
  ctx.strokeStyle = "#1B2340";
  ctx.lineWidth = Math.max(3, w / 160);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ink.x, ink.y + ink.height);
  ctx.bezierCurveTo(ink.x + ink.width * 0.2, ink.y - ink.height * 0.2, ink.x + ink.width * 0.3, ink.y + ink.height * 1.2, ink.x + ink.width * 0.5, ink.y + ink.height * 0.5);
  ctx.bezierCurveTo(ink.x + ink.width * 0.7, ink.y, ink.x + ink.width * 0.8, ink.y + ink.height, ink.x + ink.width, ink.y + ink.height * 0.3);
  ctx.stroke();
  return { canvas: c, ink };
}

/** @param {Blob} blob */
export async function bytesOf(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}
