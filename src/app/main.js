/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Wires the page together: open an image, set the target, crop, make the
// file, download or share. Images live only in memory (ImageBitmap, canvas,
// blob: URLs). Only the last custom settings go to localStorage.

import { PRESETS, DEFAULT_CUSTOM, RULES_CHANGE_NOTE, presetById } from "../config/presets.js";
import { toPixels, kbWindowToBytes, formatKB } from "../core/units.js";
import { cropRect, needsUpscale, initialCrop } from "../core/crop.js";
import { loadSettings, saveSettings } from "../core/settings.js";
import { decodeImageFile } from "../image/decode.js";
import { cleanSignatureImage, trimToInk, makeFile } from "../image/render.js";
import { CropStage } from "../ui/stage.js";
import { VERSION } from "./version.js";

/** @typedef {import("../config/presets.js").Target} Target */
/** @typedef {import("../core/units.js").LengthUnit} LengthUnit */
/** @typedef {import("../image/render.js").Source} Source */

document.getElementById("boot-error")?.remove();

/** @template {HTMLElement} T @param {string} id @returns {T} */
const $ = (id) => /** @type {T} */ (document.getElementById(id));

const el = {
  fileInput: /** @type {HTMLInputElement} */ ($("file-input")),
  cameraInput: /** @type {HTMLInputElement} */ ($("camera-input")),
  drop: $("drop"),
  imageStatus: $("image-status"),
  preset: /** @type {HTMLSelectElement} */ ($("preset")),
  presetInfo: $("preset-info"),
  presetSummary: $("preset-summary"),
  presetSource: /** @type {HTMLAnchorElement} */ ($("preset-source")),
  presetRule: $("preset-rule"),
  presetVerified: $("preset-verified"),
  presetNotes: $("preset-notes"),
  rulesNote: $("rules-note"),
  width: /** @type {HTMLInputElement} */ ($("width")),
  height: /** @type {HTMLInputElement} */ ($("height")),
  unit: /** @type {HTMLSelectElement} */ ($("unit")),
  dpi: /** @type {HTMLInputElement} */ ($("dpi")),
  minKB: /** @type {HTMLInputElement} */ ($("min-kb")),
  maxKB: /** @type {HTMLInputElement} */ ($("max-kb")),
  format: /** @type {HTMLSelectElement} */ ($("format")),
  pxReadout: $("px-readout"),
  ticketW: $("ticket-w"),
  ticketH: $("ticket-h"),
  ticketKB: $("ticket-kb"),
  ticketKBUnit: $("ticket-kb-unit"),
  ticketFormat: $("ticket-format"),
  ticketDpi: $("ticket-dpi"),
  allowShrink: /** @type {HTMLInputElement} */ ($("allow-shrink")),
  allowShrinkLabel: $("allow-shrink-label"),
  targetError: $("target-error"),
  sigOptions: $("signature-options"),
  sigClean: /** @type {HTMLInputElement} */ ($("sig-clean")),
  sigAuto: /** @type {HTMLInputElement} */ ($("sig-auto")),
  sigThreshold: /** @type {HTMLInputElement} */ ($("sig-threshold")),
  sigThresholdValue: $("sig-threshold-value"),
  sigTrim: /** @type {HTMLInputElement} */ ($("sig-trim")),
  sigPad: /** @type {HTMLInputElement} */ ($("sig-pad")),
  sigPadValue: $("sig-pad-value"),
  cropPanel: $("crop-panel"),
  stage: $("stage"),
  stageCanvas: /** @type {HTMLCanvasElement} */ ($("stage-canvas")),
  zoom: /** @type {HTMLInputElement} */ ($("zoom")),
  zoomIn: $("zoom-in"),
  zoomOut: $("zoom-out"),
  cropReset: $("crop-reset"),
  cropReadout: $("crop-readout"),
  upscaleWarning: $("upscale-warning"),
  make: /** @type {HTMLButtonElement} */ ($("make")),
  makeLabel: $("make-label"),
  resultPanel: $("result-panel"),
  resultImg: /** @type {HTMLImageElement} */ ($("result-img")),
  resultStatus: $("result-status"),
  resultMetrics: $("result-metrics"),
  resultProblem: $("result-problem"),
  download: /** @type {HTMLAnchorElement} */ ($("download")),
  downloadLabel: $("download-label"),
  proofW: $("proof-w"),
  proofH: $("proof-h"),
  share: /** @type {HTMLButtonElement} */ ($("share")),
  batchPanel: $("batch-panel"),
  batchIntro: $("batch-intro"),
  batchMake: /** @type {HTMLButtonElement} */ ($("batch-make")),
  batchDownload: /** @type {HTMLButtonElement} */ ($("batch-download")),
  batchClear: $("batch-clear"),
  batchList: $("batch-list"),
};

$("version").textContent = VERSION;
$("ticket-no").textContent = VERSION;
// Decoration: number the inches on the masthead's tape measure.
$("tape-numbers").append(...Array.from({ length: 60 }, (_, i) => Object.assign(document.createElement("span"), { textContent: String(i + 1) })));
el.rulesNote.textContent = RULES_CHANGE_NOTE;

const CUSTOM = "custom";
const CUSTOM_SHRINK = 0.9;

/** @returns {Storage | null} */
function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const app = {
  /** @type {ImageBitmap | null} */
  source: null,
  fileName: "image",
  /** @type {Source | null} */
  working: null,
  /** How far "allow smaller" may go: a preset's own floor, else 10%. */
  shrinkFloor: CUSTOM_SHRINK,
  /** @type {{ threshold: number | null, result: ReturnType<typeof cleanSignatureImage> } | null} */
  cleanCache: null,
  /** @type {string[]} */
  urls: [],
  /** @type {File[]} */
  batch: [],
  /** @type {{ name: string, url: string }[]} */
  batchOutputs: [],
};

const stage = new CropStage(el.stage, el.stageCanvas, () => updateCropReadout());

// ---------- Target ----------

for (const [value, label] of [[CUSTOM, "Custom"], ...PRESETS.map((p) => [p.id, p.label])]) {
  el.preset.append(new Option(label, value));
}

/** @param {Target} t @param {LengthUnit} unit */
function fillTarget(t, unit) {
  el.unit.value = unit;
  el.dpi.value = String(t.dpi);
  if (unit === "px") {
    el.width.value = String(t.width);
    el.height.value = String(t.height);
  } else {
    const per = unit === "in" ? 1 : unit === "cm" ? 2.54 : 25.4;
    el.width.value = String(round((t.width / t.dpi) * per, 3));
    el.height.value = String(round((t.height / t.dpi) * per, 3));
  }
  el.minKB.value = t.minKB == null ? "" : String(t.minKB);
  el.maxKB.value = t.maxKB == null ? "" : String(t.maxKB);
  el.format.value = t.format;
  el.allowShrink.checked = t.minScale < 1;
  app.shrinkFloor = t.minScale < 1 ? t.minScale : CUSTOM_SHRINK;
  setMode(t.mode);
}

/** @param {number} v @param {number} digits */
function round(v, digits) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** @param {"photo" | "signature"} mode */
function setMode(mode) {
  const radio = /** @type {HTMLInputElement} */ (document.querySelector(`input[name="mode"][value="${mode}"]`));
  radio.checked = true;
  el.sigOptions.hidden = mode !== "signature";
}

function currentMode() {
  const r = /** @type {HTMLInputElement | null} */ (document.querySelector('input[name="mode"]:checked'));
  return r?.value === "signature" ? "signature" : "photo";
}

/** @param {string} s */
function optionalNumber(s) {
  return s.trim() === "" ? null : Number(s);
}

/**
 * The target from the form, or an error to show.
 * @returns {{ ok: true, target: Target, unit: LengthUnit } | { ok: false, error: string }}
 */
function readTarget() {
  const unit = /** @type {LengthUnit} */ (el.unit.value);
  const dpi = Number(el.dpi.value);
  const w = Number(el.width.value);
  const h = Number(el.height.value);
  const minKB = optionalNumber(el.minKB.value);
  const maxKB = optionalNumber(el.maxKB.value);
  if (!(w > 0) || !(h > 0)) return { ok: false, error: "Enter a width and height above zero." };
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 65535) return { ok: false, error: "Enter a DPI from 1 to 65535 (300 is common)." };
  const width = toPixels(w, unit, dpi);
  const height = toPixels(h, unit, dpi);
  if (width > 12000 || height > 12000) return { ok: false, error: "That's over 12,000 pixels on a side. Check the size and unit." };
  if (minKB != null && !(minKB >= 0)) return { ok: false, error: "The minimum KB can't be negative." };
  if (maxKB != null && !(maxKB > 0)) return { ok: false, error: "The maximum KB has to be above zero." };
  if (minKB != null && maxKB != null && minKB > maxKB) return { ok: false, error: "The minimum KB is above the maximum KB." };
  const format = el.format.value === "png" ? "png" : "jpeg";
  const minScale = el.allowShrink.checked ? app.shrinkFloor : 1;
  return { ok: true, unit, target: { width, height, minKB, maxKB, format, dpi, minScale, mode: currentMode() } };
}

function showPresetInfo() {
  const p = presetById(el.preset.value);
  el.presetInfo.hidden = !p;
  if (!p) return;
  el.presetSummary.textContent = p.summary;
  el.presetSource.textContent = p.source.title;
  el.presetSource.href = p.source.url;
  el.presetRule.textContent = `It says: “${p.source.rule}”`;
  el.presetVerified.textContent = p.lastVerified;
  el.presetNotes.replaceChildren(...p.notes.map((n) => Object.assign(document.createElement("li"), { textContent: n })));
}

/** After the target changes: readouts, the crop aspect, and saving custom settings. */
function targetChanged() {
  const r = readTarget();
  el.targetError.hidden = r.ok;
  if (!r.ok) {
    el.targetError.textContent = r.error;
    el.pxReadout.textContent = "";
    fillTicket(null);
    return;
  }
  const t = r.target;
  fillTicket(t);
  const kb = kbWindowToBytes(t.minKB, t.maxKB);
  const sizeText = t.minKB == null && t.maxKB == null ? "any file size"
    : t.maxKB == null ? `at least ${t.minKB} KB`
    : t.minKB ? `${t.minKB} to ${t.maxKB} KB` : `at most ${t.maxKB} KB`;
  el.pxReadout.textContent = `Makes ${t.width} × ${t.height} px, ${t.format === "jpeg" ? "JPEG" : "PNG"}, ${sizeText}` +
    (kb.minBytes || kb.maxBytes !== Infinity ? ` (${bytesRange(kb.minBytes, kb.maxBytes)})` : "") + ".";
  const minW = Math.round(t.width * app.shrinkFloor);
  const minH = Math.round(t.height * app.shrinkFloor);
  el.allowShrinkLabel.textContent = `If needed, go as small as ${minW} × ${minH} px to stay under the maximum`;
  if (el.preset.value === CUSTOM) saveSettings(storage(), { ...t, unit: r.unit, minScale: el.allowShrink.checked ? app.shrinkFloor : 1 });
  hideResult();
  applyAspect();
}

/**
 * The measurement ticket: the target's numbers, large. A visual copy of the
 * px readout (which is what screen readers hear).
 * @param {Target | null} t
 */
function fillTicket(t) {
  const dash = "–";
  el.ticketW.textContent = t ? String(t.width) : dash;
  el.ticketH.textContent = t ? String(t.height) : dash;
  el.ticketKB.textContent = !t ? dash
    : t.minKB == null && t.maxKB == null ? "any"
    : t.maxKB == null ? `≥ ${t.minKB}`
    : t.minKB ? `${t.minKB}–${t.maxKB}` : `≤ ${t.maxKB}`;
  el.ticketKBUnit.hidden = !t || (t.minKB == null && t.maxKB == null);
  el.ticketFormat.textContent = t ? (t.format === "jpeg" ? "JPEG" : "PNG") : dash;
  el.ticketDpi.textContent = t ? `at ${t.dpi} dpi` : "";
  stage.measure = t ? { width: t.width, height: t.height } : null;
}

/** @param {number} min @param {number} max */
function bytesRange(min, max) {
  const f = (/** @type {number} */ n) => n.toLocaleString("en-US");
  return max === Infinity ? `at least ${f(min)} bytes` : `${f(min)} to ${f(max)} bytes`;
}

// Editing any field turns a preset into Custom, keeping the numbers.
for (const input of [el.width, el.height, el.dpi, el.minKB, el.maxKB, el.format, el.unit, el.allowShrink]) {
  input.addEventListener("change", () => {
    if (el.preset.value !== CUSTOM) {
      el.preset.value = CUSTOM;
      showPresetInfo();
    }
    targetChanged();
  });
}
for (const input of [el.width, el.height, el.dpi, el.minKB, el.maxKB]) input.addEventListener("input", () => targetChanged());

// Switching units converts the numbers, so the size stays the same.
let lastUnit = /** @type {LengthUnit} */ ("px");
el.unit.addEventListener("focus", () => (lastUnit = /** @type {LengthUnit} */ (el.unit.value)));
el.unit.addEventListener("change", () => {
  const dpi = Number(el.dpi.value) || 300;
  const to = /** @type {LengthUnit} */ (el.unit.value);
  for (const input of [el.width, el.height]) {
    const v = Number(input.value);
    if (!(v > 0)) continue;
    const px = toPixels(v, lastUnit, dpi);
    input.value = String(to === "px" ? px : round((px / dpi) * (to === "in" ? 1 : to === "cm" ? 2.54 : 25.4), 3));
  }
  lastUnit = to;
  targetChanged();
});

el.preset.addEventListener("change", () => {
  const p = presetById(el.preset.value);
  if (p) fillTarget(p.target, "px");
  else {
    const saved = loadSettings(storage());
    fillTarget(saved ?? DEFAULT_CUSTOM, saved?.unit ?? "px");
  }
  lastUnit = /** @type {LengthUnit} */ (el.unit.value);
  showPresetInfo();
  targetChanged();
  rebuildWorking();
});

for (const radio of document.querySelectorAll('input[name="mode"]')) {
  radio.addEventListener("change", () => {
    setMode(currentMode());
    if (el.preset.value !== CUSTOM) {
      el.preset.value = CUSTOM;
      showPresetInfo();
    }
    targetChanged();
    rebuildWorking();
  });
}

// ---------- Signature options ----------

function updateSigLabels() {
  el.sigThreshold.disabled = !el.sigAuto.checked ? false : true;
  el.sigThresholdValue.textContent = el.sigAuto.checked ? "(automatic)" : el.sigThreshold.value;
  el.sigPadValue.textContent = `${el.sigPad.value}%`;
  el.sigPad.disabled = !el.sigTrim.checked;
}
el.sigThreshold.addEventListener("input", updateSigLabels);
el.sigPad.addEventListener("input", updateSigLabels);
for (const input of [el.sigClean, el.sigAuto, el.sigThreshold, el.sigTrim, el.sigPad]) {
  input.addEventListener("change", () => {
    updateSigLabels();
    hideResult();
    rebuildWorking();
  });
}

// ---------- Image ----------

/** @param {FileList | File[] | null} list */
async function openFiles(list) {
  const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i.test(f.name));
  if (!files.length) {
    el.imageStatus.textContent = "That isn't an image file. Try a JPG or PNG.";
    return;
  }
  if (files.length > 1) return openBatch(files);
  el.batchPanel.hidden = true;
  const file = files[0];
  el.imageStatus.textContent = `Opening ${file.name}…`;
  try {
    const bmp = await decodeImageFile(file);
    app.source?.close();
    app.source = bmp;
    app.cleanCache = null;
    app.fileName = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
    el.imageStatus.textContent = `${file.name || "Photo"}: ${bmp.width} × ${bmp.height} px.`;
    el.cropPanel.hidden = false;
    hideResult();
    rebuildWorking();
  } catch (err) {
    el.imageStatus.textContent = err instanceof Error ? err.message : String(err);
  }
}

el.fileInput.addEventListener("change", () => {
  openFiles(el.fileInput.files);
  el.fileInput.value = "";
});
el.cameraInput.addEventListener("change", () => {
  openFiles(el.cameraInput.files);
  el.cameraInput.value = "";
});
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  el.drop.classList.add("over");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) el.drop.classList.remove("over");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  el.drop.classList.remove("over");
  openFiles(e.dataTransfer?.files ?? null);
});

/** The target aspect, or null while the target is invalid. */
function aspect() {
  const r = readTarget();
  return r.ok ? r.target.width / r.target.height : null;
}

/**
 * The image to crop for a source: as is (photo), or cleaned and trimmed
 * (signature).
 * @param {ImageBitmap} source @param {number} a  aspect
 * @returns {Source}
 */
function workingFor(source, a, cache = true) {
  if (currentMode() !== "signature") return source;
  const threshold = el.sigAuto.checked ? null : Number(el.sigThreshold.value);
  let cleaned = cache && app.cleanCache && app.cleanCache.threshold === threshold ? app.cleanCache.result : null;
  if (!cleaned) {
    cleaned = cleanSignatureImage(source, { threshold });
    if (cache) app.cleanCache = { threshold, result: cleaned };
  }
  if (cache && el.sigAuto.checked) {
    el.sigThreshold.value = String(Math.round(cleaned.threshold));
  }
  const base = el.sigClean.checked ? cleaned.canvas : source;
  if (!el.sigTrim.checked || !cleaned.ink) return base;
  const k = base.width / cleaned.canvas.width;
  const ink = { x: cleaned.ink.x * k, y: cleaned.ink.y * k, width: cleaned.ink.width * k, height: cleaned.ink.height * k };
  return trimToInk(base, ink, a, Number(el.sigPad.value) / 100);
}

function rebuildWorking() {
  if (!app.source) return;
  const a = aspect();
  if (!a) return;
  app.working = workingFor(app.source, a);
  stage.setImage(app.working, a);
}

/** The aspect changed: trimmed signatures are rebuilt; photos keep the crop. */
function applyAspect() {
  if (!app.source || !app.working) return;
  const a = aspect();
  if (!a) return;
  if (currentMode() === "signature" && el.sigTrim.checked) return rebuildWorking();
  if (stage.state && Math.abs(stage.state.aspect - a) > 1e-9) stage.setImage(app.working, a, true);
}

// ---------- Crop ----------

function updateCropReadout() {
  const s = stage.state;
  if (!s) return;
  el.zoom.value = String(s.zoom);
  const r = cropRect(s);
  el.cropReadout.textContent = `Crop: ${Math.floor(r.width)} × ${Math.floor(r.height)} px · zoom ${s.zoom.toFixed(2)}×`;
  const t = readTarget();
  if (t.ok && needsUpscale(r, t.target.width, t.target.height)) {
    el.upscaleWarning.hidden = false;
    el.upscaleWarning.textContent = `The crop is only ${Math.floor(r.width)} × ${Math.floor(r.height)} px, smaller than the ${t.target.width} × ${t.target.height} px target, so it will be enlarged and may look soft. Zoom out, or use a larger image.`;
  } else {
    el.upscaleWarning.hidden = true;
  }
  hideResult();
}

el.zoom.addEventListener("input", () => stage.setZoom(Number(el.zoom.value)));
el.zoomIn.addEventListener("click", () => stage.zoomBy(1.15));
el.zoomOut.addEventListener("click", () => stage.zoomBy(1 / 1.15));
el.cropReset.addEventListener("click", () => stage.reset());

// ---------- Make the file ----------

function hideResult() {
  el.resultPanel.hidden = true;
}

/** @param {string} url */
function track(url) {
  app.urls.push(url);
  return url;
}
function revokeAll() {
  for (const u of app.urls) URL.revokeObjectURL(u);
  app.urls = [];
}

/** @param {Target} t */
function extension(t) {
  return t.format === "jpeg" ? "jpg" : "png";
}

el.make.addEventListener("click", async () => {
  const r = readTarget();
  if (!r.ok || !app.working || !stage.state) return;
  const t = r.target;
  el.make.disabled = true;
  el.makeLabel.textContent = "Making the file…";
  try {
    const win = kbWindowToBytes(t.minKB, t.maxKB);
    const res = await makeFile(app.working, cropRect(stage.state), t, win);
    showResult(res, t, win);
  } catch (err) {
    el.resultPanel.hidden = false;
    el.resultStatus.className = "error";
    el.resultStatus.textContent = err instanceof Error ? err.message : String(err);
  } finally {
    el.make.disabled = false;
    el.makeLabel.textContent = "Make the file";
  }
});

/**
 * @param {Awaited<ReturnType<typeof makeFile>>} res
 * @param {Target} t
 * @param {{ minBytes: number, maxBytes: number }} win
 */
function showResult(res, t, win) {
  revokeAll();
  const url = track(URL.createObjectURL(res.blob));
  const name = `${app.fileName}-${res.width}x${res.height}.${extension(t)}`;
  el.resultImg.src = url;
  el.resultImg.alt = `The finished file, ${res.width} by ${res.height} pixels`;
  el.download.href = url;
  el.download.download = name;
  el.downloadLabel.textContent = res.ok ? `Download ${name}` : `Download anyway`;
  el.proofW.textContent = `${res.width} px`;
  el.proofH.textContent = `${res.height} px`;

  const sizeRule = describeWindow(t);
  el.resultStatus.className = res.ok ? (res.scaled ? "warn" : "pass") : "error";
  el.resultStatus.textContent = res.ok
    ? `Fits: ${formatKB(res.bytes)}, ${sizeRule}.` + (res.scaled ? ` Made at ${res.width} × ${res.height} px, smaller than ${t.width} × ${t.height}, to stay under the maximum. Check that the form accepts this size.` : "")
    : `Doesn't fit: ${formatKB(res.bytes)}, but the form wants ${sizeRule}.`;

  const rows = [
    ["Size", `${res.width} × ${res.height} px`],
    ["File", `${formatKB(res.bytes)} (${res.bytes.toLocaleString("en-US")} bytes)`],
    ["Allowed", win.minBytes || win.maxBytes !== Infinity ? bytesRange(win.minBytes, win.maxBytes) : "any size"],
    ["Quality", t.format === "png" ? "lossless (PNG)" : `${Math.round(res.quality * 100)}% (JPEG)`],
    ["DPI", String(t.dpi)],
  ];
  el.resultMetrics.replaceChildren(...rows.flatMap(([k, v]) => [
    Object.assign(document.createElement("dt"), { textContent: k }),
    Object.assign(document.createElement("dd"), { textContent: v }),
  ]));

  el.resultProblem.hidden = res.ok;
  if (!res.ok) el.resultProblem.replaceChildren(...problemHelp(res, t));

  const file = new File([res.blob], name, { type: res.blob.type });
  const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  el.share.hidden = !canShare;
  el.share.onclick = () => {
    navigator.share({ files: [file], title: name }).catch(() => {});
  };
  el.resultPanel.hidden = false;
  el.resultStatus.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** @param {Target} t */
function describeWindow(t) {
  if (t.minKB == null && t.maxKB == null) return "with no size limit";
  if (t.maxKB == null) return `at least ${t.minKB} KB`;
  return t.minKB ? `between ${t.minKB} and ${t.maxKB} KB` : `at most ${t.maxKB} KB`;
}

/**
 * Explanation and padding-free ways out.
 * @param {{ reason: import("../core/fit.js").FitProblem | null, bytes: number, width: number, height: number }} res
 * @param {Target} t
 * @returns {HTMLElement[]}
 */
function problemHelp(res, t) {
  const p = (/** @type {string} */ text) => Object.assign(document.createElement("p"), { textContent: text });
  const out = [];
  /** @type {[string, () => void][]} */
  const fixes = [];
  if (res.reason === "too-small") {
    out.push(p(`Even at the best ${t.format === "png" ? "PNG" : "JPEG quality (100%)"}, this image makes only ${formatKB(res.bytes)}, under the ${t.minKB} KB minimum. Many forms reject files under their minimum, so it's worth fixing.`));
    out.push(p("Bespoke won't stuff the file with hidden filler bytes to reach the minimum: some portals check for that, and it changes nothing anyone can see. Instead, try one of these:"));
    if (t.format === "jpeg") fixes.push(["Use PNG instead (if the form accepts PNG)", () => { el.format.value = "png"; el.format.dispatchEvent(new Event("change")); el.make.click(); }]);
    if (t.mode === "signature" && el.sigClean.checked) fixes.push(["Keep the paper's texture (turn off cleanup)", () => { el.sigClean.checked = false; el.sigClean.dispatchEvent(new Event("change")); el.make.click(); }]);
    out.push(p("If the form allows a range of pixel sizes, a larger width and height also makes a larger file. A photo with more detail (less plain background) does too."));
  } else if (res.reason === "too-big") {
    out.push(p(`Even at the lowest quality, the file is ${formatKB(res.bytes)}, over the ${t.maxKB} KB maximum.`));
    if (t.format === "png") fixes.push(["Use JPEG instead", () => { el.format.value = "jpeg"; el.format.dispatchEvent(new Event("change")); el.make.click(); }]);
    if (!el.allowShrink.checked) fixes.push(["Allow a slightly smaller size", () => { el.allowShrink.checked = true; el.allowShrink.dispatchEvent(new Event("change")); el.make.click(); }]);
    out.push(p("A plainer background, or a crop with less fine detail, also makes a smaller file."));
  } else {
    out.push(p(`The size window is so narrow that no quality setting lands inside it: the closest under the maximum is ${formatKB(res.bytes)}. If the form allows, widen the window a little, or change the size.`));
  }
  if (fixes.length) {
    const div = document.createElement("div");
    div.className = "actions row";
    for (const [label, fn] of fixes) {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "btn", textContent: label });
      b.addEventListener("click", fn);
      div.append(b);
    }
    out.push(div);
  }
  return out;
}

// ---------- Batch ----------

/** @param {File[]} files */
function openBatch(files) {
  app.batch = files;
  el.batchPanel.hidden = false;
  el.batchIntro.textContent = `${files.length} images. Each is centered and cropped to the target, then fitted to the size window. To place the crop yourself, open images one at a time.`;
  el.batchList.replaceChildren(...files.map((f) => Object.assign(document.createElement("li"), { textContent: f.name })));
  el.batchDownload.disabled = true;
  el.imageStatus.textContent = `${files.length} images ready for the batch below.`;
  el.batchPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

el.batchMake.addEventListener("click", async () => {
  const r = readTarget();
  if (!r.ok) return;
  const t = r.target;
  const win = kbWindowToBytes(t.minKB, t.maxKB);
  el.batchMake.disabled = true;
  for (const o of app.batchOutputs) URL.revokeObjectURL(o.url);
  app.batchOutputs = [];
  const items = /** @type {HTMLLIElement[]} */ ([...el.batchList.children]);
  let i = 0;
  for (const file of app.batch) {
    const li = items[i++];
    li.textContent = `${file.name}: working…`;
    try {
      const bmp = await decodeImageFile(file);
      const work = workingFor(bmp, t.width / t.height, false);
      const res = await makeFile(work, cropRect(initialCrop(work.width, work.height, t.width / t.height)), t, win);
      bmp.close();
      const base = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
      const name = `${base}-${res.width}x${res.height}.${extension(t)}`;
      const url = URL.createObjectURL(res.blob);
      app.batchOutputs.push({ name, url });
      const a = Object.assign(document.createElement("a"), { href: url, download: name, className: "btn quiet", textContent: `Download ${name}` });
      const mark = res.ok ? "✓" : "×";
      const why = res.ok ? "" : res.reason === "too-small" ? " · under the minimum" : res.reason === "too-big" ? " · over the maximum" : " · outside the window";
      li.replaceChildren(
        Object.assign(document.createElement("span"), { className: res.ok ? "pass" : "error-plain", textContent: `${mark} ` }),
        `${file.name}: ${res.width} × ${res.height} px, ${formatKB(res.bytes)}${t.format === "jpeg" ? `, quality ${Math.round(res.quality * 100)}%` : ""}${why} `,
        a,
      );
    } catch (err) {
      li.textContent = `× ${file.name}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  el.batchMake.disabled = false;
  el.batchDownload.disabled = app.batchOutputs.length === 0;
});

el.batchDownload.addEventListener("click", async () => {
  for (const o of app.batchOutputs) {
    const a = Object.assign(document.createElement("a"), { href: o.url, download: o.name });
    document.body.append(a);
    a.click();
    a.remove();
    // Browsers drop rapid-fire downloads; space them out a little.
    await new Promise((r) => setTimeout(r, 350));
  }
});

el.batchClear.addEventListener("click", () => {
  for (const o of app.batchOutputs) URL.revokeObjectURL(o.url);
  app.batchOutputs = [];
  app.batch = [];
  el.batchList.replaceChildren();
  el.batchPanel.hidden = true;
});

// ---------- Start ----------

const saved = loadSettings(storage());
el.preset.value = CUSTOM;
fillTarget(saved ?? DEFAULT_CUSTOM, saved?.unit ?? "px");
lastUnit = /** @type {LengthUnit} */ (el.unit.value);
showPresetInfo();
updateSigLabels();
targetChanged();

// The crop stage paints with the theme's colors: repaint when the theme or
// the fonts change.
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => stage.restyle());
document.fonts?.ready.then(() => stage.restyle());

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !new URLSearchParams(location.search).has("nosw")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// For tests and debugging: the app's state, read-only use.
/** @type {any} */ (window).__bespoke = { app, stage, readTarget };
