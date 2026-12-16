// Scenario scene: dense fog on a country road. A car has stopped ahead; visibility comes from the
// scenario's fog setting (fogVis). Radar loses a little to fog (ITU-R P.840-9), LiDAR a lot (Kim
// model at 905 nm), the camera sees only as far as contrast allows (Koschmieder).
import * as THREE from "three";
import { SCENARIOS, fogVis, gRadarFog, kimDbPerKm, fogLwc } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { countryRoad, car } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, carBox, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = " ";
const S = SCENARIOS.find((s) => s.id === "fog");
export const meta = {
  id: "fog", title: "Dense fog",
  params: [
    { key: "fog", label: "Visibility", min: 0, max: 100, step: 1, value: S.fog, display: (v) => `${Math.round(fogVis(v))}${NB}m` },
    { key: "hazard", label: "Stopped car at", min: 40, max: 250, step: 5, unit: "m", value: 120 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["radar", "Radar"], ["lidar", "LiDAR"], ["camera", "Camera"]], value: "radar" },
  ],
};
const LANE = 3.5, EGO_Z = LANE / 2;
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 };
const REFL = { car: 1, post: 0.8 }; // relative to the target car; assumed

export const sources = {
  geometry: [
    { what: "Lane width 3.5 m, car 4.5 × 1.8 × 1.45 m", src: "typical-dimensions", kind: "assumed" },
    { what: "Reflector posts every 10 m, closer than on real roads so visibility can be read off the scene", src: null, kind: "exaggerated" },
  ],
  physics: [
    { what: "Visibility and 2 % contrast threshold, V = 3.912/σ", src: null, kind: "pending verification (Koschmieder)" },
    { what: "LiDAR extinction in fog at 905 nm (Kim model)", src: null, kind: "pending verification (Kim et al. 2001)" },
    { what: "Radar fog attenuation, γ = K_l·ρ_l", src: "itu-p840-9", kind: "published" },
    { what: "Fog liquid water from visibility", src: "assumption-fog-lwc", kind: "assumed" },
    { what: "Detection ranges", src: "sim-link-budget", kind: "simulated" },
  ],
  behaviour: [{ what: "Reaction 0.5 s, 8 m/s² on a dry road", src: "assumption-braking", kind: "assumed" }],
  visual: [
    { what: "Asphalt, grass and bark textures generated with Higgsfield (appearance only, no data)", src: null, kind: "generated" },
    { what: "Fog drawn with exp(−(d·k)²), matched to 2 % contrast at the visibility distance; real fog is exp(−σd)", src: null, kind: "exaggerated" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged", src: null, kind: "exaggerated" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, world = null, posts = [];

  const fogColor = new THREE.Color("#9aa4ad"); scene.background = fogColor;
  scene.add(new THREE.HemisphereLight("#d6dde3", "#3a4230", 1.1));
  const sun = new THREE.DirectionalLight("#e6ebef", 0.35); sun.position.set(-30, 80, 20); scene.add(sun);
  const ego = car({ color: "#c9cfd5" }), haz = car({ color: "#5b6672" });
  haz.lights.tail.emissiveIntensity = 2.0; // rear fog light on (illustrative)
  scene.add(ego.group, haz.group);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 2 * LANE), lidar = lidarCloud(scene);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, over: { fog: params.fog } });
    if (world) scene.remove(world);
    const r = countryRoad({ x1: Math.max(320, params.hazard + 120) }); world = r.group; posts = r.posts; scene.add(world);
    const V = fogVis(params.fog);
    scene.fog = new THREE.FogExp2(fogColor, V < 10000 ? fogDensity(V) : 0.00005);
    haz.group.position.set(params.hazard + 4.5, 0, EGO_Z); // its rear is at the hazard distance
    return plan;
  }

  function setTime(t) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32;
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.25;
    const boxes = [carBox(params.hazard + 4.5, EGO_Z, 1, "hazard"), ...posts.filter(([px]) => px > x - 10 && px < x + 250).map(([px, pz]) => ({ id: "post", rho: REFL.post, min: [px - 0.06, 0, pz - 0.06], max: [px + 0.06, 1, pz + 0.06] }))];
    lidar.update([x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, fog: params.fog, frame: Math.floor(t * LIDAR.rate) });
    beam.place(x, 0.5, EGO_Z, plan.ranges.radar);
    walls.place(x, 0, plan.ranges);
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, 0), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + 2, 1.6, EGO_Z), text: `Stopped car, ${Math.round(params.hazard - x)} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 2.1, 1.2, EGO_Z - 0.35], look: [x + 60, 0.9, EGO_Z] },
      chase: { pos: [x - 14, 5, EGO_Z + 3], look: [x + 40, 0, 0] },
      top: { pos: [x + 70, 190, 0], look: [x + 70, 0, 0], up: [0, 0, -1], fov: 32 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. On a dry road at ${S.speed}${NB}km/h the car needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `A car has stopped ${params.hazard}${NB}m ahead in fog with ${Math.round(fogVis(params.fog))}${NB}m of visibility. Press play.`;
  };
  const note = () => lidar.hits("hazard") ? `LiDAR returns on the stopped car this sweep: ${lidar.hits("hazard")}.` : `No LiDAR return on the stopped car yet: it is beyond the LiDAR range of ${Math.round(plan.ranges.lidar)}${NB}m.`;
  const footnote = () => {
    const V = fogVis(params.fog);
    return `To scale in metres. Visibility ${Math.round(V)} m. Extinction at 905 nm (Kim model) ${kimDbPerKm(V).toFixed(0)} dB/km; radar at 77 GHz ${gRadarFog(V).toFixed(2)} dB/km for an assumed ${fogLwc(V).toFixed(2)} g/m³ of liquid water (ITU-R P.840-9). Reflector posts every 10 m make the visibility visible.`;
  };
  const setEgoVisible = (on) => { ego.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
