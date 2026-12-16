// Font-swap test (master prompt 10.5): set the display font in brand/tokens.json to another
// variable font in the repo, rebuild, and check that the site renders the headline in it and
// that the video's generated font loader points at it. Then restore everything.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const P = "brand/tokens.json", orig = readFileSync(P, "utf8"), T = JSON.parse(orig);
const swap = { ...T.font.text, display: "optional" };
T.font.display = { ...T.font.display, family: swap.family, files: swap.files, axes: swap.axes };
let server, failed = false;
try {
  writeFileSync(P, JSON.stringify(T, null, 2)); execFileSync("node", ["scripts/build_tokens.mjs"]);
  const ts = readFileSync("video/src/tokens.ts", "utf8"), fonts = readFileSync("video/src/fonts.ts", "utf8");
  if (!ts.includes(`"display": "${swap.family}"`)) throw new Error("video tokens.ts did not pick up the new display font");
  if (!fonts.includes(swap.files[0].split("/").pop())) throw new Error("video fonts.ts does not load the new font file");
  server = spawn("python3", ["-m", "http.server", "8799", "-d", "docs"], { stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto("http://localhost:8799/", { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready);
  const fam = await p.evaluate(() => getComputedStyle(document.querySelector("h1")).fontFamily);
  const loaded = await p.evaluate((f) => document.fonts.check(`600 40px "${f}"`), swap.family);
  await b.close();
  if (!fam.startsWith(`"${swap.family}"`) || !loaded) throw new Error(`site headline font is ${fam}, loaded=${loaded}`);
  console.log(`test_font_swap: site and video both switched to ${swap.family}`);
} catch (e) { failed = true; console.error("FONT SWAP FAILED:", e.message); }
finally {
  writeFileSync(P, orig); execFileSync("node", ["scripts/build_tokens.mjs"]); server && server.kill();
}
process.exit(failed ? 1 : 0);
