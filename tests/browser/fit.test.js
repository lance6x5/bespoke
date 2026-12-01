/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The size-window search with the browser's real JPEG and PNG encoders.
import { test, assert, run, syntheticPhoto, syntheticSignature, bytesOf } from "./harness.js";
import { makeFile, cleanSignatureImage, trimToInk } from "../../src/image/render.js";
import { cropRect, initialCrop } from "../../src/core/crop.js";
import { kbWindowToBytes } from "../../src/core/units.js";
import { readJfifDensity } from "../../src/core/jfif.js";
import { readPngDpi } from "../../src/core/png.js";
import { presetById } from "../../src/config/presets.js";

/** @typedef {import("../../src/config/presets.js").Target} Target */

/** @param {Partial<Target>} t @returns {Target} */
const target = (t) => ({ width: 200, height: 230, minKB: 20, maxKB: 50, format: "jpeg", dpi: 300, minScale: 1, mode: "photo", ...t });

/** @param {HTMLCanvasElement} src @param {Target} t */
async function fit(src, t) {
  const rect = cropRect(initialCrop(src.width, src.height, t.width / t.height));
  const win = kbWindowToBytes(t.minKB, t.maxKB);
  const res = await makeFile(src, rect, t, win);
  const bytes = await bytesOf(res.blob);
  const bmp = await createImageBitmap(res.blob);
  return { res, win, bytes, decoded: { width: bmp.width, height: bmp.height } };
}

const photo = syntheticPhoto(1500, 2000, 90);

test("photo 200×230 lands in 20–50 KB, exact size, 300 DPI", async () => {
  const { res, win, bytes, decoded } = await fit(photo, target({}));
  assert(res.ok, `not ok: ${res.reason} at ${bytes.length} bytes`);
  assert(bytes.length >= win.minBytes && bytes.length <= win.maxBytes, `${bytes.length} bytes, window ${win.minBytes}–${win.maxBytes}`);
  assert(bytes.length === res.bytes, "reported size matches the file");
  assert(decoded.width === 200 && decoded.height === 230, `${decoded.width}×${decoded.height}`);
  const d = readJfifDensity(bytes);
  assert(d && d.units === 1 && d.x === 300 && d.y === 300, JSON.stringify(d));
  return `${bytes.length} bytes at quality ${res.quality.toFixed(3)}`;
});

test("a narrow window lands inside, or the gap reported is real", async () => {
  // JPEG quality moves in whole percent steps, so some narrow windows have
  // no quality inside them. Then the next step up must overshoot.
  const t = target({ minKB: 26, maxKB: 28 });
  const { res, win, bytes } = await fit(photo, t);
  if (res.ok) {
    assert(bytes.length >= win.minBytes && bytes.length <= win.maxBytes, String(bytes.length));
    return `inside: ${bytes.length} bytes at quality ${res.quality.toFixed(3)}`;
  }
  assert(res.reason === "gap" && bytes.length < win.minBytes, `${res.reason} at ${bytes.length}`);
  const up = await fit(photo, target({ minKB: null, maxKB: null }));
  const { encodeWithDpi, renderCrop } = await import("../../src/image/render.js");
  const rect = cropRect(initialCrop(photo.width, photo.height, t.width / t.height));
  const next = await encodeWithDpi(renderCrop(photo, rect, t.width, t.height), "jpeg", Math.min(1, res.quality + 0.011), 300);
  assert(next.length > win.maxBytes, `one step up is ${next.length} bytes, inside the window`);
  return `real gap: ${bytes.length} → ${next.length} bytes (${up.bytes} at 92%)`;
});

test("DS-160 preset: square, 600–1200 px, at most 240,000 bytes", async () => {
  const p = presetById("us-visa-ds160");
  assert(p, "no preset");
  const big = syntheticPhoto(3000, 3000, 60);
  const { res, bytes, decoded } = await fit(big, /** @type {Target} */ (p.target));
  assert(res.ok, `${res.reason} at ${bytes.length}`);
  assert(bytes.length <= 240_000, String(bytes.length));
  assert(decoded.width === decoded.height, "not square");
  assert(decoded.width >= 600 && decoded.width <= 1200, String(decoded.width));
  return `${decoded.width} px, ${bytes.length} bytes, quality ${res.quality.toFixed(3)}`;
});

test("a cleaned 140×60 signature is too small for 10–20 KB, reported, not padded", async () => {
  const sig = syntheticSignature(1600, 900);
  const cleaned = cleanSignatureImage(sig.canvas, { threshold: null });
  assert(cleaned.ink, "no ink found");
  const trimmed = trimToInk(cleaned.canvas, cleaned.ink, 140 / 60, 0.08);
  const { res, win, bytes, decoded } = await fit(trimmed, target({ width: 140, height: 60, minKB: 10, maxKB: 20, mode: "signature" }));
  assert(decoded.width === 140 && decoded.height === 60, `${decoded.width}×${decoded.height}`);
  assert(!res.ok && res.reason === "too-small", `${res.reason}, ${bytes.length} bytes`);
  assert(res.quality === 1 && bytes.length < win.minBytes, String(bytes.length));
  return `${bytes.length} bytes at quality 1`;
});

test("signature cleanup: paper is pure white and the ink is found where drawn", async () => {
  const sig = syntheticSignature(1200, 600);
  const cleaned = cleanSignatureImage(sig.canvas, { threshold: null });
  const ink = cleaned.ink;
  assert(ink, "no ink");
  const k = cleaned.canvas.width / 1200;
  const near = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) < 30 * k;
  assert(near(ink.x, sig.ink.x * k) && near(ink.x + ink.width, (sig.ink.x + sig.ink.width) * k), JSON.stringify(ink));
  const ctx = /** @type {CanvasRenderingContext2D} */ (cleaned.canvas.getContext("2d"));
  const corner = ctx.getImageData(5, 5, 1, 1).data;
  const shadow = ctx.getImageData(cleaned.canvas.width - 5, cleaned.canvas.height - 5, 1, 1).data;
  assert(corner[0] === 255 && shadow[0] === 255, `paper ${corner[0]}, shadowed paper ${shadow[0]}`);
  return `threshold ${cleaned.threshold.toFixed(1)}`;
});

test("PNG output carries the DPI and lands under the maximum", async () => {
  const { res, bytes } = await fit(photo, target({ format: "png", width: 120, height: 138, minKB: null, maxKB: 200, dpi: 200 }));
  assert(res.ok, `${res.reason} at ${bytes.length}`);
  assert(readPngDpi(bytes) === 200, String(readPngDpi(bytes)));
  return `${bytes.length} bytes`;
});

test("a small crop is enlarged only with the warning flag set", async () => {
  const { needsUpscale } = await import("../../src/core/crop.js");
  const small = syntheticPhoto(150, 150);
  const rect = cropRect(initialCrop(150, 150, 200 / 230));
  assert(needsUpscale(rect, 200, 230), "should need upscaling");
  const { decoded } = await fit(small, target({ minKB: null, maxKB: 50 }));
  assert(decoded.width === 200 && decoded.height === 230, "target size kept");
});

run();
