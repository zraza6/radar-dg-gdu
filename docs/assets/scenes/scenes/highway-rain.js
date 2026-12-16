// Scenario scene: highway, heavy rain. Everything that moves is a closed-form function of the
// scene time t (planScenario + rain), so any frame can be rendered exactly (scrub, film, tests).
import * as THREE from "three";
import { SCENARIOS, gRadar } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { rainPlan } from "../physics/rain.js";
import { dualCarriageway, gantry, car } from "../assets/library.js";
import { rainMesh, radarBeam, rangeWalls, lidarCloud, carBox, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = " ";
const S = SCENARIOS.find((s) => s.id === "highway-rain");
export const meta = {
  id: "highway-rain", title: "Highway, heavy rain",
  params: [
    { key: "rain", label: "Rain rate", min: 0, max: 100, step: 1, unit: "mm/h", value: S.rain },
    { key: "hazard", label: "Stopped car at", min: 60, max: 300, step: 5, unit: "m", value: 200 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
  ],
};
const LANE = 3.5, EGO_Z = 1.5 * LANE; // right lane of the ego carriageway
const ONCOMING = [{ x0: 260, z: -1 - 0.5 * LANE, v: 100 / 3.6 }, { x0: 420, z: -1 - 1.5 * LANE, v: 90 / 3.6 }]; // illustrative traffic
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 }; // roof mount behind the bumper, 10 Hz rotation; typical, assumed
const REFL = { car: 1, barrier: 0.4, rail: 0.6, gantry: 0.5 }; // relative to the target car; assumed

export const sources = {
  geometry: [{ what: "Lane width 3.5 m, car 4.5 × 1.8 × 1.45 m", src: "typical-dimensions", kind: "assumed" }],
  physics: [
    { what: "Radar rain attenuation, γ = k·R^α", src: "itu-p838-3", kind: "published" },
    { what: "Radar fog attenuation", src: "itu-p840-9", kind: "published" },
    { what: "Detection ranges", src: "sim-link-budget", kind: "simulated" },
    { what: "Drop sizes, N(D) = N0·e^(−ΛD)", src: "marshall-palmer-1948", kind: "published" },
    { what: "Drop fall speed, v(D) = 9.65 − 10.3·e^(−0.6D)", src: "atlas-1973", kind: "published" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 6 m/s² on a wet road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "Asphalt, grass and bark textures generated with Higgsfield (appearance only, no data)", src: null, kind: "generated" },
    { what: "Radar beam drawn as a visible volume (radar waves are invisible)", src: null, kind: "exaggerated" },
    { what: "Only a fraction of the drops is drawn; streak length is the fall in a 1/60 s shutter", src: null, kind: "exaggerated" },
    { what: "LiDAR points enlarged to 3 px; near-range rain returns at an illustrative rate", src: null, kind: "exaggerated" },
    { what: "Surface reflectivities relative to the car (road 0.15, barrier 0.4, rail 0.6)", src: null, kind: "assumed" },
  ],
};

export function create({ budget = 60000 } = {}) {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, rain = null, rainInfo = null, world = null;

  const sky = new THREE.Color("#2b333c"); scene.background = sky;
  scene.add(new THREE.HemisphereLight("#9fb0c2", "#1a1f24", 0.9));
  const sun = new THREE.DirectionalLight("#cfd8e3", 0.6); sun.position.set(-40, 60, 30); scene.add(sun);
  const ego = car({ color: "#c9cfd5" }), haz = car({ color: "#6d7782" });
  const others = ONCOMING.map(() => car({ color: "#4f5964", facing: -1 }));
  scene.add(ego.group, haz.group, ...others.map((o) => o.group), gantry(250, { zc: -0.5 }));
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);
  const W = 2 * LANE, SH = 2.5;
  const staticBoxes = [
    { id: "barrier", rho: REFL.barrier, min: [-60, 0, -0.75], max: [1000, 0.8, -0.25] },
    { id: "rail", rho: REFL.rail, min: [-60, 0.45, W + SH + 0.27], max: [1000, 0.75, W + SH + 0.33] },
    { id: "gantry", rho: REFL.gantry, min: [249.8, 0, -11.7], max: [250.2, 6.5, -11.3] },
    { id: "gantry", rho: REFL.gantry, min: [249.8, 0, 10.3], max: [250.2, 6.5, 10.7] },
    { id: "gantry", rho: REFL.gantry, min: [249.7, 6.1, -11.5], max: [250.3, 6.9, 10.5] },
  ];

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, over: { rain: params.rain } });
    if (world) scene.remove(world);
    world = dualCarriageway({ rain: params.rain, x1: Math.max(420, params.hazard + 120) }); scene.add(world);
    if (rain) { scene.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; }
    // visibility in rain (project model, illustrative): V ≈ 12·R^−0.6 km
    const V = params.rain > 0 ? 12000 * Math.pow(params.rain, -0.6) : 20000;
    scene.fog = new THREE.FogExp2(sky, fogDensity(V));
    rainInfo = rainPlan(params.rain, 70 * 14 * 30, budget);
    if (rainInfo.drawn > 0) { rain = rainMesh(rainInfo.drawn, params.rain); scene.add(rain); }
    haz.group.position.set(params.hazard + 4.5, 0, EGO_Z); // its rear is at the hazard distance
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32; // rolling without slip
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.25;
    haz.lights.indicator.emissiveIntensity = Math.floor(t * 1.5 * 2) % 2 === 0 ? 2.5 : 0; // hazard lights at 1.5 Hz
    ONCOMING.forEach((o, i) => { const xo = o.x0 - o.v * t; others[i].group.position.set(xo, 0, o.z); for (const w of others[i].wheels) w.rotation.z = xo / 0.32; });
    const boxes = [...staticBoxes, carBox(params.hazard + 4.5, EGO_Z, 1, "hazard"), ...ONCOMING.map((o) => carBox(o.x0 - o.v * t, o.z, -1, "oncoming"))];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, rain: params.rain, fog: S.fog, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, LANE, plan.ranges);
    if (rain) rain.update(t, camera);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, LANE), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + 2, 1.6, EGO_Z), text: `Stopped car, ${Math.round(params.hazard - x)} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 60, 0.9, EGO_Z] },
      chase: { pos: [x - 16, 5.5, EGO_Z + 4], look: [x + 45, 0, LANE] },
      top: { pos: [x + 90, 230, LANE], look: [x + 90, 0, LANE], up: [0, 0, -1], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. On a wet road at ${S.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `A car has stopped ${params.hazard}${NB}m ahead in ${params.rain}${NB}mm/h of rain. Press play.`;
  };
  const note = () => lidar.hits("hazard") ? `LiDAR returns on the stopped car this sweep: ${lidar.hits("hazard")}.` : `No LiDAR return on the stopped car yet: it is beyond the LiDAR range of ${Math.round(plan.ranges.lidar)}${NB}m.`;
  const footnote = () => `To scale in metres. Rain ${params.rain} mm/h: about ${Math.round(rainInfo.real / 1e6)} million drops of 0.5 mm or more fill the drawn volume; 1 in ${Math.round(rainInfo.oneIn).toLocaleString("en")} is shown. Radar beam drawn visible; radar attenuation ${gRadar(params.rain).toFixed(2)} dB/km (ITU-R P.838-3).`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
