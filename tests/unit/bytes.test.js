/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Header patches: JFIF density in JPEGs and pHYs in PNGs.
import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { setJpegDpi, readJfifDensity } from "../../src/core/jfif.js";
import { setPngDpi, readPngDpi, pngChunks, crc32 } from "../../src/core/png.js";

// SOI, JFIF APP0 at 72 DPI, then a stand-in for the rest (EOI).
const JPEG_JFIF = new Uint8Array([
  0xff, 0xd8,
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00,
  0xff, 0xd9,
]);
// SOI then an EXIF APP1 (no JFIF), then EOI.
const JPEG_EXIF = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);

test("JFIF: rewrites the density in place", () => {
  const out = setJpegDpi(JPEG_JFIF, 300);
  assert.equal(out.length, JPEG_JFIF.length);
  assert.deepEqual(readJfifDensity(out), { units: 1, x: 300, y: 300 });
  assert.deepEqual(readJfifDensity(JPEG_JFIF), { units: 1, x: 72, y: 72 }, "input untouched");
  assert.deepEqual([...out.subarray(20)], [0xff, 0xd9]);
});

test("JFIF: inserts an APP0 when the file has none", () => {
  const out = setJpegDpi(JPEG_EXIF, 200);
  assert.equal(out.length, JPEG_EXIF.length + 18);
  assert.deepEqual(readJfifDensity(out), { units: 1, x: 200, y: 200 });
  assert.deepEqual([...out.subarray(20, 24)], [0xff, 0xe1, 0x00, 0x04]);
});

test("JFIF: rejects non-JPEGs and bad DPIs", () => {
  assert.throws(() => setJpegDpi(new Uint8Array([1, 2, 3, 4]), 300));
  assert.throws(() => setJpegDpi(JPEG_JFIF, 0), RangeError);
  assert.throws(() => setJpegDpi(JPEG_JFIF, 70000), RangeError);
});

/** @param {string} type @param {Uint8Array} data */
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A real 1×1 white PNG, built here. */
function tinyPng() {
  const ihdr = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const idat = new Uint8Array(zlib.deflateSync(Buffer.from([0, 255, 255, 255])));
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("PNG: adds pHYs right after IHDR, with a valid CRC", () => {
  const png = tinyPng();
  const out = setPngDpi(png, 300);
  assert.deepEqual(pngChunks(out).map((c) => c.type), ["IHDR", "pHYs", "IDAT", "IEND"]);
  assert.equal(readPngDpi(out), 300);
  const c = pngChunks(out)[1];
  const stored = new DataView(out.buffer).getUint32(c.start + 8 + c.length);
  assert.equal(stored, crc32(out.subarray(c.start + 4, c.start + 8 + c.length)));
  assert.equal(readPngDpi(png), null);
});

test("PNG: replaces an existing pHYs instead of adding a second", () => {
  const twice = setPngDpi(setPngDpi(tinyPng(), 96), 600);
  assert.equal(pngChunks(twice).filter((c) => c.type === "pHYs").length, 1);
  assert.equal(readPngDpi(twice), 600);
});
