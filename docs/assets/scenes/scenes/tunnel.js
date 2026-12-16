// Scenario scene: the end of a traffic jam in a tunnel full of radars. Mutual interference raises
// the radar's noise floor and shortens its range; mitigation removes part of it (MITIGATION_DB in physics.js, assumed).
// Here radar is the weakest sensor, while the lit tunnel suits the camera and LiDAR.
import * as THREE from "three";
import { SCENARIOS, ranges, weatherOf, MITIGATION_DB } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { tunnel, car } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "tunnel");
export const meta = {
  id: "tunnel", title: "Tunnel full of radars",
  params: [
    { key: "interf", label: "Interference above noise", min: 0, max: 30, step: 1, unit: "dB", value: S.interf },
    { key: "mitig", label: "Interference mitigation", options: [["off", "Off"], ["on", `On (−${MITIGATION_DB} dB, assumed)`]], value: "off" },
    { key: "speed", label: "Speed", min: 50, max: 110, step: 5, unit: "km/h", value: S.speed },
    { key: "hazard", label: "End of the queue at", min: 60, max: 300, step: 5, unit: "m", value: 160 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2, OTHER_Z = -LANE / 2;
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };
const QUEUE = [0, 7, 14, 21, 28]; // gaps of 7 m between stopped cars (typical, assumed)
const PASSING = [{ x0: -30, v: 95 / 3.6 }, { x0: 25, v: 92 / 3.6 }, { x0: 70, v: 98 / 3.6 }]; // traffic in the other lane before the queue (illustrative)

export const sources = {
  geometry: [{ what: "Two-lane tunnel, walkways, light strips every 10 m, queue gaps 7 m", src: "typical-dimensions", kind: "assumed" }],
  physics: [
    { what: "Interference as a raised noise floor, loss = 10·log10(1 + 10^(I/10)) dB", src: "sim-link-budget", kind: "simulated" },
    { what: `Mitigation removes ${MITIGATION_DB} dB of interference`, src: null, kind: "assumed" },
    { what: "Camera range in a lit tunnel (85 % of daylight)", src: "sim-link-budget", kind: "assumed" },
    { what: "Detection ranges", src: "sim-link-budget", kind: "simulated" },
    { what: "Mutual interference between automotive radars (a verified review still to be registered)", src: null, kind: "pending verification" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "Other cars' radar cones drawn to show where interference comes from; their number is illustrative", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, worldBoxes = [], lightXs = [];

  scene.background = new THREE.Color("#111418");
  scene.fog = new THREE.FogExp2("#111418", 0.0025);
  scene.add(new THREE.HemisphereLight("#cfd8e3", "#2a2d31", 0.55));
  const tubeLights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight("#eef3f8", 26, 18, 1.5); scene.add(l); return l; });
  const ego = car({ color: "#c9cfd5" }); ego.lights.head.emissiveIntensity = 2;
  const queue = QUEUE.flatMap((dx, i) => [car({ color: ["#5a3b3b", "#2f3d4a", "#4a4a40", "#39424b", "#503f30"][i] }), car({ color: ["#3d454e", "#6b6f75", "#2e3a33", "#4b3d4a", "#555046"][i] })]);
  const passing = PASSING.map(() => car({ color: "#59616a" }));
  scene.add(ego.group, ...queue.map((c) => c.group), ...passing.map((c) => c.group));
  queue.forEach((c) => (c.lights.tail.emissiveIntensity = 2.2)); // brake lights on in the queue
  const beam = radarBeam(); scene.add(beam);
  const others = PASSING.map(() => { const b = radarBeam(); b.material = b.material.clone(); b.material.uniforms = { uColor: { value: new THREE.Color("#ff6474") } }; scene.add(b); return b; });
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);

  const weather = () => ({ interf: params.interf, mitig: params.mitig === "on" });
  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, over: weather() });
    if (world) scene.remove(world);
    const tn = tunnel({ x1: params.hazard + 180 }); world = tn.group; worldBoxes = tn.boxes; lightXs = tn.lights; scene.add(world);
    QUEUE.forEach((dx, i) => { queue[2 * i].group.position.set(params.hazard + dx + 4.5, 0, EGO_Z); queue[2 * i + 1].group.position.set(params.hazard + dx + 3 + 4.5, 0, OTHER_Z); });
    return plan;
  }

  // passing cars stop at the queue's end in their lane (with a gap of 7 m), deterministic in t
  const passX = (o, i, t) => Math.min(o.x0 + o.v * t, params.hazard + 3 - 7 * (i + 1));
  function setTime(t) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.4;
    PASSING.forEach((o, i) => { const px = passX(o, i, t); passing[i].group.position.set(px, 0, OTHER_Z); for (const w of passing[i].wheels) w.rotation.z = -px / 0.32;
      others[i].place(px, 0.5, OTHER_Z, params.interf > 0 ? 40 : 0); }); // their radars, drawn short: they point ahead, not at us
    [...lightXs].sort((a, b) => Math.abs(a - x - 15) - Math.abs(b - x - 15)).slice(0, 6).forEach((lx, i) => tubeLights[i].position.set(lx, 6.5, 0));
    const boxes = [...worldBoxes, ...QUEUE.flatMap((dx, i) => [carBox(params.hazard + dx + 4.5, EGO_Z, 1, i ? "queue" : "hazard"), carBox(params.hazard + dx + 7.5, OTHER_Z, 1, "queue")]),
      ...PASSING.map((o, i) => carBox(passX(o, i, t), OTHER_Z, 1, "passing"))];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + 2, 1.7, EGO_Z), text: `End of the queue, ${Math.max(0, Math.round(params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 60, 1.0, EGO_Z] },
      chase: { pos: [x - 13, 3.8, EGO_Z - 1.5], look: [x + 45, 1.2, 0] },
      top: { pos: [x + 80, 180, 0], look: [x + 80, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const radarAt = (I, mitig) => ranges(weatherOf(S, { interf: I, mitig }), S.target).radar;
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `A traffic jam has stopped ${params.hazard}${NB}m ahead inside the tunnel. Press play.`;
  };
  const note = () => params.interf > 0
    ? `Interference at ${params.interf}${NB}dB above noise cuts the radar from ${Math.round(radarAt(0, false))}${NB}m to ${Math.round(radarAt(params.interf, false))}${NB}m; mitigation would bring it to ${Math.round(radarAt(params.interf, true))}${NB}m.`
    : `Without interference the radar reaches ${Math.round(radarAt(0, false))}${NB}m.`;
  const footnote = () => `To scale in metres. Interference is modelled as a single raised noise floor; real interference depends on chirp timing, bandwidth and antenna patterns. The ${MITIGATION_DB}\u202fdB of mitigation is an assumed value.`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
