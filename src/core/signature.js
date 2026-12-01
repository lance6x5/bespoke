/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Clean a photographed signature to dark ink on pure white. Pure: works on
// RGBA byte arrays, so Node can test it on tiny images.
//   1. Luminance per pixel.
//   2. Flatten uneven lighting: divide by a blurred copy (the paper's
//      brightness around each pixel), so a shadow across the page doesn't
//      turn into ink.
//   3. Threshold (Otsu's method unless the user sets one): paper becomes
//      pure white; ink becomes black, with a short ramp at the edge so
//      strokes stay smooth instead of jagged.

/**
 * Rec. 601 luma of each pixel, 0 to 255.
 * @param {Uint8ClampedArray | Uint8Array} rgba
 * @returns {Float32Array}
 */
export function luminance(rgba) {
  const n = rgba.length / 4;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return out;
}

/**
 * Mean over a (2r+1)² box, edges clamped, using a summed-area table.
 * @param {Float32Array} v @param {number} w @param {number} h @param {number} r
 * @returns {Float32Array}
 */
export function boxBlur(v, w, h, r) {
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += v[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const sum = sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
      out[y * w + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/**
 * Divide out the local paper brightness: paper goes to about 255 everywhere.
 * @param {Float32Array} lum @param {number} w @param {number} h
 * @returns {Float32Array}
 */
export function flattenLighting(lum, w, h) {
  const r = Math.max(2, Math.round(Math.min(w, h) / 12));
  const bg = boxBlur(lum, w, h, r);
  const out = new Float32Array(lum.length);
  for (let i = 0; i < lum.length; i++) out[i] = Math.min(255, (lum[i] / Math.max(1, bg[i])) * 255);
  return out;
}

/**
 * Otsu's threshold on 0..255 values: the split that best separates two groups.
 * @param {Float32Array | number[]} values
 * @returns {number}
 */
export function otsuThreshold(values) {
  const hist = new Array(256).fill(0);
  for (const v of values) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
  const total = values.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestLo = 128;
  let bestHi = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best * (1 + 1e-9)) {
      best = between;
      bestLo = bestHi = t;
    } else if (between >= best * (1 - 1e-9)) {
      bestHi = t;
    }
  }
  // Clear groups leave a run of equally good splits (the empty levels between
  // them): take its middle, so ink sits well clear of the threshold.
  return (bestLo + bestHi) / 2 + 0.5;
}

/** Width of the anti-aliasing ramp below the threshold, in levels. */
export const EDGE = 24;

/**
 * @param {Uint8ClampedArray | Uint8Array} rgba
 * @param {number} w @param {number} h
 * @param {{ threshold?: number | null, flatten?: boolean }} [opts]
 *   threshold: 0..255 on the flattened luminance; null or missing: automatic.
 * @returns {{ rgba: Uint8ClampedArray, threshold: number }} New pixels (gray, opaque).
 */
export function cleanSignature(rgba, w, h, opts = {}) {
  const lum0 = luminance(rgba);
  // Transparent pixels count as paper.
  for (let i = 0; i < lum0.length; i++) if (rgba[i * 4 + 3] < 128) lum0[i] = 255;
  const lum = opts.flatten === false ? lum0 : flattenLighting(lum0, w, h);
  let t = opts.threshold ?? otsuThreshold(lum);
  // A blank page has no second group: Otsu would split paper noise. Keep
  // the threshold well below paper white in that case.
  if (opts.threshold == null) t = Math.min(t, 230);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < lum.length; i++) {
    const v = lum[i];
    const g = v >= t ? 255 : v <= t - EDGE ? 0 : Math.round(((v - (t - EDGE)) / EDGE) * 255);
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = g;
    out[i * 4 + 3] = 255;
  }
  return { rgba: out, threshold: t };
}

/**
 * Bounds of the ink (pixels darker than `cutoff`), or null for a blank page.
 * @param {Uint8ClampedArray | Uint8Array} rgba @param {number} w @param {number} h @param {number} [cutoff]
 * @returns {{ x: number, y: number, width: number, height: number } | null}
 */
export function inkBounds(rgba, w, h, cutoff = 160) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4] < cutoff) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
