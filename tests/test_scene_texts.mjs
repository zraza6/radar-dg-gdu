// Scenario texts must not carry hand-typed numbers. Every number in a raw text must be a scenario
// parameter or a listed constant; derived numbers use placeholders filled from the model.
// Also checks the two physics fixes of 2026-12-16 (no interference loss without interference).
import { SCENARIOS, TARGETS, ranges, weatherOf, hardText, lessonText, gRadarX } from "../docs/assets/js/physics.js";
const errors = [];
// constants allowed in prose, with the reason
const ALLOWED = { "77": "77 GHz carrier", "9": "9 GHz X-band", "3": "3 GHz S-band of ship radars (itu-m1313-1)", "2": "2 cm power line diameter (assumed, stated as such)" };
for (const s of SCENARIOS) {
  const params = new Set([s.speed, s.rain, s.fog, s.snow, s.interf, 14].map(String)); // 14 = emerge distance
  for (const [field, raw] of [["hard", s.hard], ["lesson", s.lesson]]) {
    const bare = raw.replace(/\{\w+\}/g, "");
    for (const n of bare.match(/\d+(?:\.\d+)?/g) || [])
      if (!params.has(n) && !(n in ALLOWED)) errors.push(`${s.id}.${field}: hand-typed number ${n}`);
  }
  try { const t = hardText(s) + lessonText(s); if (/[{}]/.test(t)) errors.push(`${s.id}: unfilled placeholder`); }
  catch (e) { errors.push(`${s.id}: ${e.message}`); }
}
// no interference -> no radar loss: in clear air radar reaches the target's clear range
const clear = { rain: 0, fog: 100, snow: 0, interf: 0, light: "day", glare: false, occluded: false, band: "77", lidarBlind: false, mitig: false };
for (const [k, t] of Object.entries(TARGETS))
  if (Math.abs(ranges(clear, k).radar - t.radar) > 1e-6) errors.push(`clear-air radar range for ${k} is not ${t.radar} m`);
// rail lesson claim: stopping distance exceeds every onboard sensor's range
const rail = SCENARIOS.find((s) => s.id === "rail"), rr = ranges(weatherOf(rail), rail.target);
if (Math.max(rr.camera, rr.lidar, rr.radar) >= 578) errors.push("rail: an onboard sensor now sees farther than the stopping distance; reword the lesson");
// deer lesson claim: camera margin is positive but smaller than LiDAR and radar
const deer = SCENARIOS.find((s) => s.id === "deer"), dr = ranges(weatherOf(deer), deer.target);
if (!(dr.camera < dr.lidar && dr.camera < dr.radar)) errors.push("deer: lesson order camera < LiDAR, radar no longer holds");
if (Math.abs(gRadarX(12) - 0.007535 * Math.pow(12, 1.3155)) > 1e-12) errors.push("X-band coefficients changed");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`test_scene_texts: ok (${SCENARIOS.length} scenarios)`);
