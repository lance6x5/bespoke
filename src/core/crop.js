/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Crop math for a frame with a locked aspect. The frame stays fixed on
// screen; the image moves and zooms under it. Pure.
//
// State: the image size, the frame aspect (width / height), a zoom (1 is the
// largest crop that fits the image) and the crop's center in image pixels.

/**
 * @typedef {{ imageWidth: number, imageHeight: number, aspect: number, zoom: number, cx: number, cy: number }} CropState
 * @typedef {{ x: number, y: number, width: number, height: number }} Rect
 */

export const MAX_ZOOM = 10;

/**
 * The largest rect of `aspect` that fits inside the image.
 * @param {number} imageWidth @param {number} imageHeight @param {number} aspect
 * @returns {{ width: number, height: number }}
 */
export function baseCropSize(imageWidth, imageHeight, aspect) {
  if (!(imageWidth > 0 && imageHeight > 0 && aspect > 0)) throw new RangeError("Bad crop input");
  return imageWidth / imageHeight > aspect
    ? { width: imageHeight * aspect, height: imageHeight }
    : { width: imageWidth, height: imageWidth / aspect };
}

/**
 * A centered crop at zoom 1.
 * @param {number} imageWidth @param {number} imageHeight @param {number} aspect
 * @returns {CropState}
 */
export function initialCrop(imageWidth, imageHeight, aspect) {
  return { imageWidth, imageHeight, aspect, zoom: 1, cx: imageWidth / 2, cy: imageHeight / 2 };
}

/**
 * Keep the zoom in range and the crop inside the image.
 * @param {CropState} s
 * @returns {CropState}
 */
export function clampCrop(s) {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, s.zoom));
  const base = baseCropSize(s.imageWidth, s.imageHeight, s.aspect);
  const hw = base.width / zoom / 2;
  const hh = base.height / zoom / 2;
  const cx = Math.min(s.imageWidth - hw, Math.max(hw, s.cx));
  const cy = Math.min(s.imageHeight - hh, Math.max(hh, s.cy));
  return { ...s, zoom, cx, cy };
}

/**
 * The crop rect in image pixels.
 * @param {CropState} s
 * @returns {Rect}
 */
export function cropRect(s) {
  const c = clampCrop(s);
  const base = baseCropSize(c.imageWidth, c.imageHeight, c.aspect);
  const width = base.width / c.zoom;
  const height = base.height / c.zoom;
  return { x: c.cx - width / 2, y: c.cy - height / 2, width, height };
}

/**
 * Drag the image by (dx, dy) screen pixels, with the frame `frameWidth`
 * screen pixels wide. Dragging the image right moves the crop left.
 * @param {CropState} s @param {number} dx @param {number} dy @param {number} frameWidth
 * @returns {CropState}
 */
export function panByScreen(s, dx, dy, frameWidth) {
  const scale = cropRect(s).width / frameWidth; // image px per screen px
  return clampCrop({ ...s, cx: s.cx - dx * scale, cy: s.cy - dy * scale });
}

/**
 * Pan by a fraction of the crop (keyboard: arrows move 5%, Shift 25%).
 * @param {CropState} s @param {number} fx @param {number} fy
 * @returns {CropState}
 */
export function panByFraction(s, fx, fy) {
  const r = cropRect(s);
  return clampCrop({ ...s, cx: s.cx + fx * r.width, cy: s.cy + fy * r.height });
}

/**
 * Zoom by a factor, keeping the image point under (fx, fy) still. fx and fy
 * are fractions of the frame (0.5, 0.5 is the center).
 * @param {CropState} s @param {number} factor @param {number} [fx] @param {number} [fy]
 * @returns {CropState}
 */
export function zoomBy(s, factor, fx = 0.5, fy = 0.5) {
  const before = cropRect(s);
  const px = before.x + fx * before.width;
  const py = before.y + fy * before.height;
  const zoom = Math.min(MAX_ZOOM, Math.max(1, s.zoom * factor));
  const base = baseCropSize(s.imageWidth, s.imageHeight, s.aspect);
  const w = base.width / zoom;
  const h = base.height / zoom;
  return clampCrop({ ...s, zoom, cx: px - (fx - 0.5) * w, cy: py - (fy - 0.5) * h });
}

/**
 * Whether the crop has fewer pixels than the target in either direction,
 * which means enlarging it (softer). Never done silently.
 * @param {Rect} rect @param {number} targetWidth @param {number} targetHeight
 */
export function needsUpscale(rect, targetWidth, targetHeight) {
  return Math.floor(rect.width + 1e-6) < targetWidth || Math.floor(rect.height + 1e-6) < targetHeight;
}

/**
 * Grow `bounds` by `pad` (a fraction of its larger side) and then to `aspect`,
 * keeping it centered. The result may extend past the image; the renderer
 * fills that with white (signatures only).
 * @param {Rect} bounds @param {number} aspect @param {number} pad
 * @returns {Rect}
 */
export function expandToAspect(bounds, aspect, pad) {
  const p = Math.max(bounds.width, bounds.height) * pad;
  let width = bounds.width + 2 * p;
  let height = bounds.height + 2 * p;
  if (width / height > aspect) height = width / aspect;
  else width = height * aspect;
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}
