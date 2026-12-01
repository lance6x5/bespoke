/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { luminance, boxBlur, otsuThreshold, cleanSignature, inkBounds, flattenLighting } from "../../src/core/signature.js";

/**
 * A w×h RGBA image from a gray-level function.
 * @param {number} w @param {number} h @param {(x: number, y: number) => number} gray
 */
function image(w, h, gray) {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      a[i] = a[i + 1] = a[i + 2] = gray(x, y);
      a[i + 3] = 255;
    }
  }
  return a;
}

test("luminance uses Rec. 601 weights", () => {
  const l = luminance(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]));
  assert.ok(Math.abs(l[0] - 76.245) < 1e-3);
  assert.ok(Math.abs(l[1] - 149.685) < 1e-3);
  assert.ok(Math.abs(l[2] - 29.07) < 1e-3);
  assert.ok(Math.abs(l[3] - 255) < 1e-3);
});

test("box blur of a constant is the constant; of an impulse spreads it", () => {
  const c = boxBlur(new Float32Array(25).fill(7), 5, 5, 1);
  assert.ok(c.every((v) => Math.abs(v - 7) < 1e-6));
  const imp = new Float32Array(25);
  imp[12] = 9;
  const b = boxBlur(imp, 5, 5, 1);
  assert.equal(b[12], 1);
  assert.equal(b[0], 0);
});

test("Otsu splits two clear groups between them", () => {
  const t = otsuThreshold([...Array(50).fill(30), ...Array(50).fill(220)]);
  assert.ok(t > 30 && t < 220, String(t));
});

test("clean: paper goes pure white, ink goes black", () => {
  // 12×6 paper at 200 with a dark stroke (gray 40) in row 3.
  const w = 12;
  const h = 6;
  const src = image(w, h, (x, y) => (y === 3 && x >= 2 && x <= 9 ? 40 : 200));
  const { rgba, threshold } = cleanSignature(src, w, h, { flatten: false });
  assert.ok(threshold > 40 && threshold < 200);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = rgba[(y * w + x) * 4];
      if (y === 3 && x >= 2 && x <= 9) assert.equal(v, 0, `ink at ${x},${y}`);
      else assert.equal(v, 255, `paper at ${x},${y}`);
      assert.equal(rgba[(y * w + x) * 4 + 3], 255);
    }
  }
});

test("clean: a manual threshold is respected, with a smooth edge ramp", () => {
  const src = image(4, 1, (x) => [0, 150, 170, 250][x]);
  const { rgba } = cleanSignature(src, 4, 1, { threshold: 160, flatten: false });
  assert.equal(rgba[0], 0);
  assert.ok(rgba[4] > 0 && rgba[4] < 255, "inside the ramp");
  assert.equal(rgba[8], 255);
  assert.equal(rgba[12], 255);
});

test("clean: a shadow across the page doesn't become ink", () => {
  // Paper fades from 230 to 120 left to right; one ink dot at 20.
  const w = 40;
  const h = 20;
  const src = image(w, h, (x, y) => (x === 20 && y === 10 ? 20 : Math.round(230 - (110 * x) / (w - 1))));
  const { rgba } = cleanSignature(src, w, h);
  const ink = inkBounds(rgba, w, h);
  assert.deepEqual(ink, { x: 20, y: 10, width: 1, height: 1 });
});

test("flattenLighting brings uneven paper close to white", () => {
  const w = 30;
  const h = 10;
  const lum = new Float32Array(w * h).map((_, i) => 120 + (i % w) * 3);
  const flat = flattenLighting(lum, w, h);
  for (const v of flat) assert.ok(v > 230, String(v));
});

test("transparent pixels count as paper", () => {
  const src = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]);
  const { rgba } = cleanSignature(src, 2, 1, { threshold: 128, flatten: false });
  assert.equal(rgba[0], 255);
  assert.equal(rgba[4], 0);
});

test("inkBounds finds the ink box, or null on a blank page", () => {
  const w = 10;
  const h = 8;
  const src = image(w, h, (x, y) => ((x === 2 && y === 1) || (x === 7 && y === 5) ? 0 : 255));
  assert.deepEqual(inkBounds(src, w, h), { x: 2, y: 1, width: 6, height: 5 });
  assert.equal(inkBounds(image(w, h, () => 255), w, h), null);
});

test("a blank page stays blank with the automatic threshold", () => {
  const w = 16;
  const h = 16;
  const src = image(w, h, (x, y) => 235 + ((x * 7 + y * 3) % 5));
  const { rgba } = cleanSignature(src, w, h);
  assert.equal(inkBounds(rgba, w, h), null);
});
