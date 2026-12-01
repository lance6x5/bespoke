/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The crop stage: a fixed frame with the target aspect, and the image under
// it. Drag (mouse, touch, pen), pinch, wheel and keyboard all move or zoom the
// image. The crop state lives in src/core/crop.js; this only draws and
// translates input.

import { clampCrop, cropRect, initialCrop, panByFraction, panByScreen, zoomBy } from "../core/crop.js";

/** @typedef {import("../core/crop.js").CropState} CropState */
/** @typedef {import("../image/render.js").Source} Source */

const MARGIN = 20;

export class CropStage {
  /**
   * @param {HTMLElement} el  focusable container
   * @param {HTMLCanvasElement} canvas
   * @param {(state: CropState) => void} onChange
   */
  constructor(el, canvas, onChange) {
    this.el = el;
    this.canvas = canvas;
    this.onChange = onChange;
    /** @type {Source | null} */
    this.image = null;
    /** @type {CropState | null} */
    this.state = null;
    /** @type {Map<number, { x: number, y: number }>} */
    this.pointers = new Map();
    this.frame = { x: 0, y: 0, width: 1, height: 1 };

    el.addEventListener("pointerdown", (e) => this.#down(e));
    el.addEventListener("pointermove", (e) => this.#move(e));
    el.addEventListener("pointerup", (e) => this.#up(e));
    el.addEventListener("pointercancel", (e) => this.#up(e));
    el.addEventListener("wheel", (e) => this.#wheel(e), { passive: false });
    el.addEventListener("keydown", (e) => this.#key(e));
    new ResizeObserver(() => this.draw()).observe(el);
  }

  /** @param {Source} image @param {number} aspect @param {boolean} keep  keep zoom and center if possible */
  setImage(image, aspect, keep = false) {
    const prev = this.state;
    this.image = image;
    this.state = keep && prev && prev.imageWidth === image.width && prev.imageHeight === image.height
      ? clampCrop({ ...prev, aspect })
      : initialCrop(image.width, image.height, aspect);
    this.#commit(this.state);
  }

  reset() {
    if (!this.image || !this.state) return;
    this.#commit(initialCrop(this.image.width, this.image.height, this.state.aspect));
  }

  /** @param {number} zoom */
  setZoom(zoom) {
    if (!this.state) return;
    this.#commit(zoomBy(this.state, zoom / this.state.zoom));
  }

  /** @param {number} factor */
  zoomBy(factor) {
    if (this.state) this.#commit(zoomBy(this.state, factor));
  }

  /** @param {CropState} s */
  #commit(s) {
    this.state = s;
    this.draw();
    this.onChange(s);
  }

  draw() {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    if (!cw || !ch) return;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#D9DCD6";
    ctx.fillRect(0, 0, cw, ch);
    if (!this.image || !this.state) return;

    const aspect = this.state.aspect;
    const aw = cw - 2 * MARGIN;
    const ah = ch - 2 * MARGIN;
    const fw = aw / ah > aspect ? ah * aspect : aw;
    const fh = fw / aspect;
    this.frame = { x: (cw - fw) / 2, y: (ch - fh) / 2, width: fw, height: fh };
    const f = this.frame;

    const r = cropRect(this.state);
    const scale = f.width / r.width;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.image, f.x - r.x * scale, f.y - r.y * scale, this.image.width * scale, this.image.height * scale);

    // Shade outside the frame, then the frame itself with ruler ticks.
    ctx.fillStyle = "rgb(20 24 31 / 0.62)";
    ctx.beginPath();
    ctx.rect(0, 0, cw, ch);
    ctx.rect(f.x, f.y, f.width, f.height);
    ctx.fill("evenodd");
    ctx.strokeStyle = "#14181F";
    ctx.lineWidth = 3;
    ctx.strokeRect(f.x - 1, f.y - 1, f.width + 2, f.height + 2);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(f.x - 1, f.y - 1, f.width + 2, f.height + 2);
    ctx.beginPath();
    for (let i = 1; i < 10; i++) {
      const x = f.x + (f.width * i) / 10;
      const y = f.y + (f.height * i) / 10;
      const len = i === 5 ? 9 : 5;
      ctx.moveTo(x, f.y - 2); ctx.lineTo(x, f.y - 2 - len);
      ctx.moveTo(x, f.y + f.height + 2); ctx.lineTo(x, f.y + f.height + 2 + len);
      ctx.moveTo(f.x - 2, y); ctx.lineTo(f.x - 2 - len, y);
      ctx.moveTo(f.x + f.width + 2, y); ctx.lineTo(f.x + f.width + 2 + len, y);
    }
    ctx.stroke();
  }

  /** @param {PointerEvent} e */
  #down(e) {
    if (!this.state) return;
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  /** @param {PointerEvent} e */
  #move(e) {
    const prev = this.pointers.get(e.pointerId);
    if (!prev || !this.state) return;
    const pts = [...this.pointers.values()];
    if (this.pointers.size === 1) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.#commit(panByScreen(this.state, e.clientX - prev.x, e.clientY - prev.y, this.frame.width));
      return;
    }
    // Pinch with the first two pointers: zoom about their midpoint.
    const other = pts.find((p) => p !== prev);
    if (!other) return;
    const before = Math.hypot(prev.x - other.x, prev.y - other.y);
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before < 4) return;
    const box = this.el.getBoundingClientRect();
    const mx = ((e.clientX + other.x) / 2 - box.left - this.frame.x) / this.frame.width;
    const my = ((e.clientY + other.y) / 2 - box.top - this.frame.y) / this.frame.height;
    this.#commit(zoomBy(this.state, after / before, clamp01(mx), clamp01(my)));
  }

  /** @param {PointerEvent} e */
  #up(e) {
    this.pointers.delete(e.pointerId);
  }

  /** @param {WheelEvent} e */
  #wheel(e) {
    if (!this.state) return;
    e.preventDefault();
    const box = this.el.getBoundingClientRect();
    const fx = (e.clientX - box.left - this.frame.x) / this.frame.width;
    const fy = (e.clientY - box.top - this.frame.y) / this.frame.height;
    this.#commit(zoomBy(this.state, Math.exp(-e.deltaY * 0.0015), clamp01(fx), clamp01(fy)));
  }

  /** @param {KeyboardEvent} e */
  #key(e) {
    if (!this.state) return;
    const step = e.shiftKey ? 0.25 : 0.05;
    const zoomStep = e.shiftKey ? 1.5 : 1.1;
    /** @type {CropState | null} */
    let next = null;
    // Arrows move the image, the same way dragging does.
    switch (e.key) {
      case "ArrowLeft": next = panByFraction(this.state, step, 0); break;
      case "ArrowRight": next = panByFraction(this.state, -step, 0); break;
      case "ArrowUp": next = panByFraction(this.state, 0, step); break;
      case "ArrowDown": next = panByFraction(this.state, 0, -step); break;
      case "+": case "=": next = zoomBy(this.state, zoomStep); break;
      case "-": case "_": next = zoomBy(this.state, 1 / zoomStep); break;
      case "0": next = initialCrop(this.state.imageWidth, this.state.imageHeight, this.state.aspect); break;
      default: return;
    }
    e.preventDefault();
    this.#commit(next);
  }
}

/** @param {number} v */
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}
