# Changelog

## 0.1.2 — 2026-12-01
- Every version is now tagged on GitHub (v0.1.2 and on) and has a release, so the version history is easy to browse.

## 0.1.1 — 2026-11-30
- Published online at https://lance6x5.github.io/bespoke/ (GitHub Pages), as well as running from this folder.
- The source is kept on GitHub and synced automatically after every change.

## 0.1.0 — 2026-11-30
- First version: resize a photo or signature to a form's exact upload rules, privately on this device. Open an image (choose, drop, or take a photo), set the width and height in pixels, cm, mm or inches at a DPI, a minimum and maximum file size in KB, and JPEG or PNG. Crop under a fixed frame with the aspect locked, by dragging, pinching, scrolling or with the keyboard.
- Lands the file inside the size window: the highest JPEG quality that fits, and a slightly smaller size only if you allow it. Shows the final size, KB and quality, warns when the crop has fewer pixels than the target, and explains what to do when a file is too small even at the best quality (no hidden padding).
- Signature mode cleans a photographed signature to dark ink on pure white, evens out shadows across the page, and can trim to the ink with a margin.
- Presets with their official sources and the date they were last checked: US visa photo (DS-160) and India passport upload (Passport Seva). Custom targets are remembered on this device (settings only, never images).
- Download or share the file; batch mode fits several images to the same target. The DPI is written into each file. Works offline after the first visit, and from a sub-path such as GitHub Pages.
- Tooling: unit tests (`node --test`), a type check with the TypeScript copy inside VS Code, and headless Chrome tests, all without npm.
