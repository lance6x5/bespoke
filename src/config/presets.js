/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Presets. Only rules we can tie to an official published source go here,
// each with its source URL and the date it was last checked against that
// source. If a source doesn't state a number (a file size, say), the preset
// leaves it out rather than guess. Rules change: the app always tells people
// to check the form's own instructions.

/**
 * @typedef {"photo" | "signature"} Mode
 * @typedef {"jpeg" | "png"} Format
 * @typedef {{
 *   width: number, height: number,
 *   minKB: number | null, maxKB: number | null,
 *   format: Format, dpi: number,
 *   minScale: number,
 *   mode: Mode,
 * }} Target
 *   width, height: pixels. minScale: how far the size may shrink to meet
 *   maxKB (1: exact size only).
 * @typedef {{
 *   id: string, label: string, summary: string,
 *   target: Target,
 *   source: { title: string, url: string, rule: string },
 *   lastVerified: string,
 *   notes: string[],
 * }} Preset
 *   source.rule: what the source says about the file, in short.
 *   lastVerified: the date the numbers were last checked against the source.
 */

export const RULES_CHANGE_NOTE =
  "Rules change. Check the form's own instructions before you upload, and use Custom if they differ.";

/** @type {readonly Preset[]} */
export const PRESETS = Object.freeze([
  {
    id: "us-visa-ds160",
    label: "US visa photo (DS-160)",
    summary: "Square JPEG, 600×600 to 1200×1200 px, at most 240 KB.",
    // Made at 1200×1200; may shrink to 600×600 (minScale 0.5) to meet 240 KB.
    target: { width: 1200, height: 1200, minKB: null, maxKB: 240, format: "jpeg", dpi: 300, minScale: 0.5, mode: "photo" },
    source: {
      title: "U.S. Department of State, Bureau of Consular Affairs: Photo requirements (digital image)",
      url: "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html",
      rule: "Dimensions: square, minimum 600 × 600 pixels, maximum 1200 × 1200 pixels. Format: JPEG. Size: less than or equal to 240 kB.",
    },
    lastVerified: "2026-11-17",
    notes: [
      "Read 240 kB as 240,000 bytes, the stricter reading.",
      "This sets only the file. The photo itself must also meet the composition rules on the same page (head size, plain white background, no glasses).",
    ],
  },
  {
    id: "india-passport-seva",
    label: "India passport upload (Passport Seva)",
    summary: "630×810 px colour photo. The guideline sets no file size.",
    target: { width: 630, height: 810, minKB: null, maxKB: null, format: "jpeg", dpi: 300, minScale: 1, mode: "photo" },
    source: {
      title: "Passport Seva (Ministry of External Affairs, India): Guidelines for ICAO Compliant Photographs for Passport Applications",
      url: "https://mportal.passportindia.gov.in/pdf/Guidelines_for_ICAO_Compliant_Photographs_for_Passport_Applications.pdf",
      rule: "The photograph should be in color and dimensions should be 630*810 Pixels.",
    },
    lastVerified: "2026-11-30",
    notes: [
      "The guideline gives no file-size limit, so none is set. If the upload screen states one, enter it under Custom.",
      "The guideline also asks for a white background, with the face taking up 80 to 85% of the photo.",
    ],
  },
]);

/** The starting custom target, before anything is remembered. */
export const DEFAULT_CUSTOM = Object.freeze(
  /** @type {Target} */ ({ width: 200, height: 230, minKB: 20, maxKB: 50, format: "jpeg", dpi: 300, minScale: 1, mode: "photo" }),
);

/** @param {string} id */
export function presetById(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}
