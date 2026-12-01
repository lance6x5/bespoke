/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Unit conversions for targets: physical sizes at a DPI to pixels, and KB
// windows to byte windows. Pure.

/** @typedef {"px" | "cm" | "mm" | "in"} LengthUnit */

export const CM_PER_IN = 2.54;

/**
 * Pixels for a length at a DPI (rounded to the nearest pixel, at least 1).
 * @param {number} value
 * @param {LengthUnit} unit
 * @param {number} dpi
 */
export function toPixels(value, unit, dpi) {
  if (!(value > 0)) throw new RangeError(`Bad length: ${value}`);
  if (unit === "px") return Math.max(1, Math.round(value));
  if (!(dpi > 0)) throw new RangeError(`Bad DPI: ${dpi}`);
  const inches = unit === "in" ? value : unit === "cm" ? value / CM_PER_IN : value / (CM_PER_IN * 10);
  return Math.max(1, Math.round(inches * dpi));
}

/**
 * The length in `unit` that `px` pixels cover at a DPI.
 * @param {number} px
 * @param {LengthUnit} unit
 * @param {number} dpi
 */
export function fromPixels(px, unit, dpi) {
  if (unit === "px") return px;
  const inches = px / dpi;
  return unit === "in" ? inches : unit === "cm" ? inches * CM_PER_IN : inches * CM_PER_IN * 10;
}

/**
 * A form's "min KB to max KB" as bytes. Forms rarely say whether 1 KB is 1000
 * or 1024 bytes, so read both ends the strict way: the minimum as 1024-byte
 * KB (more bytes) and the maximum as 1000-byte KB (fewer bytes). A file in
 * this window passes under either reading. If that leaves no room (say
 * "50 to 50 KB"), fall back to 1024 for both ends.
 * @param {number | null} minKB  null or 0: no minimum
 * @param {number | null} maxKB  null: no maximum
 * @returns {{ minBytes: number, maxBytes: number }}
 */
export function kbWindowToBytes(minKB, maxKB) {
  if (minKB != null && (!Number.isFinite(minKB) || minKB < 0)) throw new RangeError(`Bad minimum KB: ${minKB}`);
  if (maxKB != null && (!Number.isFinite(maxKB) || maxKB <= 0)) throw new RangeError(`Bad maximum KB: ${maxKB}`);
  if (minKB != null && maxKB != null && minKB > maxKB) throw new RangeError("The minimum KB is above the maximum");
  let minBytes = minKB ? Math.ceil(minKB * 1024) : 0;
  let maxBytes = maxKB == null ? Infinity : Math.floor(maxKB * 1000);
  if (minBytes > maxBytes) {
    minBytes = Math.ceil(/** @type {number} */ (minKB) * 1024);
    maxBytes = Math.floor(/** @type {number} */ (maxKB) * 1024);
  }
  return { minBytes, maxBytes };
}

/**
 * "37.4 KB" (1 KB = 1024 bytes; one decimal under 100 KB).
 * @param {number} bytes
 */
export function formatKB(bytes) {
  const kb = bytes / 1024;
  return `${kb < 100 ? kb.toFixed(1) : Math.round(kb)} KB`;
}
