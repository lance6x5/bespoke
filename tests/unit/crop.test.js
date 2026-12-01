/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baseCropSize, initialCrop, clampCrop, cropRect, panByScreen, panByFraction, zoomBy, needsUpscale, expandToAspect, MAX_ZOOM,
} from "../../src/core/crop.js";

const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test("base crop is the largest rect of the aspect inside the image", () => {
  assert.deepEqual(baseCropSize(4000, 3000, 1), { width: 3000, height: 3000 });
  assert.deepEqual(baseCropSize(3000, 4000, 1), { width: 3000, height: 3000 });
  const s = baseCropSize(3000, 4000, 200 / 230);
  near(s.width, 3000);
  near(s.height, 3450);
  const wide = baseCropSize(1000, 1000, 140 / 60);
  near(wide.width, 1000);
  near(wide.height, 1000 * 60 / 140);
});

test("initial crop is centered and inside the image", () => {
  const r = cropRect(initialCrop(4000, 3000, 1));
  assert.deepEqual(r, { x: 500, y: 0, width: 3000, height: 3000 });
});

test("the crop never leaves the image", () => {
  const s = initialCrop(4000, 3000, 1);
  const moved = clampCrop({ ...s, cx: -999, cy: 99999 });
  const r = cropRect(moved);
  assert.equal(r.x, 0);
  near(r.y + r.height, 3000);
});

test("zoom stays between 1 and MAX_ZOOM", () => {
  const s = initialCrop(1000, 1000, 1);
  assert.equal(zoomBy(s, 0.1).zoom, 1);
  assert.equal(zoomBy(s, 1000).zoom, MAX_ZOOM);
});

test("zooming keeps the point under the cursor still", () => {
  const s = { ...initialCrop(4000, 4000, 1), zoom: 2 };
  const before = cropRect(s);
  const z = zoomBy(s, 1.5, 0.25, 0.75);
  const after = cropRect(z);
  near(before.x + 0.25 * before.width, after.x + 0.25 * after.width);
  near(before.y + 0.75 * before.height, after.y + 0.75 * after.height);
  near(after.width, before.width / 1.5);
});

test("dragging the image right moves the crop left, scaled to image pixels", () => {
  const s = { ...initialCrop(4000, 4000, 1), zoom: 2 }; // crop 2000 px wide
  const moved = panByScreen(s, 100, 0, 500); // frame 500 px: 4 image px per screen px
  near(moved.cx, s.cx - 400);
  near(moved.cy, s.cy);
});

test("keyboard pans by a fraction of the crop", () => {
  const s = { ...initialCrop(4000, 4000, 1), zoom: 4 }; // crop 1000 px
  near(panByFraction(s, 0.05, 0).cx, 2050);
  near(panByFraction(s, 0, -0.25).cy, 1750);
});

test("needsUpscale flags crops with fewer pixels than the target", () => {
  assert.equal(needsUpscale({ x: 0, y: 0, width: 200, height: 230 }, 200, 230), false);
  assert.equal(needsUpscale({ x: 0, y: 0, width: 199.5, height: 400 }, 200, 230), true);
  assert.equal(needsUpscale({ x: 0, y: 0, width: 400, height: 229 }, 200, 230), true);
});

test("expandToAspect pads the ink and matches the aspect, centered", () => {
  const ink = { x: 100, y: 50, width: 300, height: 60 };
  const r = expandToAspect(ink, 140 / 60, 0.1);
  near(r.width / r.height, 140 / 60);
  near(r.x + r.width / 2, 250);
  near(r.y + r.height / 2, 80);
  assert.ok(r.width >= 300 + 2 * 30 - 1e-9);
  assert.ok(r.height >= 60 + 2 * 30 - 1e-9);
  // A tall bounds box against a wide aspect grows sideways.
  const t = expandToAspect({ x: 0, y: 0, width: 10, height: 100 }, 2, 0);
  near(t.height, 100);
  near(t.width, 200);
});
