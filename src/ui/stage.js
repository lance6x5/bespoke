/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The crop stage: a fixed frame with the target aspect, and the image under
// it. Drag (mouse, touch, pen), pinch, wheel and keyboard all move or zoom the
// image. The crop state lives in src/core/crop.js; this only draws and
// translates input.

import { clampCrop, cropRect, initialCrop, panByFraction, panByScreen, zoomBy } from "../core/crop.js";

/** @typedef {import("../core/crop.js").CropState} CropState */
/** @typedef {import("../image/render.js").Source} Source */

// Room around the frame for the tape-measure rulers.
const MARGIN = 34;
const TAPE = 16;
const TAPE_GAP = 4;

/** Colors come from the page's theme (CSS custom properties on the stage). */
const COLOR_TOKENS = {
  bg: "--stage-bg",
  grid: "--stage-grid",
  shade: "--stage-shade",
  frame: "--stage-frame",
  frameHalo: "--stage-frame-halo",
  tape: "--tape",
  tapeEdge: "--tape-edge",
  tapeInk: "--tape-ink",
  font: "--font-ui",
};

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
    /** The target in pixels, for the ruler labels; null hides the numbers. @type {{ width: number, height: number } | null} */
    this._measure = null;
    /** @type {Record<keyof typeof COLOR_TOKENS, string> | null} */
    this.colors = null;

    el.addEventListener("pointerdown", (e) => this.#down(e));
    el.addEventListener("pointermove", (e) => this.#move(e));
    el.addEventListener("pointerup", (e) => this.#up(e));
    el.addEventListener("pointercancel", (e) => this.#up(e));
    el.addEventListener("wheel", (e) => this.#wheel(e), { passive: false });
    el.addEventListener("keydown", (e) => this.#key(e));
    new ResizeObserver(() => this.draw()).observe(el);
  }

  /** @param {{ width: number, height: number } | null} m */
  set measure(m) {
    const same = m && this._measure ? m.width === this._measure.width && m.height === this._measure.height : m === this._measure;
    this._measure = m;
    if (!same) this.draw();
  }
  get measure() {
    return this._measure;
  }

  /** Re-read the theme's colors and repaint (after a theme or font change). */
  restyle() {
    this.colors = null;
    this.draw();
  }

  #readColors() {
    const css = getComputedStyle(this.el);
    const out = /** @type {Record<keyof typeof COLOR_TOKENS, string>} */ ({});
    for (const [k, prop] of Object.entries(COLOR_TOKENS)) out[/** @type {keyof typeof COLOR_TOKENS} */ (k)] = css.getPropertyValue(prop).trim();
    return out;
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
    const col = (this.colors ??= this.#readColors());
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = col.bg;
    ctx.fillRect(0, 0, cw, ch);
    // A cutting mat: a faint grid every 24 px, a stronger line every 120.
    for (const [step, alpha] of [[24, 0.5], [120, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = step; x < cw; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, ch); }
      for (let y = step; y < ch; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(cw, Math.round(y) + 0.5); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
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
    const img = { x: f.x - r.x * scale, y: f.y - r.y * scale, width: this.image.width * scale, height: this.image.height * scale };
    ctx.drawImage(this.image, img.x, img.y, img.width, img.height);

    // Shade the image outside the frame (the mat stays as it is), then the
    // frame itself.
    ctx.fillStyle = col.shade;
    ctx.beginPath();
    ctx.rect(img.x, img.y, img.width, img.height);
    ctx.rect(f.x, f.y, f.width, f.height);
    ctx.fill("evenodd");
    ctx.strokeStyle = col.frameHalo;
    ctx.lineWidth = 3;
    ctx.strokeRect(f.x - 1, f.y - 1, f.width + 2, f.height + 2);
    ctx.strokeStyle = col.frame;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(f.x - 1, f.y - 1, f.width + 2, f.height + 2);
    ctx.setLineDash([]);
    this.#tapes(ctx, f, col);
  }

  /**
   * Tape-measure rulers along the frame's top and left edges, numbered in the
   * target's pixels when the target is known.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number, width: number, height: number }} f
   * @param {Record<keyof typeof COLOR_TOKENS, string>} col
   */
  #tapes(ctx, f, col) {
    const m = this._measure;
    const top = { x: f.x, y: f.y - TAPE_GAP - TAPE, w: f.width, h: TAPE };
    const left = { x: f.x - TAPE_GAP - TAPE, y: f.y, w: TAPE, h: f.height };
    for (const r of [top, left]) {
      ctx.fillStyle = col.tape;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = col.tapeEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    }
    // Ticks: twentieths, tenths longer, halves and ends longest. They hang
    // from the edge that touches the frame, the way a tape is laid on cloth.
    ctx.strokeStyle = col.tapeInk;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const len = i % 10 === 0 ? TAPE * 0.75 : i % 2 === 0 ? TAPE * 0.5 : TAPE * 0.28;
      const x = Math.round(f.x + (f.width * i) / 20) + 0.5;
      const y = Math.round(f.y + (f.height * i) / 20) + 0.5;
      ctx.moveTo(Math.min(x, f.x + f.width - 0.5), f.y - TAPE_GAP);
      ctx.lineTo(Math.min(x, f.x + f.width - 0.5), f.y - TAPE_GAP - len);
      ctx.moveTo(f.x - TAPE_GAP, Math.min(y, f.y + f.height - 0.5));
      ctx.lineTo(f.x - TAPE_GAP - len, Math.min(y, f.y + f.height - 0.5));
    }
    ctx.stroke();
    if (!m) return;
    // Numbers at the tenths there is room for, and the full size at the end.
    ctx.fillStyle = col.tapeInk;
    ctx.font = `600 10px ${col.font || "sans-serif"}`;
    ctx.textBaseline = "top";
    const label = (/** @type {number} */ total, /** @type {number} */ length, /** @type {(text: string, at: number, end: boolean) => void} */ put) => {
      const endText = `${total} px`;
      const room = length - ctx.measureText(endText).width - 10;
      const every = [1, 2, 5].find((k) => (length / 10) * k >= 44) ?? 10;
      for (let i = every; i < 10; i += every) {
        const at = (length * i) / 10;
        const text = String(Math.round((total * i) / 10));
        if (at + 2 + ctx.measureText(text).width < room) put(text, at, false);
      }
      put(endText, length, true);
    };
    ctx.save();
    label(m.width, f.width, (text, at, end) => {
      ctx.textAlign = end ? "right" : "left";
      ctx.fillText(text, f.x + at + (end ? -3 : 2), top.y + 2);
    });
    ctx.translate(left.x + 2, f.y);
    ctx.rotate(-Math.PI / 2);
    label(m.height, f.height, (text, at, end) => {
      ctx.textAlign = end ? "left" : "right";
      ctx.fillText(text, -at + (end ? 3 : -2), 0);
    });
    ctx.restore();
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
