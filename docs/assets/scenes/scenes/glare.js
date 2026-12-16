// Scenario scene: a low sun straight ahead on a suburban street. A pedestrian crosses against the
// light. The camera's range is cut by the glare factor in physics.js (assumed); LiDAR loses a little
// to sunlight noise (an assumed window loss); radar is not affected. Timing and detections come from
// planScenario. The sun's elevation and the sky are visual only: the physics has no sun angle.
import * as THREE from "three";
import { SCENARIOS, GLARE } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { cityStreet, car, pedestrian } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "glare");
export const meta = {
  id: "glare", title: "Low sun",
  params: [
    { key: "speed", label: "Speed", min: 20, max: 70, step: 5, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Pedestrian steps out at", min: 10, max: 80, step: 5, unit: "m", value: 30 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "camera" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2, WALK = 1.4, STEP_HZ = 0.9; // walking 1.4 m/s, gait 0.9 Hz; typical, assumed
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };
const SUN_EL = 5 * Math.PI / 180, SUN_D = 900; // drawn 5° above the horizon, straight ahead (illustrative only)
const PARKED = [-24, -17, -10, 7, 15]; // parked cars on the right, relative to the crossing point

export const sources = {
  geometry: [
    { what: "Lanes 3.5 m, parking lanes 2.2 m, low houses 4–8 m, pedestrian 1.75 m", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: `Camera range against the sun: ${Math.round(GLARE.camera * 100)} % of its daylight range; LiDAR loses ${GLARE.lidarDb} dB to sunlight noise; radar unchanged`, src: "sim-link-budget", kind: "assumed" },
    { what: "Detection ranges that follow (camera, LiDAR, radar for a pedestrian)", src: "sim-link-budget", kind: "simulated" },
    { what: "Walking speed 1.4 m/s and gait 0.9 Hz", src: null, kind: "assumed (typical values)" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "Sun drawn 5° above the horizon with a large glow; the real disc is about 0.5° wide. The model has no sun angle", src: null, kind: "exaggerated" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
    { what: "Detection uses distance only: the pedestrian is assumed inside every sensor's field of view", src: null, kind: "simplified" },
  ],
};

// a soft radial glow on a canvas, used for the sun disc and its halo
function glowTexture(stops) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// sky dome: warm near the horizon on the sun's side, blue-grey overhead and behind
function skyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(Math.cos(SUN_EL), Math.sin(SUN_EL), 0) } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0), s = max(dot(normalize(vDir), sunDir), 0.0);
        vec3 zenith = vec3(0.32, 0.43, 0.58), horizon = vec3(0.86, 0.72, 0.55), sunny = vec3(1.0, 0.80, 0.52);
        vec3 c = mix(horizon, zenith, pow(h, 0.45));
        c = mix(c, sunny, pow(s, 6.0) * (1.0 - h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
}

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, worldBoxes = [];

  const haze = new THREE.Color("#d9bf9c");
  scene.background = haze;
  scene.fog = new THREE.FogExp2(haze, 0.0035); // light haze so the far street fades into the light (illustrative)
  const sky = skyDome(); scene.add(sky);
  scene.add(new THREE.HemisphereLight("#9fb3c9", "#3a3128", 0.55));
  // the sun: low, straight ahead, warm. Everything facing the car is in its own shadow side.
  const sun = new THREE.DirectionalLight("#ffd8a8", 3.2); scene.add(sun, sun.target);
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture([[0, "rgba(255,252,240,1)"], [0.18, "rgba(255,240,205,1)"], [0.24, "rgba(255,214,150,0.55)"], [1, "rgba(255,190,120,0)"]]), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture([[0, "rgba(255,226,170,0.55)"], [0.4, "rgba(255,200,130,0.18)"], [1, "rgba(255,180,110,0)"]]), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  disc.scale.setScalar(70); halo.scale.setScalar(520); disc.renderOrder = halo.renderOrder = -1;
  scene.add(halo, disc);

  const ego = car({ color: "#b8c0c8" });
  const person = pedestrian({ cloth: "#3a3f46" }); person.group.rotation.y = Math.PI / 2; // walks towards −z (from the right kerb)
  const parked = PARKED.map((_, i) => car({ color: ["#6b7480", "#7a4b40", "#44586b", "#8b8577", "#566070"][i] }));
  const parkedLeft = [12, 26, 44].map(() => car({ color: "#5d6670", facing: -1 }));
  scene.add(ego.group, person.group, ...parked.map((c) => c.group), ...parkedLeft.map((c) => c.group));
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);
  let kerbZ = LANE + 2.2;

  // the pedestrian's lateral position: from the right kerb, in the ego lane when the car would arrive
  // without braking, then on to the far kerb
  const pedZ = (t) => {
    const tArr = params.hazard / (params.speed / 3.6), t0 = tArr - (kerbZ - EGO_Z) / WALK;
    return Math.max(-kerbZ, Math.min(kerbZ, kerbZ - WALK * (t - t0)));
  };

  function setParams(p = {}) {
    Object.assign(params, p);
    const tCross = params.hazard / (params.speed / 3.6) + 2.5;
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed });
    if (plan.duration < tCross) plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: tCross - (plan.duration - 1) });
    if (world) scene.remove(world);
    const st = cityStreet({ x1: Math.max(240, params.hazard + 160), day: true, heights: [4, 8], lampEvery: 40, seed: 23 });
    world = st.group; worldBoxes = st.boxes; kerbZ = st.kerbZ; scene.add(world);
    PARKED.forEach((dx, i) => parked[i].group.position.set(params.hazard + dx + 4.5, 0, LANE + 1.1));
    [12, 26, 44].forEach((x, i) => parkedLeft[i].group.position.set(x, 0, -LANE - 1.1));
    return plan;
  }

  function setTime(t) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.4;
    // the sun stays at "infinity": it moves with the car
    const sx = Math.cos(SUN_EL) * SUN_D, sy = Math.sin(SUN_EL) * SUN_D;
    disc.position.set(x + sx, sy, 0); halo.position.set(x + sx, sy, 0); sky.position.set(x, 0, 0);
    sun.position.set(x + Math.cos(SUN_EL) * 100, Math.sin(SUN_EL) * 100, 0); sun.target.position.set(x, 0, 0);
    const z = pedZ(t), walking = Math.abs(z) < kerbZ;
    person.group.position.set(params.hazard + 0.15, walking ? 0 : 0.15, z);
    person.setPose(walking ? t * STEP_HZ : 0);
    const boxes = [...worldBoxes, { id: "hazard", rho: 1, min: [params.hazard, 0, z - 0.25], max: [params.hazard + 0.3, 1.75, z + 0.25] },
      ...parked.map((c, i) => carBox(params.hazard + PARKED[i] + 4.5, LANE + 1.1, 1, "parked")), ...[12, 26, 44].map((px) => carBox(px, -LANE - 1.1, -1, "parked"))];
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
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 50, 1.6, EGO_Z] },
      chase: { pos: [x - 13, 4.5, EGO_Z - 3], look: [x + 30, 1.5, 1] },
      top: { pos: [x + 35, 100, 0], look: [x + 35, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h on a dry road the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `Driving into a low sun, a pedestrian steps out ${params.hazard}${NB}m ahead. Press play.`;
  };
  const note = () => plan.stopDistance > plan.ranges.camera
    ? `At ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop, more than the ${Math.round(plan.ranges.camera)}${NB}m the camera sees against the sun.`
    : `At ${params.speed}${NB}km/h the stopping distance (${Math.round(plan.stopDistance)}${NB}m) is still shorter than the camera's range against the sun (${Math.round(plan.ranges.camera)}${NB}m).`;
  const footnote = () => `To scale in metres. The glare factor (camera at ${Math.round(GLARE.camera * 100)}${NB}% of its daylight range) and LiDAR's ${GLARE.lidarDb}${NB}dB sunlight loss are assumed values; the sun's height in the picture is not part of the model.`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
