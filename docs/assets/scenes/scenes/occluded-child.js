// Scenario scene: a child runs out from behind a parked van on a residential street. Every sensor
// needs a line of sight, so all of them see the child only when it emerges; speed decides the
// outcome. Radar seeing under parked cars (multipath) is an opt-in hypothesis, off by default.
import * as THREE from "three";
import { SCENARIOS } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { cityStreet, car, van, pedestrian } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "occluded-child");
export const meta = {
  id: "occluded-child", title: "Child behind a parked van",
  params: [
    { key: "speed", label: "Speed", min: 20, max: 60, step: 5, unit: "km/h", value: S.speed },
    { key: "emerge", label: "Child appears at", min: 8, max: 25, step: 1, unit: "m", value: 14 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "camera" },
    { key: "multipath", label: "Radar sees under parked cars", options: [["off", "Off (no verified source)"], ["on", "On (hypothesis)"]], value: "off" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2, PARK_Z = LANE + 1.1, APPROACH = 30; // the car starts 30 m before the child appears
const RUN = 3, KERB_Z = 5.6; // child running speed 3 m/s (typical, assumed); starts on the pavement edge
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };

export const sources = {
  geometry: [{ what: "Lanes 3.5 m, parking lane 2.2 m, van 5.2 × 2.0 × 2.2 m, child 1.1 m", src: "typical-dimensions", kind: "assumed" }],
  physics: [
    { what: "Every sensor needs a line of sight: detection at the distance where the child appears", src: "sim-link-budget", kind: "simulated" },
    { what: "Radar multipath under parked cars (55 % of the clear range, at most 35 m)", src: null, kind: "hypothesis, off by default" },
    { what: "Child running at 3 m/s", src: null, kind: "assumed (typical value)" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "The shaded area is what the camera cannot see behind the van (ground projection from the windscreen)", src: null, kind: "computed" },
    { what: "Ball rolling out first is an illustrative cue", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, worldBoxes = [], H = 0, tEmerge = 0;

  scene.background = new THREE.Color("#a9b6c2");
  scene.fog = new THREE.FogExp2("#a9b6c2", 0.004);
  scene.add(new THREE.HemisphereLight("#dfe7ee", "#5b5a50", 1.1));
  const sun = new THREE.DirectionalLight("#fff3e2", 1.4); sun.position.set(-60, 90, 40); scene.add(sun);
  const ego = car({ color: "#c9cfd5" }), vehicleV = van(), ahead = car({ color: "#4b5a6a" });
  const behind = [car({ color: "#7a3b3b" }), car({ color: "#3d4a3f" })], across = [car({ color: "#5c5f66", facing: -1 }), car({ color: "#a59a83", facing: -1 })];
  const child = pedestrian({ cloth: "#c0392b", skin: "#c99a7c" }); child.group.scale.setScalar(1.1 / 1.75); child.group.rotation.y = Math.PI / 2;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshStandardMaterial({ color: "#f2c94c", roughness: 0.5 }));
  scene.add(ego.group, vehicleV.group, ahead.group, ...behind.map((c) => c.group), ...across.map((c) => c.group), child.group, ball);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);
  // occlusion shadow: a ground quad behind the van, recomputed from the camera position each frame
  const shadowGeo = new THREE.BufferGeometry(); shadowGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3)); shadowGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: "#0A0E13", transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  shadow.frustumCulled = false; scene.add(shadow);

  const vanFront = () => H - 0.6; // the child stands in the gap just in front of the van
  const childZ = (t) => Math.max(-KERB_Z, Math.min(KERB_Z, KERB_Z - RUN * (t - (tEmerge - (KERB_Z - LANE) / RUN))));

  function setParams(p = {}) {
    Object.assign(params, p);
    H = APPROACH + params.emerge;
    plan = planScenario(S, { hazard: H, brakeSensor: params.brakeSensor, speed: params.speed, over: { emerge: params.emerge, multipath: params.multipath === "on" }, tail: 2 });
    tEmerge = (H - params.emerge) / (params.speed / 3.6); // the child reaches the van's side as the gap equals the emerge distance
    if (world) scene.remove(world);
    const st = cityStreet({ x1: H + 120, day: true, heights: [6, 9], lampEvery: 40 }); world = st.group; worldBoxes = st.boxes; scene.add(world);
    vehicleV.group.position.set(vanFront(), 0, PARK_Z);
    ahead.group.position.set(H + 5.5, 0, PARK_Z);
    behind[0].group.position.set(vanFront() - 7, 0, PARK_Z); behind[1].group.position.set(vanFront() - 14, 0, PARK_Z);
    across[0].group.position.set(H - 12, 0, -PARK_Z); across[1].group.position.set(H + 9, 0, -PARK_Z);
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.25;
    const z = childZ(t), moving = Math.abs(z) < KERB_Z;
    child.group.position.set(H + 0.15, 0, z); child.setPose(moving ? t * 1.6 : 0);
    const zb = Math.max(-KERB_Z - 2, KERB_Z - 2.5 * (t - (tEmerge - 1.4))); ball.position.set(H + 0.4, 0.11, Math.min(KERB_Z, zb)); ball.rotation.x = -zb / 0.11;
    // shadow behind the van as seen from the windscreen (x − 1.3, EGO_Z)
    const px = x - 1.3, pz = EGO_Z, xv0 = vanFront() - 5.2, xv1 = vanFront(), zv0 = PARK_Z - 1, zv1 = PARK_Z + 1;
    const corners = [[xv0, zv0], [xv1, zv0], [xv1, zv1], [xv0, zv1]].map(([cx, cz]) => ({ cx, cz, a: Math.atan2(cz - pz, cx - px) }));
    corners.sort((p, q) => p.a - q.a);
    const c1 = corners[0], c2 = corners[3], far = 60, arr = shadowGeo.attributes.position.array;
    const ext = (c) => { const dx = c.cx - px, dz = c.cz - pz, L = Math.hypot(dx, dz); return [c.cx + (dx / L) * far, c.cz + (dz / L) * far]; };
    const e1 = ext(c1), e2 = ext(c2);
    arr.set([c1.cx, 0.03, c1.cz, c2.cx, 0.03, c2.cz, e2[0], 0.03, e2[1], e1[0], 0.03, e1[1]]); shadowGeo.attributes.position.needsUpdate = true;
    shadow.visible = px < xv0;
    const boxes = [...worldBoxes, { id: "van", rho: 1, min: [xv0, 0, zv0], max: [xv1, 2.2, zv1] },
      { id: "hazard", rho: 1, min: [H, 0, z - 0.2], max: [H + 0.3, 1.1, z + 0.2] },
      carBox(H + 5.5, PARK_Z, 1, "parked"), carBox(vanFront() - 7, PARK_Z, 1, "parked"), carBox(vanFront() - 14, PARK_Z, 1, "parked"),
      carBox(H - 12, -PARK_Z, -1, "parked"), carBox(H + 9, -PARK_Z, -1, "parked")];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.6, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(H, 1.4, childZ(t)), text: childZ(t) < LANE + 0.1 ? `Child, ${Math.max(0, Math.round(H - x))} m ahead` : "Child, hidden behind the van" }); // visible once past the van's side
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 40, 0.7, EGO_Z] },
      chase: { pos: [x - 11, 4.2, EGO_Z - 3.5], look: [x + 22, 0.5, 2] },
      top: { pos: [x + 22, 70, 0], look: [x + 22, 0, 0], up: [0, 0, -1], fov: 34 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h the car needs ${plan.stopDistance.toFixed(1)}${NB}m to stop.`
      : `A child is hidden behind a parked van and runs out ${params.emerge}${NB}m ahead. Press play.`;
  };
  const note = () => plan.stopDistance > params.emerge
    ? `The car needs ${plan.stopDistance.toFixed(1)}${NB}m to stop, more than the ${params.emerge}${NB}m at which the child appears: no line-of-sight sensor can prevent this at ${params.speed}${NB}km/h.`
    : `The car needs ${plan.stopDistance.toFixed(1)}${NB}m to stop, just inside the ${params.emerge}${NB}m at which the child appears.`;
  const footnote = () => `To scale in metres. The shaded area is hidden from the camera behind the van. ${params.multipath === "on" ? "Radar multipath under parked cars is switched on: this is a hypothesis, not a verified effect." : "Radar multipath under parked cars is off: no verified source supports it yet."}`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
