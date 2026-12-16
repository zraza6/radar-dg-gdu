#!/usr/bin/env node
// Visual QA: captures the page at every required width with fonts loaded and motion settled.
//   node scripts/qa_screens.mjs [baseUrl] [outDir] [--full] [--motion]
// Default: http://localhost:8765/ -> qa/screens/. With --motion the real animations run and the
// clock is advanced in fixed 33.333 ms steps; without it, reduced motion shows every end state.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // global or project install
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const base = args[0] || "http://localhost:8765/", out = args[1] || "qa/screens";
const FULL = process.argv.includes("--full"), MOTION = process.argv.includes("--motion");
const SIZES = [[320, 640], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [844, 390]];
const ONLY = process.env.SIZES ? process.env.SIZES.split(",").map((s) => s.split("x").map(Number)) : SIZES;
const SECTIONS = ["top", "why", "scenarios", "how", "lab", "cfar", "results", "physics", "beyond", "ideas", "about"];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const problems = [];
for (const [w, h] of ONLY) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: MOTION ? "no-preference" : "reduce", hasTouch: w < 900, isMobile: w < 900 && w < h });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") problems.push(`${w}x${h} console: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`${w}x${h} pageerror: ${e.message}`));
  if (MOTION) await page.clock.install();
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (MOTION) for (let i = 0; i < 90; i++) await page.clock.runFor(33.333);
  // horizontal scroll check
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) problems.push(`${w}x${h}: horizontal overflow ${overflow}px`);
  // text closer than the safe margin to the viewport edge
  const edge = await page.evaluate(() => {
    const m = innerWidth < 375 ? 20 : innerWidth < 600 ? 20 : 24, bad = [];
    for (const el of document.querySelectorAll("main h1, main h2, main h3, main p, main .btn, main label, main output, footer span")) {
      const r = el.getBoundingClientRect(); if (!r.width || el.closest(".sr-only, dialog, .cards-scroll, .multiples, .seg-scroll, [hidden]")) continue;
      if (r.left < m - 0.5 || r.right > innerWidth - m + 0.5) bad.push(`${el.tagName}.${el.className}: ${Math.round(r.left)}..${Math.round(r.right)} "${el.textContent.trim().slice(0, 30)}"`);
    }
    return bad.slice(0, 8);
  });
  edge.forEach((e) => problems.push(`${w}x${h} edge: ${e}`));
  if (FULL) await page.screenshot({ path: `${out}/${w}x${h}-full.png`, fullPage: true });
  for (const id of SECTIONS) {
    const el = await page.$("#" + id); if (!el) continue;
    await el.scrollIntoViewIfNeeded();
    await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: "start" }), id);
    if (MOTION) for (let i = 0; i < 60; i++) await page.clock.runFor(33.333); else await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${w}x${h}-${id}.png` });
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "qa: no problems found");
