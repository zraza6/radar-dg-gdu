#!/usr/bin/env node
// Writes every project number shown on the website into docs/index.html from the repo's own
// result files, so no result is ever typed by hand. Elements look like:
//   <span data-stat="rain.ours.r">93</span>
// `--check` exits 1 when index.html does not match the result files.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const load = (f) => { const ctx = { globalThis: {} }; vm.runInNewContext(readFileSync(join(ROOT, f), "utf8"), ctx); return ctx.globalThis; };
const R = load("docs/assets/results.js").RADAR_RESULTS;
const W = load("docs/assets/models.js").RADAR_MODELS;
const doms = R.domains.map((d) => d.name);
const acc = (m, d) => R.models[m][d].mean;
const mean = (m) => R.summary[m].mean;
const worst = (m) => R.summary[m].worst;
const f1 = (v) => v.toFixed(1), r0 = (v) => String(Math.round(v));
const rr = R.rain_range["25"], v90 = 90 / 3.6;
const weightsKB = Math.round(gzipSync(readFileSync(join(ROOT, "docs/assets/models.js"))).length / 1024);

export const STATS = {
  "rain.std": f1(acc("erm", "B_rain")), "rain.ours": f1(acc("erm+rand", "B_rain")),
  "rain.std.r": r0(acc("erm", "B_rain")), "rain.ours.r": r0(acc("erm+rand", "B_rain")),
  "rain.gdu": f1(acc("gdu", "B_rain")),
  "mean.std": f1(mean("erm")), "mean.ours": f1(mean("erm+rand")),
  "worst.std": f1(worst("erm")), "worst.ours": f1(worst("erm+rand")),
  "urban.std": f1(acc("erm", "E_urban")), "urban.gdu": f1(acc("gdu", "E_urban")),
  "clear.std": f1(acc("erm", "A_clear")), "clear.ours": f1(acc("erm+rand", "A_clear")),
  "seeds": String(R.seeds), "seeds.word": ["zero", "one", "two", "three", "four", "five"][R.seeds] || String(R.seeds),
  "parity.n": String(2 * W.parity.n),
  "range.radar": r0(rr.radar_m), "range.lidar": r0(rr.lidar_m_win3dB),
  "warn.radar": f1(rr.radar_m / v90), "warn.lidar": f1(rr.lidar_m_win3dB / v90),
  "model.kb": String(weightsKB),
};

const file = join(ROOT, "docs/index.html");
const html = readFileSync(file, "utf8");
const missing = new Set();
const out = html.replace(/(<([a-z0-9]+)\b[^>]*\bdata-stat="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, open, tag, key, _old, close) => {
  if (!(key in STATS)) { missing.add(key); return m; }
  return open + STATS[key] + close;
});
if (missing.size) { console.error("Unknown data-stat keys: " + [...missing].join(", ")); process.exit(1); }
if (process.argv.includes("--check")) {
  if (out !== html) { console.error("docs/index.html numbers are out of date with results/. Run: npm run stats"); process.exit(1); }
  console.log("stats: index.html matches the result files");
} else if (out !== html) { writeFileSync(file, out); console.log("stats: updated docs/index.html"); }
else console.log("stats: nothing to change");
