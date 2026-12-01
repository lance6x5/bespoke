/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Drives the real page: open a file, crop with the keyboard, make files for
// a custom target, a preset and a signature, and check the real output.
// Injected by scripts/test-browser.mjs; resolves to the results.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, ...(detail ? { detail: String(detail) } : {}) });
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    const end = Date.now() + ms;
    while (!fn()) {
      if (Date.now() > end) throw new Error("timed out waiting");
      await sleep(50);
    }
  };
  const set = (id, value) => {
    const e = $(id);
    e.value = value;
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  };

  // A noisy test photo, made here so no image files are needed.
  const photoFile = async (w, h, name) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, h);
    let s = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const x = (i / 4) % w;
      const v = 120 + 80 * Math.sin(x / 40) + ((s >>> 24) % 30);
      img.data[i] = v;
      img.data[i + 1] = v * 0.9;
      img.data[i + 2] = v * 0.8;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.95));
    return new File([blob], name, { type: "image/jpeg" });
  };
  const signatureFile = async () => {
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 700;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 1400, 700);
    g.addColorStop(0, "#DDD9D0");
    g.addColorStop(1, "#97938B");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1400, 700);
    ctx.strokeStyle = "#1B2340";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(400, 420);
    ctx.bezierCurveTo(520, 200, 640, 520, 760, 330);
    ctx.bezierCurveTo(860, 220, 920, 450, 1000, 300);
    ctx.stroke();
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    return new File([blob], "signature.png", { type: "image/png" });
  };
  const open = async (file) => {
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = $("file-input");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const make = async () => {
    $("make").click();
    await until(() => !$("result-panel").hidden && !$("make").disabled);
    const blob = await (await fetch($("download").href)).blob();
    const bmp = await createImageBitmap(blob);
    return { blob, width: bmp.width, height: bmp.height, status: $("result-status").textContent, cls: $("result-status").className };
  };

  try {
    localStorage.clear();
    check("starts with Custom and the default target", $("preset").value === "custom" && $("width").value === "200" && $("height").value === "230");
    check("the rules-change note is shown", /Rules change/.test($("rules-note").textContent));

    await open(await photoFile(1600, 1200, "test-photo.jpg"));
    await until(() => !$("crop-panel").hidden && window.__bespoke.stage.state);
    const stage = window.__bespoke.stage;
    check("crop frame uses the target aspect", Math.abs(stage.state.aspect - 200 / 230) < 1e-9);

    // Keyboard: zoom in, then move.
    const key = (k, shift = false) => $("stage").dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey: shift, bubbles: true }));
    $("stage").focus();
    key("+");
    key("+");
    const z = stage.state.zoom;
    const cx = stage.state.cx;
    key("ArrowLeft");
    check("keyboard zooms and pans", z > 1.2 && stage.state.cx > cx, `zoom ${z.toFixed(2)}, cx ${cx.toFixed(0)} → ${stage.state.cx.toFixed(0)}`);
    key("0");
    check("0 resets the crop", stage.state.zoom === 1);

    const photoOut = await make();
    check("custom 200×230 file is 200×230", photoOut.width === 200 && photoOut.height === 230, `${photoOut.width}×${photoOut.height}`);
    check("custom file lands in 20–50 KB", photoOut.blob.size >= 20 * 1024 && photoOut.blob.size <= 50_000, `${photoOut.blob.size} bytes`);
    check("result reports a fit", photoOut.cls === "pass" && /Fits/.test(photoOut.status), photoOut.status);
    check("download name has the size", /test-photo-200x230\.jpg$/.test($("download").download), $("download").download);
    check("metrics show size, KB and quality", /200 × 230 px/.test($("result-metrics").textContent) && /KB/.test($("result-metrics").textContent) && /\d+% \(JPEG\)/.test($("result-metrics").textContent), $("result-metrics").textContent);

    // Units: 3.5 × 4.5 cm at 300 DPI is 413 × 531 px.
    set("unit", "cm");
    set("width", "3.5");
    set("height", "4.5");
    check("cm at 300 DPI converts to pixels", /413 × 531 px/.test($("px-readout").textContent), $("px-readout").textContent);

    // Only settings are remembered (saved once Custom is edited).
    const keys = Object.keys(localStorage);
    check("localStorage holds only the custom settings", keys.length === 1 && keys[0] === "bespoke.custom.v1", keys.join(","));
    check("stored settings contain no image data", localStorage.getItem("bespoke.custom.v1").length < 300);

    // Upscale warning: zoom far in on a small crop.
    set("unit", "px");
    set("width", "1200");
    set("height", "1380");
    check("warns when the crop has fewer pixels than the target", !$("upscale-warning").hidden && /enlarged/.test($("upscale-warning").textContent), $("upscale-warning").textContent);

    // A preset.
    set("preset", "us-visa-ds160");
    check("DS-160 preset shows its source and date", /travel\.state\.gov/.test($("preset-source").href) && /^\d{4}-\d{2}-\d{2}$/.test($("preset-verified").textContent));
    await open(await photoFile(3000, 3000, "visa.jpg"));
    await until(() => Math.abs(window.__bespoke.stage.state.aspect - 1) < 1e-9 && window.__bespoke.stage.state.imageWidth === 3000);
    const visaOut = await make();
    check("DS-160 file is square, 600 to 1200 px, at most 240,000 bytes",
      visaOut.width === visaOut.height && visaOut.width >= 600 && visaOut.width <= 1200 && visaOut.blob.size <= 240_000, `${visaOut.width} px, ${visaOut.blob.size} bytes`);

    // Signature mode, too small for 10–20 KB at 140×60.
    set("preset", "custom");
    document.querySelector('input[name="mode"][value="signature"]').click();
    set("width", "140");
    set("height", "60");
    set("min-kb", "10");
    set("max-kb", "20");
    await open(await signatureFile());
    await until(() => window.__bespoke.stage.state && Math.abs(window.__bespoke.stage.state.aspect - 140 / 60) < 1e-9 && window.__bespoke.app.fileName === "signature");
    const w = window.__bespoke.app.working;
    check("signature is trimmed to the ink at the target aspect", Math.abs(w.width / w.height - 140 / 60) < 0.02 && w.width < 1400, `${w.width}×${w.height}`);
    const sigOut = await make();
    check("signature file is 140×60", sigOut.width === 140 && sigOut.height === 60, `${sigOut.width}×${sigOut.height}`);
    const problem = $("result-problem");
    check("too-small is explained, with padding-free options",
      sigOut.cls === "error" && !problem.hidden && /won't stuff/.test(problem.textContent) && problem.querySelectorAll("button").length >= 1, sigOut.status);
    // Take the PNG option.
    const pngButton = [...problem.querySelectorAll("button")].find((b) => /PNG/.test(b.textContent));
    pngButton.click();
    await sleep(100);
    await until(() => !$("make").disabled && !$("result-panel").hidden);
    check("the PNG option switches the format", $("format").value === "png" && /\.png$/.test($("download").download));

    // Batch.
    document.querySelector('input[name="mode"][value="photo"]').click();
    set("format", "jpeg");
    set("width", "200");
    set("height", "230");
    set("min-kb", "20");
    set("max-kb", "50");
    const dt = new DataTransfer();
    dt.items.add(await photoFile(1200, 1600, "a.jpg"));
    dt.items.add(await photoFile(2000, 1500, "b.jpg"));
    $("file-input").files = dt.files;
    $("file-input").dispatchEvent(new Event("change", { bubbles: true }));
    await until(() => !$("batch-panel").hidden);
    $("batch-make").click();
    await until(() => !$("batch-download").disabled, 30000);
    const outs = window.__bespoke.app.batchOutputs;
    let allFit = outs.length === 2;
    for (const o of outs) {
      const b = await (await fetch(o.url)).blob();
      const bmp = await createImageBitmap(b);
      allFit &&= bmp.width === 200 && bmp.height === 230 && b.size >= 20480 && b.size <= 50000;
    }
    check("batch makes every file to the same target", allFit, outs.map((o) => o.name).join(", "));
  } catch (err) {
    check("flow ran to the end", false, err && err.stack ? err.stack : err);
  }
  localStorage.clear();
  return results;
})();
