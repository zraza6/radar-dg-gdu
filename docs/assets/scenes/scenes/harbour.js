// Scenario scene: a ferry leaving harbour at night in light rain; a kayak without lights lies across
// the channel. The ship's radar is the 9 GHz (X-band) kind, where rain barely attenuates; the ferry
// needs a long way to stop. Ranges and stopping from physics.js via planScenario.
import * as THREE from "three";
import { SCENARIOS, VEHICLES, fogVis, gRadarX } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { rainPlan } from "../physics/rain.js";
import { harbour, ferry, kayak } from "../assets/library.js";
import { rainMesh, radarBeam, rangeWalls, lidarCloud, fogDensity, SENSOR_NAME } from "../engine/parts.js";

const NB = "\u202f";
const S = SCENARIOS.find((s) => s.id === "harbour");
export const meta = {
  id: "harbour", title: "Harbour at night",
  params: [
    { key: "speed", label: "Ferry speed", min: 6, max: 30, step: 2, unit: "km/h", value: S.speed },
    { key: "hazard", label: "Kayak ahead at", min: 100, max: 500, step: 10, unit: "m", value: 300 },
    { key: "brakeSensor", label: "Stops on the detection of", options: [["camera", "Camera"], ["lidar", "LiDAR"], ["radar", "X-band radar"]], value: "camera" },
  ],
};
const WATER_RHO = 0.02; // water surface at 905 nm, relative to the target (assumed: mostly specular, little backscatter)

export const sources = {
  geometry: [
    { what: "Ferry 70 × 14 m, kayak 5 m with a paddler, breakwaters 480 m apart from the quay", src: "typical-dimensions", kind: "assumed" },
  ],
  physics: [
    { what: "Ship radars work in the 3, 5 and 9 GHz bands; this one is the 9 GHz (X-band) kind", src: "itu-m1313-1", kind: "published" },
    { what: "Rain attenuation at 9 GHz, ITU-R P.838-3", src: "itu-p838-3", kind: "published" },
    { what: "Detection ranges for a kayak at night in light rain (camera, LiDAR, radar)", src: "sim-link-budget", kind: "simulated" },
    { what: "Water surface reflectivity for the LiDAR, 2 % of the target's", src: null, kind: "assumed" },
  ],
  behaviour: [
    { what: `Ferry reaction ${VEHICLES.ship.latency} s, deceleration ${VEHICLES.ship.decel[0]} m/s² (engines astern)`, src: "assumption-braking", kind: "assumed" },
    { what: "The ferry only stops; turning away is not modelled. The kayak stays where it is", src: null, kind: "simplified" },
  ],
  visual: [
    { what: "Ripples, flashing harbour lights and the antenna's rotation", src: null, kind: "illustrative" },
    { what: "Radar beam drawn as a visible volume; LiDAR points enlarged; only a fraction of the raindrops drawn; the top view is drawn without the haze", src: null, kind: "exaggerated" },
  ],
};

export function create({ budget = 40000 } = {}) {
  const scene = new THREE.Scene();
  const params = Object.fromEntries(meta.params.map((p) => [p.key, p.value]));
  let plan = null;

  const night = new THREE.Color("#070b10"); scene.background = night;
  const V = fogVis(S.fog), Vr = 12000 * Math.pow(S.rain, -0.6), Veff = 1 / (1 / V + 1 / Vr); // rain visibility as in the highway scene (illustrative)
  const fogK = fogDensity(Veff); scene.fog = new THREE.FogExp2(night, fogK);
  scene.add(new THREE.HemisphereLight("#2a3644", "#05070a", 0.35));
  const moon = new THREE.DirectionalLight("#9fb2cc", 0.15); moon.position.set(200, 120, -150); scene.add(moon);
  const port = harbour(); scene.add(port.group);
  const ship = ferry(); scene.add(ship.group);
  const deckLights = [[-30, 9, 0], [-8, 7, 0]].map(() => { const l = new THREE.PointLight("#ffe2b0", 60, 40, 1.6); scene.add(l); return l; });
  const boat = kayak(); boat.group.rotation.y = Math.PI / 2; scene.add(boat.group); // across the channel
  const beam = radarBeam({ az: 1, el: 10 }); scene.add(beam); // X-band antenna: narrow in azimuth, wide in elevation (drawn shape illustrative)
  const walls = rangeWalls(scene, 20), lidar = lidarCloud(scene);
  const drops = rainPlan(S.rain, 70 * 14 * 30, budget), rain = rainMesh(drops.drawn, S.rain); scene.add(rain);

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, speed: params.speed, tail: 3 });
    boat.group.position.set(params.hazard + 0.3, 0, 0);
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), [lx, ly] = ship.sensors.lidar, [rx, ry] = ship.sensors.radar;
    ship.group.position.set(x, 0, 0); ship.setTime(t);
    deckLights[0].position.set(x - 30, 9, 0); deckLights[1].position.set(x - 8, 7, 0);
    port.setTime(t); boat.setPose(t);
    const self = { id: "ferry", self: true, rho: 1, min: [x - ship.length, -3, -ship.beam / 2], max: [x, 4.5, ship.beam / 2] };
    const k = { id: "hazard", rho: 1, min: [params.hazard, 0, -2.5], max: [params.hazard + 0.6, 1.0, 2.5] };
    lidar.update([x + lx, ly, 0], [self, k, ...port.boxes], { target: S.target, rain: S.rain, fog: S.fog, frame: Math.floor(t * 10), maxRange: 300, groundRho: WATER_RHO });
    beam.place(x + rx, ry, 0, plan.ranges.radar);
    walls.place(x, 0, plan.ranges, 1, 2);
    rain.update(t, camera);
    if (camera) scene.fog.density = camera.position.y > 150 ? 0.0004 : fogK;
  }

  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 4.5, 0), text: `${k === "radar" ? "X-band radar" : SENSOR_NAME[k]} ${Math.round(plan.ranges[k])} m`, sensor: k });
    if (!plan.events.some((e) => e.id === "brakes-on" && t >= e.t)) out.push({ id: "stop", pos: new THREE.Vector3(x + plan.stopDistance, 1, 9), text: `Stopping distance ${Math.round(plan.stopDistance)} m` });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard + 0.3, 1.4, 0), text: `Kayak, ${Math.round(Math.max(0, params.hazard - x))} m ahead` });
    return out;
  }
  function views(t) {
    const x = plan.x(t);
    return {
      driver: { pos: [x - 18.6, 12.4, -2], look: [x + 150, 0, 0] },      // from the bridge
      chase: { pos: [x - 110, 30, -48], look: [x + 70, 0, 0] },
      top: { pos: [x + 150, 380, 0], look: [x + 150, 0, 0], up: [0, 0, -1], fov: 40 },
    };
  }
  const sentence = (t) => {
    const past = plan.events.filter((e) => e.t <= t + 1e-9);
    return past.length
      ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}.`
      : `At night in ${S.rain}${NB}mm/h of rain, a ferry leaves harbour at ${params.speed}${NB}km/h. A kayak without lights lies across the channel ${params.hazard}${NB}m ahead. Press play.`;
  };
  const note = () => `At ${params.speed}${NB}km/h the ferry needs ${Math.round(plan.stopDistance)}${NB}m to stop. Rain at 9${NB}GHz costs the radar ${gRadarX(S.rain).toFixed(2)}${NB}dB/km (ITU-R P.838-3).`;
  const footnote = () => `To scale in metres. Visibility about ${Math.round(Veff)} m in rain. The ferry's stopping uses an assumed deceleration; a real ferry would also turn. Ranges for a kayak at night are simulated; the water returns little LiDAR light (assumed).`;
  const setEgoVisible = (on) => { ship.group.visible = on; };

  setParams();
  return { meta, scene, setParams, setTime, setEgoVisible, labels, views, sentence, note, footnote, get plan() { return plan; }, params, sources };
}
