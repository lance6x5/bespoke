/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Write the DPI into a PNG as a pHYs chunk (pixels per metre). Pure bytes.

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** @type {Uint32Array | null} */
let table = null;

/** @param {Uint8Array} bytes */
export function crc32(bytes) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** @param {Uint8Array} png */
function isPng(png) {
  return png.length > 33 && SIGNATURE.every((b, i) => png[i] === b);
}

/**
 * Chunks as [type, start offset, data length].
 * @param {Uint8Array} png
 * @returns {{ type: string, start: number, length: number }[]}
 */
export function pngChunks(png) {
  if (!isPng(png)) throw new Error("Not a PNG");
  const out = [];
  let i = 8;
  while (i + 12 <= png.length) {
    const length = ((png[i] << 24) | (png[i + 1] << 16) | (png[i + 2] << 8) | png[i + 3]) >>> 0;
    const type = String.fromCharCode(png[i + 4], png[i + 5], png[i + 6], png[i + 7]);
    out.push({ type, start: i, length });
    i += 12 + length;
    if (type === "IEND") break;
  }
  return out;
}

/**
 * @param {Uint8Array} png
 * @param {number} dpi
 * @returns {Uint8Array} A new array with any old pHYs replaced.
 */
export function setPngDpi(png, dpi) {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 0xffff) throw new RangeError(`Bad DPI: ${dpi}`);
  const chunks = pngChunks(png);
  const ihdr = chunks[0];
  if (!ihdr || ihdr.type !== "IHDR") throw new Error("PNG without IHDR");
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const parts = [png.subarray(0, ihdr.start + 12 + ihdr.length), chunk];
  for (const c of chunks.slice(1)) {
    if (c.type !== "pHYs") parts.push(png.subarray(c.start, c.start + 12 + c.length));
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * @param {Uint8Array} png
 * @returns {number | null} DPI, rounded, if a pHYs chunk in metres is present.
 */
export function readPngDpi(png) {
  const c = pngChunks(png).find((ch) => ch.type === "pHYs");
  if (!c || png[c.start + 16] !== 1) return null;
  const view = new DataView(png.buffer, png.byteOffset);
  return Math.round(view.getUint32(c.start + 8) * 0.0254);
}
