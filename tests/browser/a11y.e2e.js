/* Bespoke · © 2026 Silverlight DevTech. All rights reserved. */
// Phone-sized checks: labels, target sizes, contrast of the main colors, and
// no sideways scrolling. Injected by scripts/test-browser.mjs.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, ...(detail ? { detail: String(detail) } : {}) });
  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";

  // Show every panel so all controls are measured.
  for (const id of ["crop-panel", "result-panel", "batch-panel", "signature-options"]) document.getElementById(id).hidden = false;
  document.getElementById("share").hidden = false;
  document.getElementById("download").href = "#";
  await new Promise((r) => requestAnimationFrame(() => r(null)));

  const controls = [...document.querySelectorAll("input, select, button")].filter((e) => e.type !== "file");
  const unlabeled = controls.filter((e) => {
    if (e.getAttribute("aria-label")) return false;
    if (e.labels && e.labels.length) return false;
    if (e.tagName === "BUTTON" && e.textContent.trim()) return false;
    return true;
  });
  check("every control has a label", unlabeled.length === 0, unlabeled.map((e) => e.id || e.outerHTML.slice(0, 60)).join(", "));
  check("file inputs sit inside labeled buttons", [...document.querySelectorAll('input[type="file"]')].every((e) => e.closest("label.btn")?.textContent.trim()));

  const targets = [...document.querySelectorAll(".btn, select, input[type=number], input[type=range], .toggle, .segmented label")].filter(visible);
  const small = targets.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.height < 44 || r.width < 44;
  });
  check("touch targets are at least 44 px", small.length === 0, small.map((e) => `${e.id || e.className}: ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`).join(", "));

  check("no sideways scrolling at 390 px", document.documentElement.scrollWidth <= window.innerWidth + 1, `${document.documentElement.scrollWidth} > ${window.innerWidth}`);

  // WCAG AA contrast of the design tokens, in whichever theme is showing.
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const css = getComputedStyle(document.documentElement);
  const token = (n) => css.getPropertyValue(n).trim();
  const pairs = [
    ["--ink", "--paper"], ["--ink", "--paper-2"], ["--ink", "--field-bg"],
    ["--ink-soft", "--paper"], ["--ink-soft", "--paper-2"], ["--ink-soft", "--field-bg"],
    ["--thread", "--paper"], ["--thread", "--paper-2"], ["--thread", "--field-bg"],
    ["--ticket-ink", "--ticket-bg"], ["--ticket-soft", "--ticket-bg"],
    ["--label-ink", "--label-bg"], ["--btn-ink", "--btn-bg"], ["--seg-on-ink", "--seg-on-bg"],
  ];
  const low = pairs.map(([f, b]) => [f, b, ratio(token(f), token(b))]).filter(([, , r]) => r < 4.5);
  check("text colors meet WCAG AA (4.5:1)", low.length === 0, low.map(([f, b, r]) => `${f} on ${b}: ${r.toFixed(2)}`).join(", "));
  check("text on the primary button meets AA", ratio(token("--tape-ink"), token("--tape")) >= 4.5);
  const ui = [["--focus", "--paper"], ["--focus", "--paper-2"], ["--field-border", "--field-bg"], ["--btn-edge", "--paper-2"]];
  const lowUi = ui.map(([f, b]) => [f, b, ratio(token(f), token(b))]).filter(([, , r]) => r < 3);
  check("focus ring and control edges meet 3:1", lowUi.length === 0, lowUi.map(([f, b, r]) => `${f} on ${b}: ${r.toFixed(2)}`).join(", "));

  // Focus is visible.
  const btn = document.getElementById("make");
  btn.focus({ focusVisible: true });
  const outline = getComputedStyle(btn).outlineStyle;
  check("the crop stage is keyboard focusable and described", document.getElementById("stage").tabIndex === 0 && document.getElementById("stage").getAttribute("aria-describedby"));
  check("a focus style is defined", [...document.styleSheets].some((s) => [...s.cssRules].some((r) => r.selectorText === ":focus-visible")), outline);
  check("the page has one h1 and a lang", document.querySelectorAll("h1").length === 1 && document.documentElement.lang === "en");
  return results;
})();
