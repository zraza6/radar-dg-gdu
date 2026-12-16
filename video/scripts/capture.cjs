// Captures the finished website for the video, frame by frame on a fixed clock
// (page.clock.install + 33.333 ms steps), so every frame is reproducible.
//   node scripts/capture.cjs [baseUrl]     (serve ../docs on :8765 first)
// Output: public/cap/<shot>.mp4 (landscape 1920x1080) and public/cap/v-<shot>.mp4 (vertical 1080x1920).
const { chromium } = require("playwright");
const { mkdirSync, rmSync, existsSync } = require("fs");
const { execFileSync } = require("child_process");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:8765/";
const OUT = path.join(__dirname, "..", "public", "cap");
const STEP = 1000 / 30;
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;

const scrollTo = (p, sel, off = 0) => p.evaluate(([s, o]) => { const e = document.querySelector(s); scrollTo(0, e.getBoundingClientRect().top + scrollY - o); }, [sel, off]);
const settle = async (p, n) => { for (let i = 0; i < n; i++) await p.clock.runFor(STEP); };

// each shot: setup(page)  (frame counts leave >= 0.4 s beyond what Promo.tsx reads from each clip), then `frames` frames, with an optional per-frame action
// how many "New sample" clicks give a rain sample where the standard model is wrong and the
// physics-trained one is right (found once per layout, then replayed on the fixed clock)
async function foolingSample(p) {
  for (let k = 1; k < 40; k++) {
    await p.evaluate(() => document.querySelector("#lNew").click());
    await p.evaluate(() => document.querySelector("#lRun").click());
    await settle(p, 45);
    const r = await p.evaluate(() => [document.querySelector("#vStd").className, document.querySelector("#vRob").className]);
    if (r[0].includes("bad") && r[1].includes("ok")) return k;
  }
  return 1;
}
const labReady = async (p, L, sel, off) => {
  await settle(p, 70); await scrollTo(p, sel, off);
  await p.waitForFunction(() => window.RADAR_MODELS, null, { timeout: 20000 }); await settle(p, 10);
};
const SHOTS = {
  hero: { frames: 100, setup: async () => {} },
  heroRain: { frames: 75, setup: async (p) => { await settle(p, 70); }, each: (p, i, L) => p.evaluate(([i, v]) => scrollTo(0, (i / 74) * innerHeight * (v ? 0 : 1.4)), [i, L.vertical]) },
  why: { frames: 60, setup: async (p) => { await settle(p, 70); await scrollTo(p, "#why", 120); } },
  chirp: { frames: 105, setup: async (p, L) => { await settle(p, 70); await scrollTo(p, L.vertical ? '.step[data-step="0"]' : '.step[data-step="0"]', L.vertical ? 140 : 260); } },
  map: { frames: 105, setup: async (p, L) => { await settle(p, 70); await scrollTo(p, '.step[data-step="1"]', L.vertical ? 140 : 260); } },
  net: { frames: 105, setup: async (p, L) => { await settle(p, 70); await scrollTo(p, '.step[data-step="2"]', L.vertical ? 140 : 260); } },
  lab: { frames: 180, setup: async (p, L) => { await labReady(p, L, L.vertical ? "#mapWrap" : "#lab", L.vertical ? 40 : 30); },
    each: async (p, i) => { if (i === 60) await p.evaluate(() => document.querySelector("#lRun").click()); } },
  labVerdict: { frames: 165, setup: async (p, L) => {
    await labReady(p, L, L.vertical ? ".verdicts" : "#lab", L.vertical ? 420 : 30);
    const k = await foolingSample(p);
    await p.reload({ waitUntil: "networkidle" }); await p.addStyleTag({ content: ".dock,.nav,.topbar,.player,.resume{display:none!important}" });
    await labReady(p, L, L.vertical ? ".verdicts" : "#lab", L.vertical ? 420 : 30);
    for (let j = 0; j < k; j++) { await p.evaluate(() => document.querySelector("#lNew").click()); await p.evaluate(() => document.querySelector("#lRun").click()); await settle(p, 45); }
    // landscape: bring the verdict cards fully into view (they sit below the fold at 1440x810)
    if (!L.vertical) await scrollTo(p, ".verdicts", 380); // cards end at ~65% height, above the captions
    // no second Run: the map noise changes every frame, so a re-run can flip the verdict
  } },
  results: { frames: 135, setup: async (p) => { await settle(p, 70); await scrollTo(p, "#results", 100); } },
  bars: { frames: 120, setup: async (p, L) => { await settle(p, 70); await scrollTo(p, L.vertical ? "#resMult" : ".res-chart", L.vertical ? 240 : 220); } },
  physics: { frames: 105, setup: async (p) => { await settle(p, 70); await scrollTo(p, "#physics", 60); await p.evaluate(() => { const r = document.querySelector("#phRain"); r.value = 0; r.dispatchEvent(new Event("input")); }); },
    each: (p, i) => p.evaluate((v) => { const r = document.querySelector("#phRain"); r.value = v; r.dispatchEvent(new Event("input")); }, Math.round(Math.min(1, i / 60) * 60)) },
  ...Object.fromEntries(["drone-wire", "harbour", "warehouse", "rail"].map((id) => [`sc-${id}`, { frames: 60, setup: async (p) => {
    await settle(p, 70); await scrollTo(p, "#scenarios", 0);
    await p.evaluate((id) => document.querySelector(`.card[data-id="${id}"]`).click(), id); await settle(p, 20);
  } }])),
};

(async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const layouts = [
    { tag: "", viewport: { width: 1440, height: 810 }, dsf: 4 / 3, vertical: false },
    { tag: "v-", viewport: { width: 390, height: 693 }, dsf: 1080 / 390, vertical: true, mobile: true },
  ];
  for (const L of layouts) for (const [name, S] of Object.entries(SHOTS)) {
    if (ONLY && !ONLY.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: L.viewport, deviceScaleFactor: L.dsf, isMobile: !!L.mobile, hasTouch: !!L.mobile });
    const p = await ctx.newPage();
    await p.clock.install({ time: new Date("2026-12-17T10:00:00Z") });
    await p.goto(BASE, { waitUntil: "networkidle" });
    await p.evaluate(() => document.fonts.ready);
    await p.addStyleTag({ content: ".dock,.nav,.topbar,.player,.resume{display:none!important} ::-webkit-scrollbar{display:none}" });
    await S.setup(p, L);
    const dir = path.join(OUT, "_frames", L.tag + name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    for (let i = 0; i < S.frames; i++) {
      if (S.each) await S.each(p, i, L);
      await p.clock.runFor(STEP);
      await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 92 });
    }
    await ctx.close();
    const out = path.join(OUT, `${L.tag}${name}.mp4`);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%04d.jpg"), "-vf", L.vertical ? "scale=1080:1920:flags=lanczos" : "scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-crf", "14", "-preset", "medium", "-pix_fmt", "yuv420p", out]);
    rmSync(dir, { recursive: true, force: true });
    console.log("captured", L.tag + name);
  }
  rmSync(path.join(OUT, "_frames"), { recursive: true, force: true });
  await browser.close();
})();
