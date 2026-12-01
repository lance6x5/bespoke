/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Canvas work: draw a crop at the target size, clean a signature, encode a
// file and fit it into the byte window. Everything stays in memory.

import { cleanSignature, inkBounds } from "../core/signature.js";
import { expandToAspect } from "../core/crop.js";
import { fitToWindow } from "../core/fit.js";
import { setJpegDpi } from "../core/jfif.js";
import { setPngDpi } from "../core/png.js";

/** @typedef {ImageBitmap | HTMLCanvasElement | OffscreenCanvas} Source */
/** @typedef {import("../core/crop.js").Rect} Rect */
/** @typedef {import("../config/presets.js").Target} Target */

/** Longest side of the working copy used for signature cleanup. */
const SIGNATURE_WORK_PX = 2400;

/** @param {number} w @param {number} h */
export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** @param {HTMLCanvasElement} c */
function ctx2d(c) {
  return /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: false }));
}

/**
 * Draw `rect` of `source` into a new w×h canvas on white. Parts of the rect
 * outside the source stay white. Big reductions go in halving steps, which
 * keeps fine detail (signature strokes, hair) from aliasing.
 * @param {Source} source @param {Rect} rect @param {number} w @param {number} h
 */
export function renderCrop(source, rect, w, h) {
  /** @type {Source} */
  let src = source;
  let r = { ...rect };
  // Halve until one more halving would go below the target.
  while (r.width / 2 >= w && r.height / 2 >= h && r.width > 2 && r.height > 2) {
    const half = makeCanvas(Math.ceil(r.width / 2), Math.ceil(r.height / 2));
    drawRect(ctx2d(half), src, r, half.width, half.height);
    src = half;
    r = { x: 0, y: 0, width: half.width, height: half.height };
  }
  const out = makeCanvas(w, h);
  drawRect(ctx2d(out), src, r, w, h);
  return out;
}

/**
 * @param {CanvasRenderingContext2D} ctx @param {Source} src @param {Rect} r @param {number} w @param {number} h
 */
function drawRect(ctx, src, r, w, h) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // Clip the source rect to the image ourselves, so every browser agrees.
  const x0 = Math.max(0, r.x);
  const y0 = Math.max(0, r.y);
  const x1 = Math.min(src.width, r.x + r.width);
  const y1 = Math.min(src.height, r.y + r.height);
  if (x1 <= x0 || y1 <= y0) return;
  const sx = w / r.width;
  const sy = h / r.height;
  ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, (x0 - r.x) * sx, (y0 - r.y) * sy, (x1 - x0) * sx, (y1 - y0) * sy);
}

/**
 * A cleaned copy of a signature photo: dark ink on pure white.
 * @param {Source} source
 * @param {{ threshold: number | null }} opts
 * @returns {{ canvas: HTMLCanvasElement, threshold: number, ink: Rect | null }}
 */
export function cleanSignatureImage(source, opts) {
  const scale = Math.min(1, SIGNATURE_WORK_PX / Math.max(source.width, source.height));
  const c = makeCanvas(source.width * scale, source.height * scale);
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: true }));
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const cleaned = cleanSignature(data.data, c.width, c.height, { threshold: opts.threshold });
  data.data.set(cleaned.rgba);
  ctx.putImageData(data, 0, 0);
  return { canvas: c, threshold: cleaned.threshold, ink: inkBounds(cleaned.rgba, c.width, c.height) };
}

/**
 * Trim to the ink plus padding, at the target aspect, on white.
 * @param {Source} cleaned @param {Rect} ink @param {number} aspect @param {number} pad
 */
export function trimToInk(cleaned, ink, aspect, pad) {
  const r = expandToAspect(ink, aspect, pad);
  return renderCrop(cleaned, r, r.width, r.height);
}

/**
 * @param {HTMLCanvasElement} canvas @param {"jpeg" | "png"} format @param {number} quality
 * @returns {Promise<Blob>}
 */
export function canvasToBlob(canvas, format, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn't encode the image."))), `image/${format}`, quality);
  });
}

/**
 * Encode at a size and quality, with the DPI written in.
 * @param {HTMLCanvasElement} canvas  already at the size to encode
 * @param {"jpeg" | "png"} format @param {number} quality @param {number} dpi
 * @returns {Promise<Uint8Array>}
 */
export async function encodeWithDpi(canvas, format, quality, dpi) {
  const bytes = new Uint8Array(await (await canvasToBlob(canvas, format, quality)).arrayBuffer());
  return format === "jpeg" ? setJpegDpi(bytes, dpi) : setPngDpi(bytes, dpi);
}

/**
 * Render `rect` of `source` at the target and fit it into the byte window.
 * @param {Source} source @param {Rect} rect
 * @param {Target} target
 * @param {{ minBytes: number, maxBytes: number }} win
 * @returns {Promise<import("../core/fit.js").FitResult<Uint8Array> & { blob: Blob }>}
 */
export async function makeFile(source, rect, target, win) {
  /** @type {Map<string, HTMLCanvasElement>} */
  const sized = new Map();
  /** @param {number} w @param {number} h */
  const canvasAt = (w, h) => {
    const key = `${w}x${h}`;
    let c = sized.get(key);
    if (!c) {
      c = renderCrop(source, rect, w, h);
      sized.set(key, c);
    }
    return c;
  };
  const fit = await fitToWindow({
    width: target.width,
    height: target.height,
    minBytes: win.minBytes,
    maxBytes: win.maxBytes,
    minScale: target.minScale,
    lossless: target.format === "png",
    encode: (w, h, q) => encodeWithDpi(canvasAt(w, h), target.format, q, target.dpi),
    bytesOf: (r) => r.length,
  });
  const blob = new Blob([/** @type {BlobPart} */ (fit.result)], { type: `image/${target.format}` });
  return { ...fit, blob };
}
