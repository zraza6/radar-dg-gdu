// Scenario scene: an autonomous pallet truck in a dusty high-bay warehouse; a worker steps out of a
// cross-aisle into its path. Dust is treated as fog for light (Koschmieder visibility, Kim model for
// the LiDAR); there is no ITU-R P.840 term for radar because dust is not liquid water. Ranges and
// braking from physics.js via planScenario.
import * as THREE from "three";
import { SCENARIOS, VEHICLES, fogVis, kimDbPerKm } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { warehouse, palletRobot, pedestrian } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, fogDensity, snowMesh, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "warehouse");
export const meta = {
  id: "warehouse", title: "Dusty warehouse",
  params: [
    { key: "fog", label: "Dust (visibility)", min: 10, max: 70, step: 1, value: S.fog, display: (v) => `${Math.round(fogVis(v))}${NB}m` },
    { key: "speed", label: "Robot speed", min: 4, max: 12, step: 1, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Worker steps out at", min: 4, max: 40, step: 1, unit: "m", value: 30 },
    { key: "brakeSensor", label: "Stops on the detection of", options: [["lidar", "LiDAR"], ["radar", "Radar"], ["camera", "Camera"]], value: "lidar" },
  ],
};
const WALK = 1.4, STEP_HZ = 0.9; // walking speed and gait, typical (assumed)

export const sources = {
  geometry: [
    { what: "Aisle 3.6 m, racking 9 m high in 2.7 m bays, cross-aisle 3 m, pallet truck 2.2 m with a 2.2 m mast, worker 1.75 m", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Dust treated as fog for light: visibility V = 3.912/σ (dust as fog is our simplification)", src: "visibility-2pct", kind: "published" },
    { what: "LiDAR extinction from visibility at 905 nm (Kim model)", src: "kim-2001", kind: "published" },
    { what: "No radar attenuation from dust (ITU-R P.840 covers liquid water only)", src: "itu-p840-9", kind: "simplified" },
    { what: "Detection ranges for a worker indoors (camera, LiDAR, radar)", src: "sim-link-budget", kind: "simulated" },
  ],
  behaviour: [
    { what: `Robot reaction ${VEHICLES.robot.latency} s, deceleration ${VEHICLES.robot.decel[0]} m/s²`, src: "assumption-braking", kind: "assumed" },
    { what: "Walking speed 1.4 m/s and gait 0.9 Hz", src: null, kind: "assumed (typical values)" },
    { what: "Detection uses distance only: the racks hiding the worker before they step out are not modelled", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Airborne dust drawn as slowly drifting points; the beacon and the blue floor spot", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
  ],
};

export function create({ budget = 40000 } = {}) {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null;

  const dustCol = new THREE.Color("#9c958a"); scene.background = dustCol;
  scene.fog = new THREE.FogExp2(dustCol, 0.01);
  scene.add(new THREE.HemisphereLight("#e6e2da", "#4a4640", 0.9));
  const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight("#f2f5ff", 60, 26, 1.4); scene.add(l); return l; });
  const robot = palletRobot(); scene.add(robot.group);
  const worker = pedestrian({ cloth: "#c8d43a" }); scene.add(worker.group); // hi-vis vest colour
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 3.6), lidar = lidarCloud(scene);
  const dust = snowMesh(Math.round(budget * 0.5), { box: [40, 10, 14], fall: 0.04, color: [0.86, 0.8, 0.7], alpha: 0.4, sizeK: 10, sway: 0.25, seed: 7 }); scene.add(dust);
  let face = 1.8, lights = [];

  // the worker walks out of the cross-aisle from t = 0, stops in the robot's path and turns to face
  // it (the model treats them as an obstacle at the crossing from the start)
  const from = () => -(face + 2.5);
  const workerZ = (t) => Math.min(0, from() + WALK * t);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, over: { fog: params.fog }, tail: 1.5 });
    if (world) scene.remove(world);
    const w = warehouse({ x1: Math.max(90, params.hazard + 50), gapAt: params.hazard - 1.5 }); world = w.group; face = w.face; lights = w.lights; scene.add(world);
    world.userData.boxes = w.boxes;
    scene.fog.density = fogDensity(fogVis(params.fog));
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), [lx, ly] = robot.sensors.lidar, [rx, ry] = robot.sensors.radar;
    robot.group.position.set(x, 0, 0); robot.setTime(t);
    [...lights].sort((a, b) => Math.abs(a - x - 8) - Math.abs(b - x - 8)).slice(0, 6).forEach((lxp, i) => lamps[i].position.set(lxp, 11.5, 0));
    const z = workerZ(t), walking = z < 0, tStop = -from() / WALK;
    worker.group.position.set(params.hazard + 0.15, 0, z); worker.setPose(walking ? t * STEP_HZ : 0);
    // heading: towards +z while walking, then a half-second turn to face the robot (−x)
    worker.group.rotation.y = walking ? -Math.PI / 2 : -Math.PI / 2 - (Math.PI / 2) * Math.min(1, (t - tStop) / 0.5);
    const self = { id: "robot", self: true, rho: 1, min: [x - robot.length, 0, -0.55], max: [x, 2.3, 0.55] };
    const w = { id: "hazard", rho: 1, min: [params.hazard, 0, z - 0.25], max: [params.hazard + 0.3, 1.75, z + 0.25] };
    lidar.update([x + lx, ly, 0], [self, w, ...world.userData.boxes], { target: S.target, fog: params.fog, frame: Math.floor(t * 10), maxRange: 80 });
    beam.place(x + rx, ry - 1, 0, plan.ranges.radar);
    walls.place(x, 0, plan.ranges, 1, 1.3);
    dust.update(t, camera);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + 0.15, 1.95, workerZ(t)), text: `Worker, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 1.05, 2.15, 0.2], look: [x + 25, 1.0, 0] },   // from the mast camera
      chase: { pos: [x - 7, 3.4, -1.1], look: [x + 12, 1.0, 0] },
      top: { pos: [x + 14, 42, 0], look: [x + 14, 0, 0], up: [0, 0, -1], fov: 36 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h the robot needs ${plan.stopDistance.toFixed(1)}${NB}m to stop.`
      : `In dust with ${Math.round(fogVis(params.fog))}${NB}m of visibility, a pallet robot drives at ${params.speed}${NB}km/h; a worker steps out ${params.hazard}${NB}m ahead. Press play.`;
  };
  const note = () => `In this dust the LiDAR loses ${kimDbPerKm(fogVis(params.fog)).toFixed(0)}${NB}dB/km each way and reaches ${Math.round(plan.ranges.lidar)}${NB}m; returns on the worker this sweep: ${lidar.hits("hazard")}.`;
  const footnote = () => `To scale in metres. Dust is modelled as fog for light (visibility ${Math.round(fogVis(params.fog))} m); radar has no dust term. Racking, robot and worker sizes are typical values.`;
  const setEgoVisible = (on) => { robot.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
