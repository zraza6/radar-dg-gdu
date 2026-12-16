#!/usr/bin/env node
// Renders the favicon set and the Open Graph image from the site itself (Playwright).
//   node scripts/build_icons.mjs [baseUrl]   (serve docs/ first, e.g. python -m http.server -d docs 8765)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const T = JSON.parse(readFileSync(new URL("../brand/tokens.json", import.meta.url)));
const base = process.argv[2] || "http://localhost:8765/";
const symbol = (stroke) => `<g fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round">
  <path d="M4 16 A4 4 0 0 1 8 20"/><path d="M4 13 A7 7 0 0 1 11 20"/><path d="M4 10 A10 10 0 0 1 14 20"/><path d="M4 7 A13 13 0 0 1 17 20"/><path d="M4 4 A16 16 0 0 1 20 20"/>
  <path d="M20.06 8.8 L17.86 12" stroke="${T.color.sigRadar}"/><path d="M16.48 4.54 L14.28 7.74" stroke="${T.color.sigRadar}"/><path d="M11.67 1.76 L9.47 4.96" stroke="${T.color.sigRadar}"/></g>`;
writeFileSync("docs/assets/img/favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${T.color.surface0}"/><g transform="translate(1.2 1.2) scale(.9)">${symbol(T.color.ink1)}</g></svg>\n`);
const b = await chromium.launch();
const p = await b.newPage({ deviceScaleFactor: 1 });
for (const [size, file, sq] of [[32, "favicon-32.png", false], [180, "icon-180.png", true], [512, "icon-512.png", true]]) {
  await p.setViewportSize({ width: size, height: size });
  // 180/512: squircle tile like an iOS icon (path computed by the site's own squircle.js)
  await p.goto(base);
  await p.evaluate(async ({ size, sq, svg, bg }) => {
    const { squirclePath } = await import("./assets/js/squircle.js");
    document.body.innerHTML = ""; document.body.style.margin = "0"; document.body.style.background = "transparent";
    const d = sq ? squirclePath(size, size, size * 0.225, 0.6) : `M0 0H${size}V${size}H0Z`;
    document.body.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><path d="${d}" fill="${bg}"/><g transform="translate(${size * 0.17} ${size * 0.17}) scale(${size * 0.66 / 24})">${svg}</g></svg>`;
  }, { size, sq, svg: symbol(T.color.ink1), bg: T.color.surface0 });
  await p.screenshot({ path: `docs/assets/img/${file}`, omitBackground: true });
}
// Open Graph: the hero frame, title in the display font, rendered from the page
await p.setViewportSize({ width: 1200, height: 630 });
await p.emulateMedia({ reducedMotion: "reduce" });
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready);
await p.addStyleTag({ content: ".nav,.topbar,.dock{display:none!important}.hero{height:auto!important}.hero-stage{position:relative!important;height:630px!important;min-height:0!important;padding:24px!important}.hero-copy{left:72px!important;bottom:72px!important}.hero-copy .t-lead,.hero-copy .btn-row{display:none!important}" });
await p.waitForTimeout(400);
await p.screenshot({ path: "docs/assets/img/og.jpg", type: "jpeg", quality: 86 });
await b.close();
console.log("icons: favicon.svg, favicon-32.png, icon-180.png, icon-512.png, og.jpg");
