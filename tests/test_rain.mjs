// Rain model checks (Marshall–Palmer sizes, Atlas fall speed, sampling, determinism).
import { mpLambda, dropsPerM3, sampleDiameter, fallSpeed, rainPlan, sampleDrops, D_MIN } from "../docs/assets/scenes/physics/rain.js";
const errors = [], near = (a, b, tol, m) => { if (!(Math.abs(a - b) <= tol)) errors.push(`${m}: ${a} vs ${b}`); };
near(mpLambda(25), 2.085, 0.005, "Lambda(25 mm/h)");
near(dropsPerM3(25, 0), 3837, 20, "all drops per m3 at 25 mm/h");
near(fallSpeed(2), 6.55, 0.01, "v(2 mm)"); near(fallSpeed(5), 9.137, 0.001, "v(5 mm)"); // the plan quoted 9.15; the formula gives 9.137
if (!(fallSpeed(0.5) < fallSpeed(1) && fallSpeed(1) < fallSpeed(3))) errors.push("fall speed must grow with size");
// sampled sizes follow the truncated exponential: mean = D_MIN + 1/Λ
const R = 40, n = 200000; let s = 0; for (let i = 0; i < n; i++) s += sampleDiameter((i + 0.5) / n, R);
near(s / n, D_MIN + 1 / mpLambda(R), 0.01, "mean sampled diameter (cap at 6 mm has a tiny effect)");
const p = rainPlan(40, 1000, 50000); near(p.drawn, 50000, 0, "budget respected"); near(p.oneIn, (dropsPerM3(40) * 1000) / 50000, 1e-6, "declared fraction");
const a = sampleDrops(1000, 40, 7), b = sampleDrops(1000, 40, 7);
if (a.pos.some((v, i) => v !== b.pos[i]) || a.dia.some((v, i) => v !== b.dia[i])) errors.push("not deterministic");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`test_rain: ok (40 mm/h: Λ = ${mpLambda(40).toFixed(3)} mm⁻¹, ${dropsPerM3(40).toFixed(0)} drops ≥ ${D_MIN} mm per m³)`);
