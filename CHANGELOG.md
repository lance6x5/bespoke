# Changelog

## 0.2.0 — 2026-12-11
- A new look: a tailor's atelier, made to measure. In light mode the page is manila pattern paper with spot-and-cross markings and charcoal ink; in dark mode (it follows your device's setting) it is navy suiting cloth with a faint chalk pinstripe.
- Each step sits on its own pattern piece with a tracing-wheel outline. The target you set is summed up on a measurement ticket (width, height, file size as the garment's "weight", format and DPI), and the crop frame has tape-measure rulers along its top and left edges, numbered in the target's pixels.
- A file that fits gets a sewn-in label; one that doesn't gets an "Alterations" note with the ways to fix it. The finished proof shows its real width and height on tape rulers.
- Buttons look like fabric swatches with stitched edges, sliders like a strip of tape with a pin, and every icon is drawn to match. New typefaces, Cormorant Garamond and Karla, are included with the app, so nothing is fetched from elsewhere.
- Nothing else changes: the same steps, keyboard controls and saved settings. Motion is kept short and switches off when your device asks for reduced motion.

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
