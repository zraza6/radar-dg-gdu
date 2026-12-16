// LiDAR scan must agree with the site's first-order LiDAR range and be deterministic.
import { SCENARIOS, ranges, weatherOf } from "../docs/assets/js/physics.js";
import { pattern, scan, lidarWeather } from "../docs/assets/scenes/physics/lidar.js";
let wireInfo = "";
const errors = [], ok = (c, m) => { if (!c) errors.push(m); };
const one = { dirs: new Float32Array([1, 0, 0]), count: 1 }; // a single ray straight ahead
for (const rain of [0, 10, 25, 40, 80]) {
  const s = SCENARIOS.find((x) => x.id === "highway-rain"), w = weatherOf(s, { rain });
  const R = ranges(w, "car").lidar, weather = lidarWeather(rain, w.fog);
  const box = (d) => [{ id: "car", rho: 1, min: [d, -0.5, -1], max: [d + 4.5, 0.5, 1] }];
  const near = scan(one, [0, 0, 0], box(R - 0.5), { target: "car", weather, rain: 0, frame: 0, maxRange: 400 });
  const far = scan(one, [0, 0, 0], box(R + 0.5), { target: "car", weather, rain: 0, frame: 0, maxRange: 400 });
  ok(near.hits.car === 1, `rain ${rain}: no return at ${(R - 0.5).toFixed(1)} m (range ${R.toFixed(1)} m)`);
  ok(!far.hits.car, `rain ${rain}: return beyond the range at ${(R + 0.5).toFixed(1)} m`);
}
// snow: the scan uses the same stand-in as ranges() (cyclist in the snow scenario)
{ const s = SCENARIOS.find((x) => x.id === "snow"), w = weatherOf(s), R = ranges(w, "cyclist").lidar, weather = lidarWeather(0, w.fog, w.snow);
  const box = (d) => [{ id: "c", rho: 1, min: [d, -0.5, -0.3], max: [d + 1.8, 0.5, 0.3] }];
  ok(scan(one, [0, 0, 0], box(R - 0.5), { target: "cyclist", weather, rain: 0, frame: 0 }).hits.c === 1, "snow: no return inside the range");
  ok(!scan(one, [0, 0, 0], box(R + 0.5), { target: "cyclist", weather, rain: 0, frame: 0 }).hits.c, "snow: return beyond the range"); }
const pat = pattern(), weather = lidarWeather(40), boxes = [{ id: "car", rho: 1, min: [30, 0, -1], max: [34.5, 1.45, 1] }];
const a = scan(pat, [0, 1.75, 0], boxes, { target: "car", weather, rain: 40, frame: 3 }), b = scan(pat, [0, 1.75, 0], boxes, { target: "car", weather, rain: 40, frame: 3 });
ok(a.n === b.n && a.points.every((v, i) => v === b.points[i]), "scan not deterministic");
ok(a.kind.slice(0, a.n).some((k) => k === 2), "no rain returns at 40 mm/h");
ok(scan(pat, [0, 1.75, 0], boxes, { target: "car", weather: lidarWeather(0), rain: 0, frame: 3 }).kind.every((k) => k !== 2), "rain returns in dry weather");
// parking: a roof LiDAR (360°) over its own car does not see a bike lying 1–6 m behind the rear
// bumper, because the car's body blocks the low rays (self box: blocks, no return). Without the
// body the same rays would reach it. This is the geometry behind lidarBlind in the scenario.
const round = pattern({ hFov: 360, hStep: 0.4 }), dry = lidarWeather(0);
const ego = { id: "ego", self: true, rho: 1, min: [-4.5, 0, -0.9], max: [0, 1.45, 0.9] }; // front bumper at x = 0
let blind = 0;
for (const d of [1, 2, 3, 4, 5, 6, 7, 8]) { // the parking scene's slider range
  const bike = { id: "bike", rho: 1, min: [-4.5 - d - 0.6, 0, -0.65], max: [-4.5 - d, 0.35, 0.65] };
  const seen = scan(round, [-2.2, 1.75, 0], [ego, bike], { target: "bike", weather: dry, rain: 0, frame: 0 });
  const bare = scan(round, [-2.2, 1.75, 0], [bike], { target: "bike", weather: dry, rain: 0, frame: 0 });
  ok(!seen.hits.bike, `parking: roof LiDAR sees the bike ${d} m behind through its own car`);
  ok(!seen.hits.ego, "parking: returns from the sensor's own car");
  if (bare.hits.bike) blind++;
}
ok(blind >= 6, "parking: without the car body the bike should be visible at most distances");
// thin wire: a 2 cm wire level with a LiDAR channel gives a full row of returns; 0.5 m above the
// sensor it is hit only where a channel's height crosses it, so it gives few returns
{ const wire = (dy) => [{ id: "wire", rho: 1, x: 20, r: 0.01, yAt: () => 25 + dy }];
  const lvl = scan(pat, [0, 25, 0], [], { target: "wire", weather: dry, rain: 0, frame: 0, lines: wire(0) }).hits.wire || 0;
  const off = scan(pat, [0, 25, 0], [], { target: "wire", weather: dry, rain: 0, frame: 0, lines: wire(0.5) }).hits.wire || 0;
  ok(lvl >= 400, `wire level with a channel: only ${lvl} returns`);
  ok(off > 0 && off < 40, `wire 0.5 m above: ${off} returns, expected a few`);
  wireInfo = `${lvl} / ${off}`; }
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`test_lidar: ok (pattern ${pat.channels} × ${pat.cols} rays; 40 mm/h scan: ${a.n} returns, ${a.hits.car} on the car; thin wire level / 0.5 m above: ${wireInfo} returns)`);
