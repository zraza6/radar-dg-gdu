// The scenario timeline must agree with the closed-form braking model in physics.js.
import { SCENARIOS, stopping, weatherOf } from "../docs/assets/js/physics.js";
import { planScenario } from "../docs/assets/scenes/physics/timeline.js";
const errors = [], ok = (c, m) => { if (!c) errors.push(m); };
for (const s of SCENARIOS) {
  for (const hazard of [60, 120, 200, 400, 800]) for (const brakeSensor of ["radar", "lidar", "camera"]) {
    const p = planScenario(s, { hazard, brakeSensor });
    const st = stopping(s.vehicle, s.speed, weatherOf(s));
    // events in time order, all within the scene
    for (let i = 1; i < p.events.length; i++) ok(p.events[i].t >= p.events[i - 1].t - 1e-12, `${s.id}: events out of order`);
    const d = p.events.find((e) => e.id === "decision");
    if (d) {
      const xd = p.x(d.t), end = p.events.at(-1);
      // stop distance measured from the decision point equals the closed form (to 1 cm)
      if (end.id === "stopped") ok(Math.abs(p.x(end.t) - xd - st.stop) < 0.01, `${s.id} h=${hazard} ${brakeSensor}: stop distance ${p.x(end.t) - xd} vs ${st.stop}`);
      // impact speed equals sqrt(v² − 2a·max(h − d_r, 0)) with h the gap at decision (to 0.1 km/h)
      if (end.id === "impact") {
        const v = s.speed / 3.6, h = hazard - xd, dr = v * st.latency;
        const vimp = Math.sqrt(Math.max(0, v * v - 2 * st.a * Math.max(h - dr, 0))) * 3.6;
        ok(Math.abs(end.speedKmh - vimp) < 0.1, `${s.id} h=${hazard}: impact ${end.speedKmh} vs ${vimp}`);
      }
      // detection events happen at the sensor's range (to 1 cm)
      for (const e of p.events.filter((q) => q.id.endsWith("-detect")))
        ok(hazard <= p.ranges[e.sensor] || Math.abs(hazard - p.x(e.t) - p.ranges[e.sensor]) < 0.01, `${s.id}: ${e.id} not at range`);
    }
    // determinism: same inputs, same plan
    ok(JSON.stringify(planScenario(s, { hazard, brakeSensor }).events) === JSON.stringify(p.events), `${s.id}: not deterministic`);
  }
}
// a speed override changes the plan exactly like the closed form (night pedestrian at 90 km/h, camera braking)
{ const s = SCENARIOS.find((x) => x.id === "night-pedestrian"), p = planScenario(s, { hazard: 60, brakeSensor: "camera", speed: 90 });
  const st = stopping("car", 90, weatherOf(s)); ok(Math.abs(st.stop - 51.5625) < 1e-6, "car 90 km/h dry: 51.56 m");
  ok(p.events.at(-1).id === "impact", "90 km/h with camera braking at night must hit the pedestrian"); }
// moving hazard: closest approach and impact agree with the relative-motion closed form
{ const s = SCENARIOS.find((x) => x.id === "snow"), vh = 5, v = 70 / 3.6;
  const st = stopping("car", 70, weatherOf(s));
  for (const H of [40, 80, 110, 160]) for (const brakeSensor of ["radar", "lidar", "camera"]) {
    const p = planScenario(s, { hazard: H, hazardSpeed: vh, brakeSensor });
    const d = p.events.find((e) => e.id === "decision"); if (!d) continue;
    const g0 = p.gap(d.t), dr = (v - vh) * st.latency, closeIn = dr + (v - vh) ** 2 / (2 * st.a); // distance closed until speeds match
    const end = p.events.at(-1);
    if (g0 > closeIn) ok(end.id === "stopped" && Math.abs(end.gap - (g0 - closeIn)) < 0.01, `snow H=${H} ${brakeSensor}: closest gap ${end.gap} vs ${g0 - closeIn}`);
    else { const vrel = Math.sqrt(Math.max(0, (v - vh) ** 2 - 2 * st.a * Math.max(g0 - dr, 0))) * 3.6;
      ok(end.id === "impact" && Math.abs(end.speedKmh - vrel) < 0.1, `snow H=${H} ${brakeSensor}: impact ${end.speedKmh} vs ${vrel}`); }
  }
  // vh → 0 gives the static result
  const a = planScenario(s, { hazard: 120, hazardSpeed: 1e-9 }), b = planScenario(s, { hazard: 120 });
  ok(Math.abs(a.x(a.events.at(-1).t) - b.x(b.events.at(-1).t)) < 0.01, "moving planner must reduce to the static one");
}
// worked example from the plan: car at 90 km/h on a wet road needs 0.5·25 + 25²/12 = 64.58 m
const car = { ...SCENARIOS[0], speed: 90 };
ok(Math.abs(stopping("car", 90, weatherOf(car)).stop - 64.583) < 0.01, "car 90 km/h wet: 64.58 m");
if (errors.length) { console.error(errors.slice(0, 20).join("\n")); process.exit(1); }
console.log(`test_scene_physics: ok (${SCENARIOS.length} scenarios × 5 distances × 3 braking sensors)`);
