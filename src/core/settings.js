/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Remember the last custom target. Settings only: numbers and choices, never
// images. The storage is passed in so Node can test this with a fake.

/**
 * @typedef {import("../config/presets.js").Target} Target
 * @typedef {{ getItem(k: string): string | null, setItem(k: string, v: string): void }} KeyValueStore
 * @typedef {Target & { unit: import("./units.js").LengthUnit }} CustomSettings
 */

export const STORAGE_KEY = "bespoke.custom.v1";

const UNITS = ["px", "cm", "mm", "in"];

/**
 * A clean copy of `value` if it's a valid target, else null.
 * @param {unknown} value
 * @returns {CustomSettings | null}
 */
export function validateSettings(value) {
  if (!value || typeof value !== "object") return null;
  const v = /** @type {Record<string, unknown>} */ (value);
  /** @param {unknown} n @param {number} lo @param {number} hi */
  const num = (n, lo, hi) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
  /** @param {unknown} n */
  const optKB = (n) => n === null || num(n, 0, 1_000_000);
  if (!num(v.width, 1, 20000) || !num(v.height, 1, 20000)) return null;
  if (!optKB(v.minKB) || !optKB(v.maxKB)) return null;
  if (typeof v.minKB === "number" && typeof v.maxKB === "number" && v.minKB > v.maxKB) return null;
  if (v.format !== "jpeg" && v.format !== "png") return null;
  if (!num(v.dpi, 1, 65535) || !Number.isInteger(v.dpi)) return null;
  if (!num(v.minScale, 0.1, 1)) return null;
  if (v.mode !== "photo" && v.mode !== "signature") return null;
  const unit = UNITS.includes(/** @type {string} */ (v.unit)) ? /** @type {import("./units.js").LengthUnit} */ (v.unit) : "px";
  return {
    width: /** @type {number} */ (v.width), height: /** @type {number} */ (v.height),
    minKB: /** @type {number | null} */ (v.minKB), maxKB: /** @type {number | null} */ (v.maxKB),
    format: v.format, dpi: /** @type {number} */ (v.dpi), minScale: /** @type {number} */ (v.minScale),
    mode: v.mode, unit,
  };
}

/**
 * @param {KeyValueStore | null} store
 * @returns {CustomSettings | null}
 */
export function loadSettings(store) {
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    return raw ? validateSettings(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * @param {KeyValueStore | null} store
 * @param {CustomSettings} settings
 * @returns {boolean} Whether it was saved.
 */
export function saveSettings(store, settings) {
  const clean = validateSettings(settings);
  if (!store || !clean) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false; // Private browsing or storage full: just don't remember.
  }
}
