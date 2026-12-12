/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Project-wide checks: headers, versions, the offline file list, relative
// URLs (so the app works at a sub-path such as GitHub Pages), no npm.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VERSION } from "../../src/app/version.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (/** @type {string} */ p) => fs.readFileSync(path.join(ROOT, p), "utf8");

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.posix.join(dir, d.name);
    if (d.name.startsWith(".")) return [];
    return d.isDirectory() ? walk(rel) : [rel];
  });
}

const SOURCES = [...walk("src"), ...walk("scripts"), ...walk("tests"), "index.html", "sw.js", "start.cmd", "start.command"];

test("every first-party source file starts with the copyright header", () => {
  const line = "Bespoke · © 2026 Silverlight DevTech. All rights reserved.";
  for (const f of SOURCES) {
    const head = read(f).split("\n").slice(0, 3).join("\n");
    assert.ok(head.includes(line), `${f} is missing the header`);
  }
});

test("package.json: private, no dependencies, same version as the app", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.name, "bespoke");
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
  assert.equal(pkg.license, "UNLICENSED");
  assert.equal(pkg.version, VERSION);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});

test("the changelog's newest entry is this version", () => {
  const m = read("CHANGELOG.md").match(/^## (\d+\.\d+\.\d+) — \d{4}-\d{2}-\d{2}$/m);
  assert.ok(m);
  assert.equal(m[1], VERSION);
});

test("the service worker precaches exactly the app's files", () => {
  const sw = read("sw.js");
  const block = /** @type {string} */ (sw.split("// PRECACHE-START")[1]?.split("// PRECACHE-END")[0]);
  const listed = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "./");
  const expected = ["index.html", "manifest.webmanifest", "icons/icon.svg", ...walk("src"), ...walk("fonts")].sort();
  assert.deepEqual([...listed].sort(), expected);
});

test("all app URLs are relative (works under a sub-path)", () => {
  const html = read("index.html");
  for (const m of html.matchAll(/\b(?:src|href)="([^"]*)"/g)) {
    assert.ok(!m[1].startsWith("/") && !/^[a-z]+:/i.test(m[1]), `index.html: ${m[1]}`);
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  for (const icon of manifest.icons) assert.ok(!icon.src.startsWith("/"));
  for (const f of walk("src").filter((p) => p.endsWith(".js"))) {
    for (const m of read(f).matchAll(/from "([^"]+)"/g)) assert.ok(m[1].startsWith("./") || m[1].startsWith("../"), `${f}: ${m[1]}`);
  }
  assert.ok(read("src/app/main.js").includes('register("sw.js")'));
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")));
});

test("the app makes no network requests: no fetch or remote URLs in src/", () => {
  for (const f of walk("src")) {
    const text = read(f);
    assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/.test(text), `${f} makes a request`);
    // Source links in presets are shown to people, never loaded.
    if (f !== "src/config/presets.js") assert.ok(!/https?:\/\//.test(text), `${f} has a URL`);
  }
  const csp = /** @type {string} */ (read("index.html").match(/Content-Security-Policy" content="([^"]+)"/)?.[1]);
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /connect-src 'self' blob:/);
});
