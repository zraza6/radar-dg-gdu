// Scenario scene: reversing out of a bay in an underground car park. A child's bike lies behind the
// car. The scenario marks the roof LiDAR as blind here (lidarBlind); the scene shows why: with a
// 360° pattern from the roof, the car's own body blocks the low rays behind it (physics/lidar.js,
// self boxes). The rear camera and rear radar ranges come from the same model as every scene.
import * as THREE from "three";
import { SCENARIOS } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { pattern, scan, lidarWeather } from "../physics/lidar.js";
import { carPark, car, kidsBike } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "parking");
export const meta = {
  id: "parking", title: "Reversing in a car park",
  params: [
    { key: "speed", label: "Reversing speed", min: 2, max: 10, step: 1, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Bike behind the bumper", min: 1, max: 8, step: 0.5, unit: "m", value: 3 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["lidar", "Roof LiDAR"], ["radar", "Rear radar"], ["camera", "Rear camera"]], value: "lidar" },
  ],
};
const BAY = 8, LIDAR = { dx: -2.2, y: 1.75 }, RATE = 10; // ego bay index; LiDAR on the roof, 2.2 m behind the front bumper
const NAME = { camera: "Rear camera", radar: "Rear radar", lidar: "Roof LiDAR" };

export const sources = {
  geometry: [
    { what: "Bays 2.5 × 5 m, aisles 6 m, clear height 2.6 m, car 4.5 × 1.8 × 1.45 m, child's bike with 20-inch wheels lying on its side (about 0.35 m high)", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Roof LiDAR blind behind the car (scenario setting); rear camera and rear radar ranges for a small bike", src: "sim-link-budget", kind: "simulated" },
    { what: "Blind zone: rays from a 32-channel pattern (−16° to +15°) over 360°, blocked by the car's own body drawn as a box", src: null, kind: "simplified" },
  ],
  behaviour: [
    { what: "Reaction 0.5 s, 8 m/s² on a dry floor", src: "assumption-braking", kind: "assumed" },
    { what: "The car reverses straight back; ultrasonic parking sensors are not modelled", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged; LiDAR returns from the ceiling not drawn", src: null, kind: "exaggerated" },
    { what: "Detection uses distance only: the bike is assumed inside the rear camera's and radar's field of view", src: null, kind: "simplified" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  const park = carPark(), ego0 = park.bays[BAY], EGO_Z = ego0.z, XF0 = ego0.xf;
  let plan = null;

  scene.background = new THREE.Color("#141719");
  scene.add(park.group);
  scene.add(new THREE.HemisphereLight("#c8d2dc", "#3a3c3e", 0.9));
  const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight("#eef4ff", 14, 16, 1.4); scene.add(l); return l; });
  const ego = car({ color: "#c9cfd5" });
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 20), new THREE.MeshStandardMaterial({ color: "#1d2124", roughness: 0.4, metalness: 0.5 }));
  scene.add(ego.group, puck);
  const bike = kidsBike(); scene.add(bike.group);
  // parked cars in about two bays out of three (seeded), never in the ego bay or the bay facing it
  let s = 5; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const palette = ["#3d454e", "#5a3b3b", "#2f3d4a", "#7c8087", "#39424b", "#503f30", "#d6d8da", "#22262a"];
  const facing = park.bays.find((b) => b.facing < 0 && Math.abs(b.z - EGO_Z) < 0.1 && b.xf > -20);
  const parked = park.bays.filter((b) => b !== ego0 && b !== facing && rnd() < 0.68);
  for (const b of parked) { const c = car({ color: palette[Math.floor(rnd() * palette.length)], facing: b.facing }); c.group.position.set(b.xf, 0, b.z); scene.add(c.group); }
  const parkedBoxes = parked.map((b) => carBox(b.xf, b.z, b.facing, "parked"));
  const ceiling = { id: "ceiling", self: true, rho: 0.4, min: [-80, park.height, -30], max: [5, park.height + 0.3, 30] };
  const beam = radarBeam(); beam.rotation.y = Math.PI; scene.add(beam); // rear radar: points backwards
  const walls = rangeWalls(scene, 5), lidar = lidarCloud(scene, { hFov: 360, hStep: 0.4 });
  const bikeAt = (hazard) => XF0 - 4.5 - hazard - bike.half[0]; // bike centre: its near edge is `hazard` behind the rear bumper

  // blind zone, from the same geometry: first distance behind the bumper at which the roof LiDAR,
  // over its own body, gets a return from the bike (0.5 m steps)
  const blindTo = (() => {
    const pat = pattern({ hFov: 360, hStep: 0.4 }), w = lidarWeather(0), o = [XF0 + LIDAR.dx, LIDAR.y, EGO_Z];
    for (let d = 0.5; d <= 25; d += 0.5) {
      const xb = XF0 - 4.5 - d - 2 * bike.half[0];
      const b = { id: "bike", rho: 1, min: [xb, 0, EGO_Z - bike.half[2]], max: [xb + 2 * bike.half[0], bike.half[1], EGO_Z + bike.half[2]] };
      if (scan(pat, o, [{ ...carBox(XF0, EGO_Z, 1, "ego"), self: true }, b], { target: "bike", weather: w, rain: 0, frame: 0 }).hits.bike) return d;
    }
    return Infinity;
  })();

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: 1.5 });
    bike.group.position.set(bikeAt(params.hazard), 0, EGO_Z);
    return plan;
  }

  function setTime(t) {
    const xf = XF0 - plan.x(t), rear = xf - 4.5, braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(xf, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = plan.x(t) / 0.32; // rolling backwards
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.5;
    puck.position.set(xf + LIDAR.dx, LIDAR.y - 0.06, EGO_Z);
    [...park.lights].sort((a, b) => Math.hypot(a[0] - rear, a[1] - EGO_Z) - Math.hypot(b[0] - rear, b[1] - EGO_Z)).slice(0, 6)
      .forEach(([lx, lz], i) => lamps[i].position.set(lx, park.height - 0.2, lz));
    const xb = bikeAt(params.hazard), h = bike.half;
    const boxes = [{ ...carBox(xf, EGO_Z, 1, "ego"), self: true }, { id: "hazard", rho: 1, min: [xb - h[0], 0, EGO_Z - h[2]], max: [xb + h[0], h[1], EGO_Z + h[2]] },
      ...parkedBoxes, ...park.boxes, ceiling];
    lidar.update([xf + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, frame: Math.floor(t * RATE), maxRange: 60 });
    beam.place(rear, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(rear, EGO_Z, plan.ranges, -1);
  }

  function labels(t) {
    const xf = XF0 - plan.x(t), rear = xf - 4.5, out = [];
    for (const k of ["camera", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(rear - plan.ranges[k], 2.2, EGO_Z), text: `${NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "lidar", pos: new THREE.Vector3(xf + LIDAR.dx, LIDAR.y + 0.1, EGO_Z), text: `${NAME.lidar}: no view of the floor behind`, sensor: "lidar" });
    out.push({ id: "hazard", pos: new THREE.Vector3(bikeAt(params.hazard), 0.5, EGO_Z), text: `Child's bike, ${Math.max(0, params.hazard - plan.x(t)).toFixed(1)} m behind` });
    return out;
  }
  function views(t) {
    const xf = XF0 - plan.x(t);
    return {
      driver: { pos: [xf - 2.3, 1.15, EGO_Z - 0.35], look: [xf - 14, 0.2, EGO_Z] },          // over the shoulder
      chase: { pos: [xf - 13.5, 1.9, EGO_Z - 0.4], look: [xf - 3, 0.5, EGO_Z] },            // from the empty bay across the aisle
      top: { pos: [xf - 9, 45, EGO_Z], look: [xf - 9, 0, EGO_Z], up: [-1, 0, 0], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. Reversing at ${params.speed}${NB}km/h the car needs ${plan.stopDistance.toFixed(1)}${NB}m to stop.`
      : `Reversing out of a bay at ${params.speed}${NB}km/h; a child's bike lies ${params.hazard}${NB}m behind the bumper. Press play.`;
  };
  const note = () => `The roof LiDAR gets ${lidar.hits("hazard")} returns from the bike this sweep: the car's own body blocks its low rays behind the car up to about ${blindTo}${NB}m.`;
  const footnote = () => `To scale in metres. The blind zone (${blindTo} m behind the bumper) is computed with the car drawn as a box and a 32-channel pattern from −16° to +15°; a real body and mount change it. Ultrasonic parking sensors, made for the first metres, are not modelled. The ${SENSOR_NAME.camera.toLowerCase()} and radar ranges are for a small bike in car-park lighting.`;
  const setEgoVisible = (on) => { ego.group.visible = on; puck.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
