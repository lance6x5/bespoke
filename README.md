# Bespoke

Photos and signatures tailored to fit each form exactly.

Online forms for exams, jobs, visas and government services ask for things like "photo 200×230 px, 20–50 KB, JPG" or "signature 140×60 px, 10–20 KB". Bespoke resizes, crops and compresses an image to exactly those rules, privately, in the browser. Images are never uploaded: they're opened in memory and nothing is sent anywhere.

© 2026 Silverlight DevTech. All rights reserved. See [LICENSE](LICENSE). The bundled typefaces are under the SIL Open Font License; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Use it

- **Online:** https://lance6x5.github.io/bespoke/ (it still runs entirely on your device; the page makes no requests after it loads, and works offline after the first visit).
- **On this computer:** double-click `start.cmd` (Windows) or `start.command` (Mac), or run

  ```
  node scripts/serve.mjs --open
  ```

  and open http://localhost:5182/. `start.cmd` falls back to `scripts/serve.ps1` (built into Windows) when Node.js isn't installed. Use `--port=` for another port.

Opening `index.html` straight from the folder doesn't work: browsers block ES modules on `file://`.

### How it works

1. **Image.** Choose one or more images, drop them on the page, or take a photo. EXIF orientation is respected.
2. **Target.** Pick a preset or Custom. Set width and height in pixels, cm, mm or inches (at a DPI), the minimum and maximum KB, and JPEG or PNG. The DPI is written into the file (JFIF density for JPEG, pHYs for PNG). Custom targets are remembered on this device; images never are.
3. **Crop.** The frame has the target's aspect and stays still; drag, pinch or scroll to move and zoom the image under it. Keyboard: focus the frame, then arrow keys move, `+` and `−` zoom, `0` resets, Shift for bigger steps. If the crop has fewer pixels than the target, Bespoke says so before enlarging.
4. **Make the file.** Bespoke binary-searches the JPEG quality for the highest one that lands between the minimum and maximum. Only if quality alone can't get under the maximum, and only if you allow it, it makes the image slightly smaller (same aspect). The result shows the final pixel size, KB, bytes and quality. Download it, or Share where the browser supports sharing files.

**Signature mode** cleans a photographed signature to dark ink on pure white: it evens out shadows across the page, then thresholds (automatically, or set by hand), and can trim to the ink with a margin.

**Too small?** Many forms reject files under their minimum KB. Plain images (a clean signature especially) can be smaller than the minimum even at the best quality. Bespoke explains this and offers real options (PNG, keeping the paper texture, a larger size) instead of padding the file with hidden filler bytes.

**KB.** Forms rarely say whether 1 KB is 1000 or 1024 bytes, so Bespoke reads both ends strictly: the minimum as 1024 bytes per KB, the maximum as 1000. A file that passes passes under either reading.

**Batch.** Choose several images at once to fit them all to the same target (centered crops), then download them all.

### Presets

Only presets whose numbers come from an official published source are included, each with its source URL and the date it was last checked (`src/config/presets.js`):

| Preset | Rule | Source |
|---|---|---|
| US visa photo (DS-160) | Square JPEG, 600×600 to 1200×1200 px, at most 240 kB | [travel.state.gov](https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html) |
| India passport upload (Passport Seva) | 630×810 px colour photo (no file size given) | [passportindia.gov.in guideline (PDF)](https://mportal.passportindia.gov.in/pdf/Guidelines_for_ICAO_Compliant_Photographs_for_Passport_Applications.pdf) |

Rules change. Always check the form's own instructions, and use Custom when they differ.

## Develop

No npm packages and no build step: plain ES modules with `// @ts-check` and JSDoc types. Scripts and tests use Node 22 built-ins only.

```
node --test "tests/unit/*.test.js"   # unit tests (pure logic)
node scripts/typecheck.mjs          # type check, using the TypeScript inside VS Code
node scripts/test-browser.mjs       # headless Chrome or Edge tests
```

The browser tests serve the project at `/bespoke/`, the way GitHub Pages does, and fail on any 404, console error or request to another origin. To try that by hand: `node scripts/serve.mjs --base=/bespoke/` and open http://localhost:5182/bespoke/.

### Layout

```
index.html            the page (CSP: same origin only)
sw.js                 service worker: offline after the first visit
manifest.webmanifest  install metadata (relative start_url and scope)
src/app/              page wiring (main.js) and the version
src/config/presets.js presets with sources and lastVerified dates
src/core/             pure logic: units, crop math, size-window search,
                      signature cleanup, JFIF and PNG DPI, settings
src/image/            decoding (EXIF orientation) and canvas rendering
src/ui/               crop stage and styles
fonts/                Cormorant Garamond and Karla (WOFF2, SIL OFL; see THIRD-PARTY-NOTICES.md)
scripts/              local servers, type check, browser test runner
tests/unit/           node --test
tests/browser/        in-page tests and injected flows
```

### Publishing

The site is static and every URL is relative, so it works at a sub-path. `.nojekyll` makes GitHub Pages serve the files as they are. Bump `VERSION` in `sw.js` (and the version in `package.json`, `src/app/version.js` and `CHANGELOG.md`) when the app's files change.
