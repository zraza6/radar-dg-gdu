// Scenario scene: highway, heavy rain. Everything that moves is a closed-form function of the
// scene time t (planScenario + rain), so any frame can be rendered exactly (scrub, film, tests).
import * as THREE from "three";
import { SCENARIOS, gRadar } from "../../js/physics.js";
import { planScenario } from "../physics/timeline.js";
import { rainPlan, sampleDrops } from "../physics/rain.js";
import { pattern, scan, lidarWeather } from "../physics/lidar.js";
import { dualCarriageway, gantry, car } from "../assets/library.js";

export const meta = { id: "highway-rain", title: "Highway, heavy rain" };
const S = SCENARIOS.find((s) => s.id === meta.id);
const LANE = 3.5, EGO_Z = 1.5 * LANE; // right lane of the ego carriageway
const ONCOMING = [{ x0: 260, z: -1 - 0.5 * LANE, v: 100 / 3.6 }, { x0: 420, z: -1 - 1.5 * LANE, v: 90 / 3.6 }]; // illustrative traffic
const BEAM = { az: 9, el: 4 }; // half-angles in degrees; typical front radar values, assumed
const LIDAR = { dx: -2.2, y: 1.75, rate: 10 }; // roof mount behind the bumper, 10 Hz rotation; typical, assumed
const REFL = { car: 1, barrier: 0.4, rail: 0.6, gantry: 0.5, ground: 0.15 }; // relative to the target car; assumed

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
    { what: "Radar beam drawn as a visible volume (radar waves are invisible)", src: null, kind: "exaggerated" },
    { what: "Only a fraction of the drops is drawn; streak length is the fall in a 1/60 s shutter", src: null, kind: "exaggerated" },
    { what: "LiDAR points enlarged to 3 px; near-range rain returns at an illustrative rate", src: null, kind: "exaggerated" },
    { what: "Surface reflectivities relative to the car (road 0.15, barrier 0.4, rail 0.6)", src: null, kind: "assumed" },
  ],
};

function rainMesh(n, R) {
  const { pos, spd } = sampleDrops(n, R, 1234);
  const geo = new THREE.BufferGeometry(), start = new Float32Array(n * 6), speed = new Float32Array(n * 2), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    start.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], (i * 2 + k) * 3); speed[i * 2 + k] = spd[i]; end[i * 2 + k] = k;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(start, 3)); geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1)); geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(70, 14, 30) }, uShutter: { value: 1 / 60 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute float aSpeed; attribute float aEnd;
      uniform float uTime, uShutter; uniform vec3 uCenter, uSize, uCam; varying float vFade;
      void main() {
        // drops are fixed in the world; the box only decides which of them are drawn
        vec3 p;
        p.x = uCenter.x + (fract(position.x - uCenter.x / uSize.x) - 0.5) * uSize.x;
        p.z = uCenter.z + (fract(position.z - uCenter.z / uSize.z) - 0.5) * uSize.z;
        p.y = mod(position.y * uSize.y - aSpeed * uTime, uSize.y);
        p.y += aEnd * aSpeed * uShutter; // streak: where the drop was one shutter earlier
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFade = exp(-length(p - uCam) / 45.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `varying float vFade; void main() { gl_FragColor = vec4(0.78, 0.83, 0.88, 0.32 * vFade); }`,
  });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; return lines;
}

export function create({ budget = 60000 } = {}) {
  const scene = new THREE.Scene();
  const params = { rain: S.rain, hazard: 200, brakeSensor: "radar" };
  let plan = null, rain = null, rainInfo = null;

  const sky = new THREE.Color("#2b333c"); scene.background = sky;
  scene.add(new THREE.HemisphereLight("#9fb0c2", "#1a1f24", 0.9));
  const sun = new THREE.DirectionalLight("#cfd8e3", 0.6); sun.position.set(-40, 60, 30); scene.add(sun);

  let world = null;
  const ego = car({ color: "#c9cfd5" }), haz = car({ color: "#6d7782" });
  const others = ONCOMING.map(() => car({ color: "#4f5964", facing: -1 }));
  scene.add(ego.group, haz.group, ...others.map((o) => o.group), gantry(250, { zc: -0.5 }));

  // radar beam: a flattened open cone from the bumper, length = radar range
  const beamGeo = new THREE.ConeGeometry(1, 1, 48, 1, true).translate(0, -0.5, 0).rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color("#56C2FF") } },
    vertexShader: /* glsl */ `varying float vX; varying float vEdge;
      void main() { vX = position.x; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal); vEdge = 1.0 - abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vX; varying float vEdge;
      void main() { float a = 0.2 * pow(1.0 - clamp(vX, 0.0, 1.0), 0.6) * (0.4 + 0.6 * pow(vEdge, 2.0));
        gl_FragColor = vec4(uColor * a, a); }`,
  }));
  scene.add(beam);
  // range walls across the ego carriageway, one per sensor
  const walls = Object.fromEntries([["camera", "#E9D27C"], ["lidar", "#FF8A66"], ["radar", "#56C2FF"]].map(([k, c]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * LANE, 2.6).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.8 })));
    scene.add(m); return [k, m];
  }));

  const lidarPat = pattern(), lidarGeo = new THREE.BufferGeometry();
  lidarGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lidarPat.count * 3), 3));
  lidarGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(lidarPat.count * 3), 3));
  const lidarPts = new THREE.Points(lidarGeo, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
  lidarPts.frustumCulled = false; scene.add(lidarPts);
  const PCOL = [new THREE.Color("#7a4a3d"), new THREE.Color("#FF8A66"), new THREE.Color("#ffe1d6")]; // ground, objects, rain returns
  let lidarInfo = { hits: {}, n: 0 };
  function staticBoxes() {
    const W = 2 * LANE, sh = 2.5;
    return [
      { id: "barrier", rho: REFL.barrier, min: [-60, 0, -0.75], max: [1000, 0.8, -0.25] },
      { id: "rail", rho: REFL.rail, min: [-60, 0.45, W + sh + 0.27], max: [1000, 0.75, W + sh + 0.33] },
      { id: "gantry", rho: REFL.gantry, min: [249.8, 0, -11.7], max: [250.2, 6.5, -11.3] },
      { id: "gantry", rho: REFL.gantry, min: [249.8, 0, 10.3], max: [250.2, 6.5, 10.7] },
      { id: "gantry", rho: REFL.gantry, min: [249.7, 6.1, -11.5], max: [250.3, 6.9, 10.5] },
    ];
  }

  function setParams(p = {}) {
    Object.assign(params, p);
    plan = planScenario(S, { hazard: params.hazard, brakeSensor: params.brakeSensor, over: { rain: params.rain } });
    if (world) scene.remove(world);
    world = dualCarriageway({ rain: params.rain, x1: Math.max(420, params.hazard + 120) }); scene.add(world);
    if (rain) { scene.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; }
    // visibility in rain (project model, illustrative): V ≈ 12·R^−0.6 km; FogExp2 matched to 2 % contrast at V
    const V = params.rain > 0 ? 12000 * Math.pow(params.rain, -0.6) : 20000;
    scene.fog = new THREE.FogExp2(sky, Math.sqrt(3.912) / V);
    rainInfo = rainPlan(params.rain, 70 * 14 * 30, budget);
    if (rainInfo.drawn > 0) { rain = rainMesh(rainInfo.drawn, params.rain); scene.add(rain); }
    haz.group.position.set(params.hazard, 0, EGO_Z);
    return plan;
  }

  function setTime(t, camera) {
    const x = plan.x(t), braking = plan.events.some((e) => e.id === "brakes-on" && t >= e.t);
    ego.group.position.set(x, 0, EGO_Z);
    for (const w of ego.wheels) w.rotation.z = -x / 0.32; // rolling without slip
    ego.lights.tail.emissiveIntensity = braking && plan.speedAt(t) > 0 ? 2.2 : 0.25;
    haz.lights.indicator.emissiveIntensity = Math.floor(t * 1.5 * 2) % 2 === 0 ? 2.5 : 0; // hazard lights at 1.5 Hz
    ONCOMING.forEach((o, i) => { const xo = o.x0 - o.v * t; others[i].group.position.set(xo, 0, o.z); for (const w of others[i].wheels) w.rotation.z = xo / 0.32; });
    // LiDAR: one sweep per 1/rate s; returns kept by the link budget (physics/lidar.js)
    const carBox = (xf, z, dir, id) => dir > 0 ? { id, rho: REFL.car, min: [xf - 4.5, 0, z - 0.9], max: [xf, 1.45, z + 0.9] } : { id, rho: REFL.car, min: [xf, 0, z - 0.9], max: [xf + 4.5, 1.45, z + 0.9] };
    const boxes = [...staticBoxes(), carBox(params.hazard, EGO_Z, 1, "hazard"), ...ONCOMING.map((o) => carBox(o.x0 - o.v * t, o.z, -1, "oncoming"))];
    const sc = scan(lidarPat, [x + LIDAR.dx, LIDAR.y, EGO_Z], boxes, { target: S.target, weather: lidarWeather(params.rain, S.fog), rain: params.rain, frame: Math.floor(t * LIDAR.rate), maxRange: 250 });
    lidarGeo.attributes.position.array.set(sc.points.subarray(0, sc.n * 3));
    const col = lidarGeo.attributes.color.array;
    for (let i = 0; i < sc.n; i++) { const c = PCOL[sc.kind[i]]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    lidarGeo.setDrawRange(0, sc.n); lidarGeo.attributes.position.needsUpdate = true; lidarGeo.attributes.color.needsUpdate = true;
    lidarInfo = sc;
    const rr = plan.ranges.radar;
    beam.position.set(x, 0.5, EGO_Z);
    beam.scale.set(rr, rr * Math.tan((BEAM.el * Math.PI) / 180), rr * Math.tan((BEAM.az * Math.PI) / 180));
    for (const [k, m] of Object.entries(walls)) { m.position.set(x + plan.ranges[k], 1.3, LANE); m.visible = plan.ranges[k] > 0; }
    if (rain) {
      rain.material.uniforms.uTime.value = t;
      if (camera) { rain.material.uniforms.uCam.value.copy(camera.position); const f = new THREE.Vector3(); camera.getWorldDirection(f); rain.material.uniforms.uCenter.value.copy(camera.position).addScaledVector(f, 25); }
    }
  }

  // anchors for HTML labels (world positions at time t)
  function labels(t) {
    const x = plan.x(t), out = [];
    for (const k of ["camera", "lidar", "radar"]) if (plan.ranges[k] > 0) out.push({ id: k, pos: new THREE.Vector3(x + plan.ranges[k], 2.9, LANE), text: `${k === "lidar" ? "LiDAR" : k[0].toUpperCase() + k.slice(1)} ${Math.round(plan.ranges[k])} m`, sensor: k });
    out.push({ id: "hazard", pos: new THREE.Vector3(params.hazard - 2, 2.2, EGO_Z), text: `Stopped car, ${Math.round(params.hazard - x)} m ahead` });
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

  const footnote = () => `To scale in metres. Rain ${params.rain} mm/h: about ${Math.round(rainInfo.real / 1e6)} million drops of 0.5 mm or more fill the drawn volume; 1 in ${Math.round(rainInfo.oneIn).toLocaleString("en")} is shown. Radar beam drawn visible; radar attenuation ${gRadar(params.rain).toFixed(2)} dB/km (ITU-R P.838-3).`;

  setParams();
  const setEgoVisible = (on) => { ego.group.visible = on; beam.visible = true; };
  const lidarHits = () => ({ hazard: lidarInfo.hits.hazard || 0, total: lidarInfo.n });
  return { scene, setParams, setTime, setEgoVisible, lidarHits, labels, views, footnote, get plan() { return plan; }, params, sources };
}
