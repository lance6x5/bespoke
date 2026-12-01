/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitToWindow, downscaleSteps, PREFERRED_FLOOR, UNCAPPED_QUALITY } from "../../src/core/fit.js";

/**
 * A fake JPEG encoder: file size grows with pixel count and quality, like a
 * real one. Returns the byte count itself, and logs each call.
 * @param {number} bytesPerPixelAtBest
 */
function fakeEncoder(bytesPerPixelAtBest) {
  /** @type {{ w: number, h: number, q: number }[]} */
  const calls = [];
  /** @param {number} w @param {number} h @param {number} q */
  const encode = async (w, h, q) => {
    calls.push({ w, h, q });
    return Math.round(600 + w * h * bytesPerPixelAtBest * (0.08 + 0.92 * q ** 2));
  };
  return { encode, calls, bytesOf: (/** @type {number} */ n) => n };
}

test("lands inside a 20–50 KB window at the exact size", async () => {
  const f = fakeEncoder(2);
  const r = await fitToWindow({ width: 200, height: 230, minBytes: 20 * 1024, maxBytes: 50_000, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  assert.equal(r.reason, null);
  assert.equal(r.width, 200);
  assert.equal(r.height, 230);
  assert.equal(r.scaled, false);
  assert.ok(r.bytes >= 20 * 1024 && r.bytes <= 50_000, String(r.bytes));
  assert.ok(r.quality >= PREFERRED_FLOOR && r.quality < 1);
});

test("picks close to the highest quality that fits", async () => {
  const f = fakeEncoder(2);
  const max = 50_000;
  const r = await fitToWindow({ width: 200, height: 230, minBytes: 0, maxBytes: max, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  const nudged = await f.encode(200, 230, r.quality + 0.01);
  assert.ok(nudged > max, "a slightly higher quality would still have fit");
});

test("uses quality 1 when even that is under the maximum", async () => {
  const f = fakeEncoder(0.5);
  const r = await fitToWindow({ width: 100, height: 100, minBytes: 1000, maxBytes: 1_000_000, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  assert.equal(r.quality, 1);
});

test("reports too-small when quality 1 is still under the minimum, without padding", async () => {
  const f = fakeEncoder(0.5); // 140×60 at best: about 4.8 KB
  const r = await fitToWindow({ width: 140, height: 60, minBytes: 10 * 1024, maxBytes: 20_000, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "too-small");
  assert.equal(r.quality, 1);
  assert.equal(r.bytes, await f.encode(140, 60, 1), "the file is exactly the encoder's output");
});

test("never downscales unless allowed", async () => {
  const f = fakeEncoder(20);
  const r = await fitToWindow({ width: 1000, height: 1000, minBytes: 0, maxBytes: 500_000, encode: f.encode, bytesOf: f.bytesOf });
  assert.ok(f.calls.every((c) => c.w === 1000 && c.h === 1000));
  assert.equal(r.width, 1000);
});

test("downscales slightly, keeping the aspect, only when quality alone can't fit", async () => {
  const f = fakeEncoder(20);
  // At 1000×1000, quality 0.5 makes about 6.2 MB: too big. Allow down to 50%.
  const r = await fitToWindow({ width: 1000, height: 800, minBytes: 0, maxBytes: 3_000_000, minScale: 0.5, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  assert.equal(r.scaled, true);
  assert.ok(r.width < 1000 && r.width >= 500);
  assert.ok(Math.abs(r.width / r.height - 1.25) < 0.01);
  assert.ok(r.quality >= PREFERRED_FLOOR);
  assert.ok(r.bytes <= 3_000_000);
});

test("falls back to low quality at the smallest allowed size", async () => {
  const f = fakeEncoder(20);
  const r = await fitToWindow({ width: 100, height: 100, minBytes: 0, maxBytes: 40_000, minScale: 0.9, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  assert.ok(r.quality < PREFERRED_FLOOR);
  assert.equal(r.width, 90);
});

test("reports too-big when nothing fits", async () => {
  const f = fakeEncoder(20);
  const r = await fitToWindow({ width: 100, height: 100, minBytes: 0, maxBytes: 1000, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "too-big");
});

test("reports a gap when the window is narrower than one quality step", async () => {
  // An encoder with big jumps: 10 KB below q 0.7, 30 KB at or above.
  const encode = async (/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ q) => (q < 0.7 ? 10_000 : 30_000);
  const r = await fitToWindow({ width: 10, height: 10, minBytes: 15_000, maxBytes: 20_000, encode, bytesOf: (n) => n });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "gap");
  assert.equal(r.bytes, 10_000);
});

test("with no maximum, uses a high default quality", async () => {
  const f = fakeEncoder(2);
  const r = await fitToWindow({ width: 630, height: 810, minBytes: 0, maxBytes: Infinity, encode: f.encode, bytesOf: f.bytesOf });
  assert.equal(r.ok, true);
  assert.equal(r.quality, UNCAPPED_QUALITY);
  assert.equal(f.calls.length, 1);
});

test("lossless (PNG): one encoding per size, shrinking if allowed", async () => {
  const sizes = [];
  const encode = async (/** @type {number} */ w, /** @type {number} */ h) => {
    sizes.push(w);
    return w * h;
  };
  const r = await fitToWindow({ width: 100, height: 100, minBytes: 0, maxBytes: 8000, minScale: 0.8, lossless: true, encode, bytesOf: (n) => n });
  assert.equal(r.ok, true);
  assert.ok(r.width <= 89 && r.width >= 80);
  assert.equal(new Set(sizes).size, sizes.length);
  const small = await fitToWindow({ width: 10, height: 10, minBytes: 1000, maxBytes: 8000, lossless: true, encode, bytesOf: (n) => n });
  assert.equal(small.reason, "too-small");
});

test("rejects an inverted window", async () => {
  const f = fakeEncoder(2);
  await assert.rejects(fitToWindow({ width: 10, height: 10, minBytes: 2, maxBytes: 1, encode: f.encode, bytesOf: f.bytesOf }), RangeError);
});

test("downscaleSteps: target first, 5% steps, ends at the floor", () => {
  assert.deepEqual(downscaleSteps(200, 100, 1), [{ width: 200, height: 100 }]);
  const steps = downscaleSteps(1200, 1200, 0.5);
  assert.deepEqual(steps[0], { width: 1200, height: 1200 });
  assert.deepEqual(steps[1], { width: 1140, height: 1140 });
  assert.deepEqual(steps.at(-1), { width: 600, height: 600 });
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].width < steps[i - 1].width);
});
