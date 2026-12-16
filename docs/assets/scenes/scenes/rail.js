// Scenario scene: a level crossing at dusk in snow. A car has stalled across the track behind lowered
// barriers; a regional train approaches. The train needs far more distance to stop than any of its
// onboard sensors sees (ranges and braking from physics.js; train deceleration on snow assumed).
// Timing and detections come from planScenario.
import * as THREE from "three";
import { SCENARIOS, VEHICLES, fogVis, weatherOf, stopping } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { railLine, levelCrossing, train, car, RAIL_TOP } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, fogDensity, snowMesh, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "rail");
export const meta = {
  id: "rail", title: "Level crossing in snow",
  params: [
    { key: "speed", label: "Train speed", min: 40, max: 160, step: 10, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Crossing ahead at", min: 200, max: 1200, step: 50, unit: "m", value: 800 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
  ],
};
const SENS = { lidar: [0.15, 2.0], radar: [0.12, 1.0] }; // on the nose: x offset ahead of the tip, height above the rail (assumed)
const SNOW_SHARE = 0.45; // fewer drawn flakes than the snowstorm scene: the views here are wider (illustrative)
const CAR_W = 1.8; // the stalled car stands across the track: its 1.8 m width lies along the track

export const sources = {
  geometry: [
    { what: "Standard gauge 1.435 m, sleepers every 0.6 m, catenary masts every 60 m, two-car regional train 2 × 26 m, crossing road 6.5 m", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Detection ranges for a car on the track in fog and snow (camera, LiDAR, radar)", src: "sim-link-budget", kind: "simulated" },
    { what: "Snow attenuation for radar and LiDAR", src: null, kind: "illustrative stand-in" },
  ],
  behaviour: [
    { what: `Train reaction ${VEHICLES.train.latency} s and deceleration on snow ${VEHICLES.train.decel[2]} m/s²`, src: "assumption-braking", kind: "assumed" },
    { what: "Trackside obstacle detection at the crossing is not modelled", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Crossing lights alternate at about 1 Hz; catenary wires drawn as single lines", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged; snowflakes drawn near the viewer only; the top view is drawn without the fog", src: null, kind: "exaggerated" },
  ],
};

export function create({ budget = 24000 } = {}) {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, worldBoxes = [], xing = null;

  const dusk = new THREE.Color("#56606d"); scene.background = dusk;
  scene.add(new THREE.HemisphereLight("#9aa7b8", "#2c3038", 0.85));
  const sky = new THREE.DirectionalLight("#ffb27a", 0.4); sky.position.set(600, 40, -200); scene.add(sky);
  const unit = train(); scene.add(unit.group);
  const head = new THREE.SpotLight("#fff4e0", 4000, 0, 0.18, 0.7, 2); scene.add(head, head.target); // train headlights (illustrative)
  const stalled = car({ color: "#7a2e2a" }); stalled.group.rotation.y = -Math.PI / 2; // across the track, facing +z
  stalled.lights.tail.emissiveIntensity = 1.2; // hazard lights on (illustrative)
  scene.add(stalled.group);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 6), lidar = lidarCloud(scene);
  const flakes = snowMesh(Math.max(1, Math.round(budget * SNOW_SHARE))); scene.add(flakes);
  const w0 = weatherOf(S), V = fogVis(w0.fog), Vs = Math.pow(w0.snow, -0.7) * 1000, Veff = 1 / (1 / V + 1 / Vs);
  const fogK = fogDensity(Veff); scene.fog = new THREE.FogExp2(dusk, fogK);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: 3 });
    if (world) scene.remove(world);
    if (xing) scene.remove(xing.group);
    const r = railLine({ x1: params.hazard + 500 }); world = r.group; worldBoxes = r.boxes; scene.add(world);
    xing = levelCrossing(params.hazard + CAR_W / 2); scene.add(xing.group);
    // the car's centre over the track centre; its near side is `hazard` ahead of the train's nose
    stalled.group.position.set(params.hazard + CAR_W / 2, 0, 2.25); // front bumper at z = +2.25, body towards −z
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    unit.group.position.set(x, RAIL_TOP, 0);
    for (const w of unit.wheels) w.rotation.z = -x / 0.42;
    head.position.set(x + 0.2, RAIL_TOP + 1.3, 0); head.target.position.set(x + 120, 0, 0);
    xing.setTime(t);
    stalled.lights.tail.emissiveIntensity = Math.floor(t * 1.5) % 2 ? 2.4 : 0.3; // hazard lights blinking
    const boxes = [{ id: "hazard", rho: 1, min: [params.hazard, 0, -2.25], max: [params.hazard + CAR_W, 1.45, 2.25] }, ...xing.boxes,
      ...worldBoxes.filter((b) => b.min[0] > x - 10 && b.min[0] < x + 300)];
    lidar.update([x + SENS.lidar[0], RAIL_TOP + SENS.lidar[1], 0], boxes, { target: S.target, fog: S.fog, snow: S.snow, frame: Math.floor(t * 10), maxRange: 300 });
    beam.place(x + SENS.radar[0], RAIL_TOP + SENS.radar[1], 0, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
    flakes.update(t, camera);
    // the top view looks down from hundreds of metres: drawn with a thin haze instead of the fog
    if (camera) scene.fog.density = camera.position.y > 150 ? 0.0004 : fogK;
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 3.2, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    // where the train would stop if it braked now (shown until the brakes come on)
    if (!plan.events.some((e) => e.id === "brakes-on" && t >= e.t)) out.push({ id: "stop", pos: new THREE.Vector3(x + plan.stopDistance, 0.8, 2.2), text: `Stopping distance ${Math.round(plan.stopDistance)} m` });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + CAR_W / 2, 1.8, 0), text: `Stalled car, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 1.4, RAIL_TOP + 2.7, -0.6], look: [x + 150, 1.5, 0] },
      chase: { pos: [x - 68, 14, -10], look: [x + 90, 0, 1] },
      top: { pos: [x + 300, 700, 0], look: [x + 300, 0, 0], up: [0, 0, -1], fov: 40 },
    };
  }
  const dryStop = () => stopping("train", params.speed, { ...weatherOf(S), snow: 0 }).stop;
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}.`
      : `At dusk in snow, a car has stalled on a level crossing ${params.hazard}${NB}m ahead of a train at ${params.speed}${NB}km/h. Press play.`;
  };
  const note = () => {
    const far = Math.max(plan.ranges.camera, plan.ranges.lidar, plan.ranges.radar);
    return `On snow at ${params.speed}${NB}km/h the train needs ${Math.round(plan.stopDistance)}${NB}m to stop (${Math.round(dryStop())}${NB}m on dry rails)` +
      (plan.stopDistance > far ? `, more than its farthest-seeing sensor, radar at ${Math.round(far)}${NB}m.` : `; radar sees ${Math.round(far)}${NB}m.`);
  };
  const footnote = () => `To scale in metres. Visibility about ${Math.round(Veff)} m (fog ${Math.round(V)} m combined with snow). Snow attenuation is an illustrative stand-in; the train's reaction time and deceleration are assumed values. Trackside obstacle detection at crossings is not modelled.`;
  const setEgoVisible = (on) => { unit.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
