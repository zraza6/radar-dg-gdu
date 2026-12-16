// Scenario scene: snowstorm at dusk on a road along a forest edge. A cyclist rides at the road edge
// in the same direction; the car comes up from behind on snow, where it needs far longer to stop.
// The snow attenuation model is an illustrative stand-in (see footnote and sources).
import * as THREE from "three";
import { SCENARIOS, fogVis, stopping, weatherOf } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { countryRoad, car, cyclist } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, snowMesh, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "snow");
export const meta = {
  id: "snow", title: "Snowstorm at dusk",
  params: [
    { key: "speed", label: "Speed", min: 40, max: 110, step: 5, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Cyclist ahead at", min: 40, max: 200, step: 5, unit: "m", value: 110 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2, BIKE_Z = 2.9, VH = 18 / 3.6; // cyclist at 18 km/h near the road edge (assumed)
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };

export const sources = {
  geometry: [{ what: "Lane 3.5 m, bicycle 1.8 m, reflector posts every 50 m", src: "typical-dimensions", kind: "assumed" }],
  physics: [
    { what: "Detection ranges in snow and dusk", src: "sim-link-budget", kind: "simulated" },
    { what: "Snow attenuation: the 77 GHz rain law and three times the LiDAR rain law applied to a snowfall index", src: null, kind: "illustrative stand-in" },
    { what: "Visibility in snow, V = snow^(−0.7) km, combined with fog", src: null, kind: "illustrative stand-in" },
    { what: "LiDAR extinction in fog at 905 nm (Kim model)", src: null, kind: "pending verification (Kim et al. 2001)" },
  ],
  behaviour: [
    { what: "Reaction 0.5 s, 3 m/s² on snow (8 m/s² dry)", src: "assumption-braking", kind: "assumed" },
    { what: "Cyclist at 18 km/h in the same direction", src: null, kind: "assumed" },
  ],
  visual: [
    { what: "Snowflakes: size, fall speed (about 1 m/s) and drift are illustrative", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged; near-range returns from flakes illustrative", src: null, kind: "exaggerated" },
  ],
};

export function create({ budget = 40000 } = {}) {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, posts = [];

  const dusk = new THREE.Color("#56606d"); scene.background = dusk;
  scene.add(new THREE.HemisphereLight("#9aa7b8", "#2c3038", 0.85));
  const sun = new THREE.DirectionalLight("#ffb27a", 0.45); sun.position.set(400, 25, -120); scene.add(sun); // low sun ahead, behind the clouds
  const ego = car({ color: "#c9cfd5" }); ego.lights.head.emissiveIntensity = 2.5;
  const head = new THREE.SpotLight("#fff4e0", 60, 80, 0.36, 0.55, 1.2); scene.add(head, head.target);
  const bike = cyclist(); scene.add(ego.group, bike.group);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);
  const flakes = snowMesh(budget); scene.add(flakes);
  const w0 = weatherOf(S), V = fogVis(w0.fog), Vs = Math.pow(w0.snow, -0.7) * 1000, Veff = 1 / (1 / V + 1 / Vs);
  scene.fog = new THREE.FogExp2(dusk, fogDensity(Veff));

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, hazardSpeed: VH, brakeSensor: params.brakeSensor, speed: params.speed, tail: 2 });
    if (world) scene.remove(world);
    const r = countryRoad({ x1: params.hazard + 400, postEvery: 50, snow: true, seed: 21 }); world = r.group; posts = r.posts; scene.add(world);
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), hx = plan.hazardAt(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.5;
    head.position.set(x - 0.1, 0.7, EGO_Z); head.target.position.set(x + 35, 0, EGO_Z);
    bike.group.position.set(hx, 0, BIKE_Z); bike.setPose(hx / (2 * Math.PI * 0.35 * 2.8)); // pedalling follows distance and gear ratio
    const boxes = [{ id: "hazard", rho: 1, min: [hx, 0, BIKE_Z - 0.3], max: [hx + 1.8, 1.7, BIKE_Z + 0.3] },
      ...posts.filter(([px]) => px > x - 10 && px < x + 250).map(([px, pz]) => ({ id: "post", rho: 0.8, min: [px - 0.06, 0, pz - 0.06], max: [px + 0.06, 1, pz + 0.06] }))];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, fog: S.fog, snow: S.snow, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
    flakes.update(t, camera);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(plan.hazardAt(t) + 0.9, 2.0, BIKE_Z), text: `Cyclist, ${Math.round(plan.gap(t))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 60, 0.9, EGO_Z] },
      chase: { pos: [x - 14, 5, EGO_Z - 3], look: [x + 40, 0, 1.5] },
      top: { pos: [x + 70, 190, 0], look: [x + 70, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const dryStop = () => stopping("car", params.speed, { ...weatherOf(S), snow: 0 }).stop;
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}.`
      : `At dusk in a snowstorm, a cyclist rides ${params.hazard}${NB}m ahead at 18${NB}km/h. Press play.`;
  };
  const note = () => `On snow at ${params.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop, ${(plan.stopDistance / dryStop()).toFixed(1)} times the ${Math.round(dryStop())}${NB}m it needs on a dry road.`;
  const footnote = () => `To scale in metres. Visibility about ${Math.round(Veff)} m (fog ${Math.round(V)} m combined with snow). Snow attenuation for radar and LiDAR is an illustrative stand-in until a verified snow model replaces it; braking values are assumed.`;
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
