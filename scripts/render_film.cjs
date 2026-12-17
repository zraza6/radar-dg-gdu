// Renders video/film/film.html frame by frame with Playwright (SwiftShader) and encodes the frames
// with ffmpeg. Needs a static server at the repository root:
//   python3 -m http.server 8766 &
//   node scripts/render_film.cjs <frames-dir> <out.mp4> [first] [last]
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const [dir, out, a, b] = process.argv.slice(2), query = process.env.FILM_QUERY || ""; // e.g. FILM_QUERY="scene=fog" renders one whole scene
if (!dir || !out) { console.error("usage: render_film.cjs <frames-dir> <out.mp4> [first] [last]"); process.exit(1); }
(async () => {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://localhost:8766/video/film/film.html${query ? `?${query}` : ""}`, { waitUntil: "networkidle" });
  await page.waitForSelector("html[data-ready='1']", { timeout: 60000 });
  const { frames, fps } = await page.evaluate(() => ({ frames: window.__film.frames, fps: window.__film.fps }));
  const first = +(a ?? 0), last = Math.min(frames - 1, +(b ?? frames - 1)), t0 = Date.now();
  for (let i = first; i <= last; i++) {
    await page.evaluate((i) => window.__film.renderFrame(i), i);
    await page.screenshot({ path: `${dir}/f${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 });
    if (i % 48 === 0) console.log(`frame ${i}/${last} (${((Date.now() - t0) / 1000 / (i - first + 1)).toFixed(2)} s/frame)`);
  }
  await browser.close();
  if (errors.length) { console.error("page errors:", errors); process.exit(1); }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-start_number", String(first), "-i", `${dir}/f%05d.jpg`,
    "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: "inherit" });
  console.log(`wrote ${out}: frames ${first}-${last} at ${fps} fps`);
})();
