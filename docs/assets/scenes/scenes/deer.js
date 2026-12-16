// Scenario scene: a rural road through woods at night, light mist. A roe deer stands in the lane.
// The camera's night range for a deer comes from physics.js TARGETS (assumed, low beams); LiDAR and
// radar bring their own illumination. Timing and detections come from planScenario.
import * as THREE from "three";
import { SCENARIOS, fogVis } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { countryRoad, car, deer } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "deer");
export const meta = {
  id: "deer", title: "Rural road, deer at night",
  params: [
    { key: "speed", label: "Speed", min: 50, max: 130, step: 5, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Deer at", min: 30, max: 200, step: 5, unit: "m", value: 100 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "camera" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2;
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };
const REFL = { post: 0.8 }; // relative to the target; assumed
const SECOND = { dx: -14, z: LANE + 4.5 }; // a second deer grazing at the forest edge (illustrative)

export const sources = {
  geometry: [
    { what: "Lane 3.5 m, reflector posts every 10 m, roe deer about 0.7 m at the shoulder and 1.1 m long", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Detection ranges for a deer at night (camera with low beams, LiDAR, radar), light mist from the scenario", src: "sim-link-budget", kind: "simulated" },
  ],
  behaviour: [
    { what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" },
    { what: "The deer stands still in the lane; real animals may run, stop or turn back", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Eyeshine drawn brighter as the low beams get closer; not part of the model", src: null, kind: "illustrative" },
    { what: "The second deer at the forest edge is scenery only", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
    { what: "Detection uses distance only: the deer is assumed inside every sensor's field of view", src: null, kind: "simplified" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, posts = [];

  const night = new THREE.Color("#05070a");
  scene.background = night;
  scene.add(new THREE.HemisphereLight("#3a4860", "#06080a", 0.32)); // moonlit sky, very dim
  const moon = new THREE.DirectionalLight("#9fb2cc", 0.12); moon.position.set(-40, 60, -30); scene.add(moon);
  const ego = car({ color: "#c9cfd5" });
  ego.lights.head.emissiveIntensity = 3;
  // low beam as two inverse-square spots: a wide, weak spread near the car and a narrow hot spot
  // just under the horizon that carries the light far down the road (illustrative intensities)
  const head = new THREE.SpotLight("#fff4e0", 900, 0, 0.36, 0.8, 2), hot = new THREE.SpotLight("#fff4e0", 12000, 0, 0.07, 0.9, 2);
  scene.add(head, head.target, hot, hot.target);
  const doe = deer(), other = deer({ coat: "#6e5440" });
  doe.group.rotation.y = Math.PI / 2;   // side-on across the lane, facing the left verge
  other.group.rotation.y = -0.4;
  scene.add(ego.group, doe.group, other.group);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed });
    if (world) scene.remove(world);
    const r = countryRoad({ x1: Math.max(320, params.hazard + 140), seed: 19 }); world = r.group; posts = r.posts; scene.add(world);
    const V = fogVis(S.fog);
    scene.fog = new THREE.FogExp2(night, V < 10000 ? fogDensity(V) : 0.00005);
    doe.group.position.set(params.hazard + 0.15, 0, EGO_Z);
    other.group.position.set(params.hazard + SECOND.dx, 0, SECOND.z);
    return plan;
  }

  function setTime(t) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.4;
    head.position.set(x - 0.1, 0.7, EGO_Z); head.target.position.set(x + 25, 0, EGO_Z);
    hot.position.set(x - 0.1, 0.7, EGO_Z); hot.target.position.set(x + 80, 0, EGO_Z);
    // the deer in the lane looks towards the car; the other one grazes and lifts its head now and then
    doe.setPose(0, { look: (60 + 6 * Math.sin(t * 0.9)) * Math.PI / 180 });
    other.setPose(0, { head: 0.5 + 0.5 * Math.cos(t * 0.6), look: 0 });
    const d = Math.max(1, params.hazard - x);
    // illustrative eyeshine: brighter as the low beams get closer, faint beyond about 80 m
    const shine = Math.min(1, (40 / d) ** 2);
    doe.eyes.emissiveIntensity = 3 * shine; doe.glint.opacity = shine;
    other.eyes.emissiveIntensity = 0; other.glint.opacity = 0;
    const boxes = [
      { id: "hazard", rho: 1, min: [params.hazard, 0, EGO_Z - 0.55], max: [params.hazard + 0.3, 1.1, EGO_Z + 0.55] },
      { id: "deer2", rho: 1, min: [params.hazard + SECOND.dx - 0.5, 0, SECOND.z - 0.3], max: [params.hazard + SECOND.dx + 0.5, 0.9, SECOND.z + 0.3] },
      ...posts.filter(([px]) => px > x - 10 && px < x + 250).map(([px, pz]) => ({ id: "post", rho: REFL.post, min: [px - 0.06, 0, pz - 0.06], max: [px + 0.06, 1, pz + 0.06] })),
    ];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, fog: S.fog, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard, 1.3, EGO_Z), text: `Deer, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 60, 0.7, EGO_Z] },
      chase: { pos: [x - 13, 4.5, EGO_Z - 3], look: [x + 35, 0.5, 1] },
      top: { pos: [x + 60, 160, 0], look: [x + 60, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h on a dry road the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `At night on a road through the woods, a deer stands in the lane ${params.hazard}${NB}m ahead. Press play.`;
  };
  // the camera sees the deer at its range, or at once if the deer is already closer than that
  const note = () => {
    const seen = Math.min(params.hazard, plan.ranges.camera), margin = seen - plan.stopDistance;
    return margin < 0
      ? `At ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop, more than the ${Math.round(seen)}${NB}m at which the camera sees the deer with low beams.`
      : `At ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop; the camera sees the deer at ${Math.round(seen)}${NB}m, a margin of ${Math.round(margin)}${NB}m.`;
  };
  const footnote = () => `To scale in metres. The camera's night range for a deer (${Math.round(plan.ranges.camera)}${NB}m) is an assumed value for low beams; high beams are not modelled. Light mist: ${Math.round(fogVis(S.fog))}${NB}m of visibility.`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
