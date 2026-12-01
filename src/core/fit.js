/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Land a file inside a byte window. Pure: the encoder is passed in, so Node
// can test the search with a fake one. Strategy:
//   1. At the target size, the highest JPEG quality (at least
//      PREFERRED_FLOOR) whose file is at most maxBytes. Higher quality means
//      a bigger file, so a binary search finds it.
//   2. Only if that fails and the target allows it: slightly smaller sizes,
//      same aspect, down to minScale.
//   3. Last resort: lower quality, down to ABSOLUTE_FLOOR, at the smallest
//      allowed size.
// If the file is too small even at quality 1.0, say so. Never pad the file.

/**
 * @template R
 * @typedef {(width: number, height: number, quality: number) => Promise<R>} Encode
 */

/**
 * @typedef {"too-small" | "too-big" | "gap"} FitProblem
 *   gap: the window is so narrow that one quality step jumps right over it.
 */

/**
 * @template R
 * @typedef {{ ok: boolean, reason: FitProblem | null, width: number, height: number,
 *   quality: number, bytes: number, scaled: boolean, result: R }} FitResult
 */

/** @typedef {{ width: number, height: number }} Size */

export const PREFERRED_FLOOR = 0.5;
export const ABSOLUTE_FLOOR = 0.05;
/** Quality when there is no maximum: high, without wasting bytes. */
export const UNCAPPED_QUALITY = 0.92;
const ITERATIONS = 10;
const SCALE_STEP = 0.95;

/**
 * Sizes to try, largest first: the target, then 5% steps down to minScale.
 * @param {number} width @param {number} height @param {number} minScale
 * @returns {Size[]}
 */
export function downscaleSteps(width, height, minScale) {
  /** @type {Size[]} */
  const out = [{ width, height }];
  if (!(minScale < 1)) return out;
  /** @param {number} s */
  const sized = (s) => ({ width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) });
  for (let s = SCALE_STEP; s > minScale + 1e-9; s *= SCALE_STEP) out.push(sized(s));
  const last = sized(minScale);
  const tail = out[out.length - 1];
  if (tail.width !== last.width || tail.height !== last.height) out.push(last);
  return out;
}

/**
 * @template R
 * @typedef {{ quality: number, result: R }} Probe
 */

/**
 * Highest quality in [lo, hi] whose file lands in [minBytes, maxBytes].
 * @template R
 * @param {(q: number) => Promise<R>} encodeAt
 * @param {(r: R) => number} bytesOf
 * @param {number} minBytes @param {number} maxBytes @param {number} lo @param {number} hi
 * @returns {Promise<{ fit: Probe<R> | null, under: Probe<R> | null, low: Probe<R> }>}
 *   fit: in the window. under: the highest quality at or under maxBytes
 *   (maybe below minBytes). low: the encoding at `lo`.
 */
async function searchQuality(encodeAt, bytesOf, minBytes, maxBytes, lo, hi) {
  const top = { quality: hi, result: await encodeAt(hi) };
  const topBytes = bytesOf(top.result);
  if (topBytes <= maxBytes) return { fit: topBytes >= minBytes ? top : null, under: top, low: top };
  const low = { quality: lo, result: await encodeAt(lo) };
  const lowBytes = bytesOf(low.result);
  if (lowBytes > maxBytes) return { fit: null, under: null, low };
  /** @type {Probe<R> | null} */
  let fit = lowBytes >= minBytes ? low : null;
  let under = low;
  let a = lo;
  let b = hi;
  for (let i = 0; i < ITERATIONS; i++) {
    const q = (a + b) / 2;
    const r = await encodeAt(q);
    const n = bytesOf(r);
    if (n <= maxBytes) {
      a = q;
      under = { quality: q, result: r };
      if (n >= minBytes) fit = under;
    } else {
      b = q;
    }
  }
  return { fit, under, low };
}

/**
 * @template R
 * @param {{
 *   width: number, height: number,
 *   minBytes: number, maxBytes: number,
 *   minScale?: number,
 *   lossless?: boolean,
 *   encode: Encode<R>, bytesOf: (r: R) => number,
 * }} o
 *   minScale: 1 (the default) means the exact size only. lossless: PNG, where
 *   quality is ignored and each size is encoded once.
 * @returns {Promise<FitResult<R>>}
 */
export async function fitToWindow(o) {
  const { minBytes, maxBytes, bytesOf } = o;
  if (!(minBytes <= maxBytes)) throw new RangeError("minBytes is above maxBytes");
  const sizes = downscaleSteps(o.width, o.height, o.minScale ?? 1);
  const full = sizes[0];

  /**
   * @param {Size} s @param {number} quality @param {R} result @param {FitProblem | null} reason
   * @returns {FitResult<R>}
   */
  const done = (s, quality, result, reason) => ({
    ok: reason === null, reason, width: s.width, height: s.height, quality,
    bytes: bytesOf(result), scaled: s !== full, result,
  });

  if (o.lossless) {
    /** @type {{ s: Size, r: R } | null} */
    let last = null;
    for (const s of sizes) {
      const r = await o.encode(s.width, s.height, 1);
      const n = bytesOf(r);
      if (n < minBytes) return done(s, 1, r, last ? "gap" : "too-small");
      if (n <= maxBytes) return done(s, 1, r, null);
      last = { s, r };
    }
    const l = /** @type {{ s: Size, r: R }} */ (last);
    return done(l.s, 1, l.r, "too-big");
  }

  /** @param {Size} s */
  const at = (s) => (/** @type {number} */ q) => o.encode(s.width, s.height, q);

  if (maxBytes === Infinity) {
    const r = await o.encode(full.width, full.height, UNCAPPED_QUALITY);
    if (bytesOf(r) >= minBytes) return done(full, UNCAPPED_QUALITY, r, null);
  }

  // Too small even at the best quality? Then nothing here can help.
  const best = await o.encode(full.width, full.height, 1);
  const bestBytes = bytesOf(best);
  if (bestBytes < minBytes) return done(full, 1, best, "too-small");
  if (bestBytes <= maxBytes) return done(full, 1, best, null);

  /** @type {{ s: Size, probe: Probe<R> } | null} */
  let gap = null;
  for (const s of sizes) {
    const r = await searchQuality(at(s), bytesOf, minBytes, maxBytes, PREFERRED_FLOOR, 1);
    if (r.fit) return done(s, r.fit.quality, r.fit.result, null);
    if (r.under && !gap) gap = { s, probe: r.under };
  }
  const smallest = sizes[sizes.length - 1];
  const r = await searchQuality(at(smallest), bytesOf, minBytes, maxBytes, ABSOLUTE_FLOOR, PREFERRED_FLOOR);
  if (r.fit) return done(smallest, r.fit.quality, r.fit.result, null);
  if (gap) return done(gap.s, gap.probe.quality, gap.probe.result, "gap");
  if (r.under) return done(smallest, r.under.quality, r.under.result, "gap");
  return done(smallest, ABSOLUTE_FLOOR, r.low.result, "too-big");
}
