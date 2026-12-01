/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { toPixels, fromPixels, kbWindowToBytes, formatKB } from "../../src/core/units.js";

test("pixels pass through, rounded", () => {
  assert.equal(toPixels(200, "px", 300), 200);
  assert.equal(toPixels(199.6, "px", 72), 200);
});

test("inches, cm and mm at a DPI", () => {
  assert.equal(toPixels(2, "in", 300), 600);
  assert.equal(toPixels(3.5, "cm", 300), 413); // 3.5 / 2.54 * 300 = 413.39
  assert.equal(toPixels(4.5, "cm", 300), 531);
  assert.equal(toPixels(35, "mm", 300), 413);
  assert.equal(toPixels(2.54, "cm", 96), 96);
});

test("fromPixels is the inverse", () => {
  assert.equal(fromPixels(600, "in", 300), 2);
  assert.ok(Math.abs(fromPixels(413, "cm", 300) - 3.4967) < 1e-3);
  assert.ok(Math.abs(fromPixels(413, "mm", 300) - 34.967) < 1e-2);
  assert.equal(fromPixels(77, "px", 300), 77);
});

test("bad lengths and DPIs throw", () => {
  assert.throws(() => toPixels(0, "px", 300), RangeError);
  assert.throws(() => toPixels(-1, "cm", 300), RangeError);
  assert.throws(() => toPixels(2, "in", 0), RangeError);
});

test("KB window: strict at both ends", () => {
  assert.deepEqual(kbWindowToBytes(20, 50), { minBytes: 20480, maxBytes: 50000 });
  assert.deepEqual(kbWindowToBytes(null, 240), { minBytes: 0, maxBytes: 240000 });
  assert.deepEqual(kbWindowToBytes(10, null), { minBytes: 10240, maxBytes: Infinity });
  assert.deepEqual(kbWindowToBytes(null, null), { minBytes: 0, maxBytes: Infinity });
});

test("KB window: a window too narrow for the strict reading uses 1024 for both", () => {
  assert.deepEqual(kbWindowToBytes(50, 50), { minBytes: 51200, maxBytes: 51200 });
  assert.deepEqual(kbWindowToBytes(49.5, 50), { minBytes: 50688, maxBytes: 51200 });
});

test("KB window: bad input throws", () => {
  assert.throws(() => kbWindowToBytes(60, 50), RangeError);
  assert.throws(() => kbWindowToBytes(-1, 50), RangeError);
  assert.throws(() => kbWindowToBytes(null, 0), RangeError);
});

test("formatKB", () => {
  assert.equal(formatKB(38312), "37.4 KB");
  assert.equal(formatKB(240000), "234 KB");
});
