// Scenario scene: a city street at night. A pedestrian in dark clothes steps out between parked
// cars and crosses. The camera needs light (night range from physics.js TARGETS, assumed); LiDAR and
// radar bring their own. Timing and detections come from planScenario; the pedestrian's crossing is
// timed so that, without braking, they would be in the ego lane when the car arrives.
import * as THREE from "three";
import { SCENARIOS } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { cityStreet, car, pedestrian } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, SENSOR_NAME, SENSOR_COLOR } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "night-pedestrian");
export const meta = {
  id: "night-pedestrian", title: "City street at night",
  params: [
    { key: "speed", label: "Speed", min: 30, max: 90, step: 5, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Pedestrian steps out at", min: 20, max: 120, step: 5, unit: "m", value: 60 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
    { key: "micro", label: "Limb velocities (micro-Doppler)", options: [["on", "Shown"], ["off", "Hidden"]], value: "on" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2, WALK = 1.4, STEP_HZ = 0.9; // walking 1.4 m/s, gait cycle 0.9 Hz (≈1.8 steps/s); typical, assumed
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };
const PARKED = [-26, -19, -12, -4.6, 6, 14]; // parked cars on the right, relative to the crossing point (front bumpers)

export const sources = {
  geometry: [
    { what: "Lanes 3.5 m, parking lanes 2.2 m, lamps every 30 m, pedestrian 1.75 m", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Detection ranges at night (camera 45 m for a pedestrian, LiDAR 150 m, radar 120 m)", src: "sim-link-budget", kind: "simulated" },
    { what: "Walking speed 1.4 m/s and gait 0.9 Hz", src: null, kind: "assumed (typical values)" },
    { what: "Moving limbs add Doppler modulations to the body's return (micro-Doppler)", src: "chen-2006-microdoppler", kind: "published" },
    { what: "Limb speeds in the arrows: from the walking rig (assumed gait); the radar measures only the part along its line of sight", src: null, kind: "simulated" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "Light pools under the lamps drawn as soft discs; window lights drawn in code", src: null, kind: "exaggerated" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
    { what: "Detection uses distance only: the pedestrian is assumed inside every sensor's field of view, and the model treats them as an obstacle at the crossing point", src: null, kind: "simplified" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, worldBoxes = [], lampXs = [];

  scene.background = new THREE.Color("#06080b");
  scene.fog = new THREE.FogExp2("#06080b", 0.006);
  scene.add(new THREE.HemisphereLight("#2a3340", "#07090b", 0.18));
  // the six lamps nearest the car give real light (moved each frame); the rest are emissive only
  const lampLights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight("#ffd9a0", 30, 22, 1.6); scene.add(l); return l; });
  const ego = car({ color: "#c9cfd5" });
  ego.lights.head.emissiveIntensity = 3;
  const head = new THREE.SpotLight("#fff4e0", 90, 75, 0.36, 0.55, 1.2); // low beam: about 20° half-angle, aimed slightly down (illustrative)
  scene.add(head, head.target);
  const person = pedestrian(); person.group.rotation.y = Math.PI / 2; // walks towards −z (from the right kerb)
  const parked = PARKED.map((_, i) => car({ color: ["#3d454e", "#5a3b3b", "#2f3d4a", "#4a4a40", "#39424b", "#503f30"][i] }));
  const parkedLeft = [10, 22, 40, 58].map(() => car({ color: "#353c44", facing: -1 }));
  scene.add(ego.group, person.group, ...parked.map((c) => c.group), ...parkedLeft.map((c) => c.group));
  const beam = radarBeam(); scene.add(beam);
  // micro-Doppler: velocity arrows at the feet and hands (length = speed × ARROW_S), radar colour
  const ARROW_S = 0.3, DT = 0.02;
  const arrows = Array.from({ length: 4 }, () => { const a = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, SENSOR_COLOR.radar, 0.08, 0.05); scene.add(a); return a; });
  let micro = { limb: 0, body: 0, radial: 0 };
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);
  let kerbZ = LANE + 2.2;

  // the pedestrian's lateral position: starts at the right kerb, reaches the ego lane when the car
  // would arrive without braking, then keeps walking to the far kerb
  const pedZ = (t) => {
    const tArr = params.hazard / (params.speed / 3.6), t0 = tArr - (kerbZ - EGO_Z) / WALK;
    return Math.max(-kerbZ, Math.min(kerbZ, kerbZ - WALK * (t - t0)));
  };

  function setParams(p = {}) {
    Object.assign(params, p);
    // keep the scene running until the pedestrian has crossed the ego lane (they keep walking after the car stops)
    const tCross = params.hazard / (params.speed / 3.6) + 2.5;
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed });
    if (plan.duration < tCross) plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: tCross - (plan.duration - 1) });
    if (world) scene.remove(world);
    const st = cityStreet({ x1: Math.max(260, params.hazard + 120) }); world = st.group; worldBoxes = st.boxes; kerbZ = st.kerbZ; lampXs = st.lamps; scene.add(world);
    PARKED.forEach((dx, i) => parked[i].group.position.set(params.hazard + dx + 4.5, 0, LANE + 1.1));
    [10, 22, 40, 58].forEach((x, i) => parkedLeft[i].group.position.set(x, 0, -LANE - 1.1));
    return plan;
  }

  function setTime(t) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.4;
    head.position.set(x - 0.1, 0.7, EGO_Z); head.target.position.set(x + 35, 0, EGO_Z);
    const z = pedZ(t), walking = Math.abs(z) < kerbZ;
    // limb positions a moment earlier, for the velocities (finite difference over DT)
    const poseAt = (tt) => { const zz = pedZ(tt), w = Math.abs(zz) < kerbZ; person.group.position.set(params.hazard + 0.15, w ? 0 : 0.15, zz); person.setPose(w ? tt * STEP_HZ : 0); person.group.updateMatrixWorld(true); return person.ends(); };
    const e0 = poseAt(Math.max(0, t - DT)), e1 = poseAt(t);
    const radarAt = new THREE.Vector3(x, 0.5, EGO_Z), show = params.micro === "on" && walking && t >= DT;
    micro = { limb: 0, body: walking ? WALK : 0, radial: 0 };
    arrows.forEach((a, i) => {
      const v = e1[i].clone().sub(e0[i]).divideScalar(DT), sp = v.length();
      a.visible = show && sp > 0.05;
      if (!a.visible) return;
      a.position.copy(e1[i]); a.setDirection(v.clone().normalize()); a.setLength(Math.max(0.12, sp * ARROW_S), 0.08, 0.05);
      if (sp > micro.limb) micro = { ...micro, limb: sp, radial: Math.abs(v.dot(e1[i].clone().sub(radarAt).normalize())) };
    });
    // the six lamps nearest the car
    [...lampXs].sort((a, b) => Math.abs(a[0] - x - 20) - Math.abs(b[0] - x - 20)).slice(0, 6).forEach(([lx, lz], i) => lampLights[i].position.set(lx, 7.5, lz - Math.sign(lz) * 0.8));
    const boxes = [...worldBoxes, { id: "hazard", rho: 1, min: [params.hazard, 0, z - 0.25], max: [params.hazard + 0.3, 1.75, z + 0.25] },
      ...parked.map((c, i) => carBox(params.hazard + PARKED[i] + 4.5, LANE + 1.1, 1, "parked")), ...[10, 22, 40, 58].map((px) => carBox(px, -LANE - 1.1, -1, "parked"))];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard, 1.95, pedZ(t)), text: `Pedestrian, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 50, 0.9, EGO_Z] },
      chase: { pos: [x - 13, 4.5, EGO_Z - 3], look: [x + 30, 0.5, 1] },
      top: { pos: [x + 45, 120, 0], look: [x + 45, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h on a dry road the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `At night, a pedestrian in dark clothes steps out ${params.hazard}${NB}m ahead. Press play.`;
  };
  const microNote = () => params.micro === "on" && micro.limb > 0 ? ` Fastest limb now ${micro.limb.toFixed(1)}${NB}m/s (body ${micro.body.toFixed(1)}${NB}m/s); along the radar's line of sight only ${micro.radial.toFixed(1)}${NB}m/s, because the pedestrian crosses the beam.` : "";
  const note = () => (plan.stopDistance > plan.ranges.camera
    ? `At ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop, more than the ${Math.round(plan.ranges.camera)}${NB}m the camera sees at night.`
    : `At ${params.speed}${NB}km/h the stopping distance (${Math.round(plan.stopDistance)}${NB}m) is still shorter than the camera's night range (${Math.round(plan.ranges.camera)}${NB}m).`) + microNote();
  const footnote = () => `To scale in metres. The camera's night range for a pedestrian (${Math.round(plan.ranges.camera)} m) is an assumed value for low beams and street lighting; LiDAR and radar bring their own illumination.`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
