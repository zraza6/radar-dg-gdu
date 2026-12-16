// Scenario scene: a delivery drone in fog over farmland, flying towards an overhead power line. The
// drone flies at the height of the middle conductor where its path crosses the line. LiDAR returns
// from the 2 cm wires come from a thin-line test in the scan (physics/lidar.js): only rays that pass
// within a centimetre of a wire hit it. Ranges and braking from physics.js via planScenario.
import * as THREE from "three";
import { SCENARIOS, VEHICLES, fogVis } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { farmland, powerLine, deliveryDrone } from "../assets/library.js";
import { radarBeam, rangeWalls, lidarCloud, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f", G = 9.81;
const S = SCENARIOS.find((s) => s.id === "drone-wire");
export const meta = {
  id: "drone-wire", title: "Drone in fog",
  params: [
    { key: "speed", label: "Drone speed", min: 18, max: 90, step: 6, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Power line ahead at", min: 30, max: 200, step: 5, unit: "m", value: 90 },
    { key: "brakeSensor", label: "Brakes on the detection of", options: [["lidar", "LiDAR"], ["radar", "Radar"], ["camera", "Camera"]], value: "lidar" },
  ],
};
const ZD = 75, NOSE = 0.5; // the drone's path crosses the line 75 m from a tower; its sensors sit 0.5 m ahead of its centre

export const sources = {
  geometry: [
    { what: "Lattice towers 30 m high, spans 300 m, 8 m sag, conductors 2 cm across; delivery drone about 1.3 m across", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Detection ranges for a power line in fog (camera, LiDAR, radar)", src: "sim-link-budget", kind: "simulated" },
    { what: "Millimetre-wave radar can detect power lines; the stranded conductor surface gives a Bragg scattering pattern used against ground clutter", src: "sarabandi-park-1999", kind: "published" },
    { what: "Power lines in millimetre-wave radar video, with ground clutter as the main difficulty", src: "ma-2011-powerline", kind: "published" },
    { what: "LiDAR returns from the wires: thin-line test (a ray hits only if it passes within the wire radius)", src: null, kind: "simplified" },
  ],
  behaviour: [
    { what: `Drone reaction ${VEHICLES.drone.latency} s, deceleration ${VEHICLES.drone.decel[0]} m/s²`, src: "assumption-braking", kind: "assumed" },
    { what: "Pitch while braking from the thrust tilt, atan(a/g); drag and cruise pitch ignored", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Propeller spin and blur discs; navigation lights", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged; the top view is drawn without the fog", src: null, kind: "exaggerated" },
  ],
};

export function create() {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null, line = null, ALT = 16;

  const V = fogVis(S.fog), haze = new THREE.Color("#c5cacf");
  scene.background = haze;
  const fogK = fogDensity(V); scene.fog = new THREE.FogExp2(haze, fogK);
  scene.add(new THREE.HemisphereLight("#e6ebef", "#58604c", 1.25));
  const sun = new THREE.DirectionalLight("#f2f4f6", 0.35); sun.position.set(-40, 90, 30); scene.add(sun);
  scene.add(farmland().group);
  const drone = deliveryDrone(); scene.add(drone.group);
  const beam = radarBeam(); scene.add(beam);
  const walls = rangeWalls(scene, 8), lidar = lidarCloud(scene);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: 1.5 });
    if (line) scene.remove(line.group);
    line = powerLine(params.hazard); scene.add(line.group);
    ALT = line.wires[1].yAt(ZD); // fly at the middle conductor's height where the path crosses the line
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), dt = 0.05, a = (plan.speedAt(Math.min(plan.duration, t + dt)) - plan.speedAt(Math.max(0, t - dt))) / (2 * dt);
    drone.group.position.set(x - NOSE, ALT, ZD);
    drone.group.rotation.z = Math.atan(-a / G); // braking (a < 0): nose up
    drone.setRotors(t);
    const lines = line.wires.map((w, i) => ({ id: i === 1 ? "hazard" : "wire", rho: 1, x: params.hazard, r: w.earth ? 0.008 : 0.01, yAt: w.yAt }));
    lidar.update([x, ALT + 0.1, ZD], line.boxes, { target: S.target, fog: S.fog, frame: Math.floor(t * 10), maxRange: 200, lines });
    beam.place(x, ALT, ZD, plan.ranges.radar);
    walls.place(x, ZD, plan.ranges, 1, ALT);
    if (camera) scene.fog.density = camera.position.y > 150 ? 0.0004 : fogK;
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], ALT + 1.6, ZD), text: `${SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard, ALT + 0.05, ZD), text: `Power line, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 0.2, ALT - 0.06, ZD], look: [x + 60, ALT - 0.6, ZD] },  // the drone's camera
      chase: { pos: [x - 7.5, ALT + 2.2, ZD - 3], look: [x + 30, ALT - 0.5, ZD] },
      top: { pos: [x + 60, 240, ZD], look: [x + 60, 0, ZD], up: [0, 0, -1], fov: 40 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. At ${params.speed}${NB}km/h the drone needs ${Math.round(plan.stopDistance)}${NB}m to stop.`
      : `A delivery drone flies at ${params.speed}${NB}km/h, ${ALT.toFixed(0)}${NB}m above fields, in fog with ${Math.round(V)}${NB}m of visibility. A power line crosses its path ${params.hazard}${NB}m ahead. Press play.`;
  };
  const note = () => `LiDAR returns from the conductor in the drone's path this sweep: ${lidar.hits("hazard")}. A 2${NB}cm wire is hit only by rays that pass within a centimetre of it.`;
  const footnote = () => `To scale in metres. Visibility ${Math.round(V)} m. Wire and tower dimensions are typical values; the drone's pitch while braking follows the tilt of its thrust (drag ignored).`;
  const setEgoVisible = (on) => { drone.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
