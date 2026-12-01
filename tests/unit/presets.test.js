/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, DEFAULT_CUSTOM, RULES_CHANGE_NOTE, presetById } from "../../src/config/presets.js";
import { validateSettings, loadSettings, saveSettings, STORAGE_KEY } from "../../src/core/settings.js";

test("every preset has an official source URL, a rule and a lastVerified date", () => {
  assert.ok(PRESETS.length >= 1);
  for (const p of PRESETS) {
    assert.match(p.source.url, /^https:\/\/[^/]+\.(gov|gov\.in)\//, `${p.id}: source must be an official https URL`);
    assert.ok(p.source.title.length > 10, p.id);
    assert.ok(p.source.rule.length > 10, p.id);
    assert.match(p.lastVerified, /^\d{4}-\d{2}-\d{2}$/, p.id);
    const d = new Date(`${p.lastVerified}T00:00:00Z`);
    assert.ok(!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2026, p.id);
  }
});

test("preset ids are unique and targets are valid", () => {
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
  for (const p of PRESETS) assert.ok(validateSettings({ ...p.target, unit: "px" }), p.id);
  assert.equal(presetById("nope"), null);
});

test("DS-160: square, 600 to 1200 px, at most 240 KB, JPEG", () => {
  const p = presetById("us-visa-ds160");
  assert.ok(p);
  assert.equal(p.target.width, 1200);
  assert.equal(p.target.height, 1200);
  assert.equal(Math.round(p.target.width * p.target.minScale), 600);
  assert.equal(p.target.maxKB, 240);
  assert.equal(p.target.format, "jpeg");
  assert.match(p.source.url, /^https:\/\/travel\.state\.gov\//);
});

test("the rules-change note tells people to check the form", () => {
  assert.match(RULES_CHANGE_NOTE, /Rules change/);
  assert.match(RULES_CHANGE_NOTE, /form's own instructions/);
});

/** A Map-backed stand-in for localStorage. */
function fakeStore() {
  const m = new Map();
  return { getItem: (/** @type {string} */ k) => m.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => void m.set(k, v), m };
}

test("settings round-trip, and only settings are stored", () => {
  const s = fakeStore();
  const custom = { ...DEFAULT_CUSTOM, width: 140, height: 60, minKB: 10, maxKB: 20, mode: /** @type {const} */ ("signature"), unit: /** @type {const} */ ("px") };
  assert.equal(saveSettings(s, custom), true);
  assert.deepEqual(loadSettings(s), custom);
  const stored = JSON.parse(s.m.get(STORAGE_KEY));
  assert.deepEqual(Object.keys(stored).sort(), ["dpi", "format", "height", "maxKB", "minKB", "minScale", "mode", "unit", "width"]);
});

test("settings: junk or tampered data is ignored", () => {
  const s = fakeStore();
  s.setItem(STORAGE_KEY, "{not json");
  assert.equal(loadSettings(s), null);
  s.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_CUSTOM, width: -5, unit: "px" }));
  assert.equal(loadSettings(s), null);
  s.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_CUSTOM, minKB: 60, maxKB: 50, unit: "px" }));
  assert.equal(loadSettings(s), null);
  s.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_CUSTOM, image: "data:...", unit: "furlong" }));
  const loaded = loadSettings(s);
  assert.ok(loaded);
  assert.equal(loaded.unit, "px");
  assert.equal("image" in loaded, false);
  assert.equal(loadSettings(null), null);
});

test("settings: a storage that throws doesn't break the app", () => {
  const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("full"); } };
  assert.equal(loadSettings(broken), null);
  assert.equal(saveSettings(broken, { ...DEFAULT_CUSTOM, unit: "px" }), false);
});
