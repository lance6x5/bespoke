/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Write the DPI into a JPEG's JFIF APP0 header. Pure bytes, no DOM. Only
// header fields change; the image data is untouched.

const SOI = 0xd8;
const APP0 = 0xe0;
const JFIF_ID = [0x4a, 0x46, 0x49, 0x46, 0x00]; // "JFIF\0"

/**
 * @param {Uint8Array} jpeg
 * @param {number} dpi
 * @returns {Uint8Array} A new array; the input is not modified.
 */
export function setJpegDpi(jpeg, dpi) {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 0xffff) throw new RangeError(`Bad DPI: ${dpi}`);
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== SOI) throw new Error("Not a JPEG: missing SOI marker");

  if (hasJfifApp0(jpeg)) {
    const out = jpeg.slice();
    // APP0 layout after "JFIF\0": version(2) units(1) Xdensity(2) Ydensity(2) ...
    const units = 2 + 2 + 2 + JFIF_ID.length + 2; // 13: offset after SOI, marker, length, id, version
    out[units] = 1; // dots per inch
    out[units + 1] = dpi >> 8;
    out[units + 2] = dpi & 0xff;
    out[units + 3] = dpi >> 8;
    out[units + 4] = dpi & 0xff;
    return out;
  }

  // No JFIF APP0 at the start (some encoders begin with EXIF APP1): insert one.
  const segment = new Uint8Array([
    0xff, APP0,
    0x00, 0x10, // length 16
    ...JFIF_ID,
    0x01, 0x01, // version 1.01
    0x01, // dots per inch
    dpi >> 8, dpi & 0xff,
    dpi >> 8, dpi & 0xff,
    0x00, 0x00, // no thumbnail
  ]);
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2), 0);
  out.set(segment, 2);
  out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}

/**
 * @param {Uint8Array} jpeg
 * @returns {{ units: number, x: number, y: number } | null}
 */
export function readJfifDensity(jpeg) {
  if (!hasJfifApp0(jpeg)) return null;
  return { units: jpeg[13], x: (jpeg[14] << 8) | jpeg[15], y: (jpeg[16] << 8) | jpeg[17] };
}

/** @param {Uint8Array} jpeg */
function hasJfifApp0(jpeg) {
  if (jpeg.length < 20 || jpeg[0] !== 0xff || jpeg[1] !== SOI || jpeg[2] !== 0xff || jpeg[3] !== APP0) return false;
  const length = (jpeg[4] << 8) | jpeg[5];
  if (length < 16) return false;
  return JFIF_ID.every((b, i) => jpeg[6 + i] === b);
}
