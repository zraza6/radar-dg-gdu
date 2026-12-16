// First-order sensor physics, scenarios and braking. Ported from the previous site.js and
// scripts/sensor_weather.py. Coefficients: ITU-R P.838-3 Table 5, horizontal polarisation
// (77 GHz k=1.1320, a=0.7177; 9 GHz k=0.007535, a=1.3155 for marine X-band radar), LiDAR 35 dB/km
// at 25 mm/h with exponent 0.6, Kim fog model at 905 nm.

export const gRadar = (R) => (R > 0 ? 1.132 * Math.pow(R, 0.7177) : 0);
export const gRadarX = (R) => (R > 0 ? 0.007535 * Math.pow(R, 1.3155) : 0);
export const gLidarRain = (R) => (R > 0 ? 35 * Math.pow(R / 25, 0.6) : 0);
export const fogVis = (s) => 20 * Math.pow(500, s / 100); // slider 0..100 -> visibility 20 m .. 10 km
export function kimDbPerKm(Vm) {
  const V = Vm / 1000; let q;
  if (V > 50) q = 1.6; else if (V > 6) q = 1.3; else if (V > 1) q = 0.16 * V + 0.34; else if (V > 0.5) q = V - 0.5; else q = 0;
  return 4.343 * (3.912 / V) * Math.pow(0.905 / 0.55, -q);
}
function solveRange(z0, f) {
  if (f(z0) >= 0) return z0; let lo = 0.01, hi = z0;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; f(m) >= 0 ? (lo = m) : (hi = m); }
  return lo;
}
const fogOn = (V) => V < 10000;

// ---- radar in fog: ITU-R P.840-9, gamma = K_l(f, T) * rho_l (Rayleigh, valid below 200 GHz).
// K_l at 10 °C from eq. (2)-(10): 77 GHz 3.147, 9 GHz 0.0556 (dB/km)/(g/m³); tests/test_itu_p840.py.
// Liquid water density from visibility: power law through the recommendation's two typical points
// (0.05 g/m³ at ~300 m, 0.5 g/m³ at ~50 m), capped at 1 g/m³. The power law itself is assumed.
export const K_FOG = { "77": 3.147, x: 0.0556 };
export const fogLwc = (Vm) => (Vm >= 10000 ? 0 : Math.min(1, 0.05 * Math.pow(Vm / 300, -Math.log(10) / Math.log(6))));
export const gRadarFog = (Vm, band = "77") => K_FOG[band] * fogLwc(Vm);

// ---- link budget of scripts/sensor_weather.py (both sensors 150 m in clear weather)
export const Z0 = 150;
export function linkBudget(rain, fogSlider = 100) {
  const V = fogVis(fogSlider);
  const gR = gRadar(rain) + gRadarFog(V);
  const radar = gR > 0 ? solveRange(Z0, (z) => 40 * Math.log10(Z0 / z) - 2 * gR * z / 1000) : Z0;
  const gl = gLidarRain(rain) + (fogOn(V) ? kimDbPerKm(V) : 0), win = 3 * (1 - Math.exp(-rain / 10));
  const lidar = gl > 0 ? solveRange(Z0, (z) => 20 * Math.log10(Z0 / z) - 2 * gl * z / 1000 - win) : Z0;
  // camera: limited by meteorological visibility (rain and fog combined), illustrative
  const Vr = rain > 0 ? 12 * Math.pow(rain, -0.6) * 1000 : 1e9, Veff = 1 / (1 / V + 1 / Vr);
  const camera = Math.min(Z0, 0.6 * Veff) * (1 - 0.5 * Math.min(rain / 40, 1)); // contrast loss on a wet windshield, illustrative
  return { radar, lidar, camera, V };
}

// ---- scenario targets: typical clear-weather ranges (illustrative, not product specifications)
export const TARGETS = {
  car: { name: "Stopped car", cam: 180, lidar: 200, radar: 250, night: 150 },
  pedestrian: { name: "Pedestrian", cam: 110, lidar: 150, radar: 120, night: 45 },
  child: { name: "Child", cam: 90, lidar: 120, radar: 90, night: 40 },
  cyclist: { name: "Cyclist", cam: 130, lidar: 150, radar: 140, night: 90 },
  deer: { name: "Deer", cam: 100, lidar: 150, radar: 130, night: 60 },
  bike: { name: "Small bike on the ground", cam: 40, lidar: 60, radar: 40, night: 25 },
  wire: { name: "Power line", cam: 150, lidar: 70, radar: 160, night: 20 },
  kayak: { name: "Kayak", cam: 500, lidar: 200, radar: 350, night: 60 },
  worker: { name: "Warehouse worker", cam: 60, lidar: 40, radar: 50, night: 25 },
  stalled: { name: "Car stalled on the tracks", cam: 400, lidar: 250, radar: 450, night: 180 },
};

export function ranges(w, tk) {
  const t = TARGETS[tk], V = fogVis(w.fog);
  const band = w.band === "x" ? "x" : "77";
  const gFog = w.dust ? 0 : gRadarFog(V, band); // dust is not liquid water: no P.840 term
  const gR = (band === "x" ? gRadarX(w.rain) + gRadarX(w.snow) : gRadar(w.rain) + gRadar(w.snow)) + gFog;
  // w.interf is the interference-to-noise ratio in dB (0 = no interfering radars). The loss is
  // the rise of the noise floor, 10·log10(1 + 10^(I/10)); mitigation removes 12 dB (assumed).
  // Without interference there is no loss (not 10·log10(2) = 3 dB).
  const I = Math.max(0, w.interf - (w.mitig ? MITIGATION_DB : 0));
  const LI = w.interf > 0 ? 10 * Math.log10(1 + Math.pow(10, I / 10)) : 0;
  let radar = solveRange(t.radar, (z) => 40 * Math.log10(t.radar / z) - 2 * gR * z / 1000 - LI);
  // Occlusion: every sensor needs a line of sight, so it sees the target only once it emerges.
  // "Radar sees under parked cars through multipath" is a hypothesis here (w.multipath, off by default)
  // until a verified source supports it; the old fixed value (55 %, at most 35 m) is kept for that case.
  if (w.occluded) radar = w.multipath ? Math.min(radar * 0.55, 35) : Math.min(radar, w.emerge || 14);
  const gL = gLidarRain(w.rain) + 3 * gLidarRain(w.snow) + (fogOn(V) ? kimDbPerKm(V) : 0);
  const win = 3 * (1 - Math.exp(-(w.rain + 3 * w.snow) / 10)) + (w.glare ? GLARE.lidarDb : 0);
  let lidar = solveRange(t.lidar, (z) => 20 * Math.log10(t.lidar / z) - 2 * gL * z / 1000 - win);
  if (w.occluded) lidar = Math.min(lidar, w.emerge || 14);
  if (w.lidarBlind) lidar = 0;
  const Vr = w.rain > 0 ? 12 * Math.pow(w.rain, -0.6) : 1e9, Vs = w.snow > 0 ? Math.pow(w.snow, -0.7) : 1e9;
  const Veff = (1 / (1 / (V / 1000) + 1 / Vr + 1 / Vs)) * 1000;
  let base = t.cam;
  if (w.light === "dusk") base = Math.max(t.night, t.cam * 0.75);
  if (w.light === "night") base = t.night;
  if (w.light === "tunnel") base = t.cam * 0.85;
  let camera = Math.min(base, 0.6 * Veff) * (1 - 0.3 * Math.min(w.rain / 50, 1));
  if (w.glare) camera *= GLARE.camera;
  if (w.occluded) camera = Math.min(camera, w.emerge || 14);
  return { camera, lidar, radar, V };
}

// ---- low sun straight ahead (assumed): the camera keeps this fraction of its range; LiDAR loses
// this much to sunlight noise. Radar is not affected.
export const GLARE = { camera: 0.15, lidarDb: 1.5 };
// ---- radar interference mitigation removes this much interference (dB, assumed)
export const MITIGATION_DB = 12;

// ---- vehicles: reaction time (s) and deceleration (m/s²) on [dry, wet, snow]. Assumed values.
export const VEHICLES = {
  car: { name: "Car", latency: 0.5, decel: [8, 6, 3] },
  truck: { name: "Truck", latency: 0.8, decel: [6, 4.5, 2.5] },
  train: { name: "Train", latency: 1, decel: [1.0, 0.9, 0.7] },
  drone: { name: "Drone", latency: 0.3, decel: [6, 5, 4] },
  ship: { name: "Ferry", latency: 2, decel: [0.35, 0.35, 0.35] },
  robot: { name: "Robot", latency: 0.2, decel: [1.5, 1.5, 1.5] },
};
export function stopping(vehicle, speedKmh, w) {
  const V = VEHICLES[vehicle], k = w.snow > 0.5 ? 2 : w.rain > 0.5 ? 1 : 0, v = speedKmh / 3.6, a = V.decel[k];
  return { stop: v * V.latency + (v * v) / (2 * a), a, latency: V.latency };
}

// ---- the 13 scenarios
export const WORLDS = [["all", "All"], ["road", "Road"], ["air", "Air"], ["sea", "Sea"], ["indoor", "Indoor"], ["rail", "Rail"]];
export const SCENARIOS = [
  { id: "highway-rain", world: "road", vehicle: "car", title: "Highway, heavy rain", hard: "A stopped car ahead at 110 km/h, in 40 mm/h of rain and spray.", target: "car", speed: 110, rain: 40, fog: 100, snow: 0, interf: 0, light: "day", box: [0.16, 0.46, 0.27, 0.62],
    lesson: "Rain cuts LiDAR range far more than radar range, and spray hurts the camera. A wet road also needs longer to stop." },
  { id: "night-pedestrian", world: "road", vehicle: "car", title: "City street at night", hard: "A pedestrian in dark clothes crosses outside the headlights.", target: "pedestrian", speed: 50, rain: 0, fog: 100, snow: 0, interf: 0, light: "night", box: [0.424, 0.423, 0.558, 0.798],
    lesson: "LiDAR and radar bring their own illumination. The camera only sees as far as the headlights reach." },
  { id: "fog", world: "road", vehicle: "car", title: "Dense fog", hard: "A stopped car in about {visibility} m of visibility, at {speed} km/h.", target: "car", speed: 80, rain: 0, fog: 18, snow: 0, interf: 0, light: "day",
    lesson: "Fog is the worst case for LiDAR and the camera. At 77 GHz radar barely notices it." },
  { id: "snow", world: "road", vehicle: "car", title: "Snowstorm at dusk", hard: "A cyclist at the road edge, on a road where the car needs {snowRatio} times its dry-road distance to stop.", target: "cyclist", speed: 70, rain: 0, fog: 70, snow: 6, interf: 0, light: "dusk",
    lesson: "Snowflakes scatter light strongly. On snow the car needs about {stop} m to stop, {snowRatio} times the distance on a dry road." },
  { id: "glare", world: "road", vehicle: "car", title: "Low sun", hard: "A pedestrian against the low sun, where the camera is nearly blind.", target: "pedestrian", speed: 50, rain: 0, fog: 100, snow: 0, interf: 0, light: "day", glare: true,
    lesson: "Sun straight ahead blinds the camera. LiDAR loses a little to sunlight noise. Radar is not affected." },
  { id: "occluded-child", world: "road", vehicle: "car", title: "Child behind a parked car", hard: "A child steps out 14 m ahead, hidden until the last moment.", target: "child", speed: 40, rain: 0, fog: 100, snow: 0, interf: 0, light: "day", occluded: true,
    lesson: "Every sensor needs a line of sight here, so speed decides. That radar can see under parked cars through multipath is treated as a hypothesis, off by default, until a source is verified." },
  { id: "tunnel", world: "road", vehicle: "car", title: "Tunnel full of radars", hard: "The end of a traffic jam, with dozens of radars in one tube.", target: "car", speed: 90, rain: 0, fog: 100, snow: 0, interf: 18, light: "tunnel",
    lesson: "Many radars in one tunnel raise the noise floor: radar reaches about {radar} m instead of {radarClear} m. Interference mitigation brings it back to about {radarMitig} m." },
  { id: "parking", world: "road", vehicle: "car", title: "Reversing in a car park", hard: "A child’s bike lies right behind the car, below the LiDAR’s view.", target: "bike", speed: 6, rain: 0, fog: 100, snow: 0, interf: 0, light: "tunnel", lidarBlind: true,
    lesson: "Close to the car, a roof LiDAR cannot see low objects. Ultrasonic sensors and the rear camera are made for this." },
  { id: "deer", world: "road", vehicle: "car", title: "Rural road, deer", hard: "An animal on the road at night, at 90 km/h.", target: "deer", speed: 90, rain: 0, fog: 85, snow: 0, interf: 0, light: "night",
    lesson: "At {speed} km/h on a dry road the car needs about {stop} m to stop. With low beams the camera sees the deer at about {camera} m, a thin margin; LiDAR and radar see it well before that." },
  { id: "drone-wire", world: "air", vehicle: "drone", title: "Drone in fog", hard: "A thin power line ahead, in fog, seen from a delivery drone.", target: "wire", speed: 54, rain: 0, fog: 26, snow: 0, interf: 0, light: "day",
    lesson: "In fog, LiDAR gets few points off a 2 cm wire. Millimetre-wave radar can pick up power lines: the stranded surface of the conductors scatters in a pattern that helps tell them from ground clutter." },
  { id: "harbour", world: "sea", vehicle: "ship", title: "Harbour at night", hard: "A kayak in a ferry’s path, in light rain.", target: "kayak", speed: 22, rain: 12, fog: 80, snow: 0, interf: 0, light: "night", band: "x",
    lesson: "Even at {speed} km/h the ferry needs about {stop} m to stop. Ship radars work in the 3 and 9 GHz bands; at 9 GHz (X-band) rain barely attenuates." },
  { id: "warehouse", world: "indoor", vehicle: "robot", title: "Dusty warehouse", hard: "A worker steps into a robot’s aisle through airborne dust.", target: "worker", speed: 8, rain: 0, fog: 30, snow: 0, interf: 0, light: "tunnel", dust: true,
    lesson: "Dust is fog for light: here the LiDAR loses most of its range. Radar at millimetre wavelengths is not attenuated by it in this model." },
  { id: "rail", world: "rail", vehicle: "train", title: "Level crossing in snow", hard: "A car stalled on the tracks, with a train that needs about {stop} m to stop.", target: "stalled", speed: 100, rain: 0, fog: 55, snow: 4, interf: 0, light: "dusk",
    lesson: "The train needs about {stop} m to stop from {speed} km/h in snow, more than any onboard sensor sees. Some crossings have trackside obstacle detection that can warn the train; it is not modelled here." },
];
export const WORLD_NAME = { road: "Road", air: "Air", sea: "Sea", indoor: "Indoor", rail: "Rail" };
export function weatherOf(s, over = {}) {
  return { rain: s.rain, fog: s.fog, snow: s.snow, interf: s.interf, light: s.light, glare: !!s.glare, occluded: !!s.occluded, band: s.band || "77", lidarBlind: !!s.lidarBlind, dust: !!s.dust, multipath: false, mitig: false, emerge: 14, ...over };
}

// ---- texts with numbers are filled from the model, never typed by hand
// Placeholders: {stop} {camera} {lidar} {radar} {visibility} (metres, scene conditions), {radarClear}
// and {radarMitig} (radar range without interference / with mitigation), {speed} (km/h),
// {snowRatio} (stopping distance on snow / on a dry road, same vehicle and speed).
export function sceneNumbers(s) {
  const w = weatherOf(s), r = ranges(w, s.target), st = stopping(s.vehicle, s.speed, w).stop;
  const dry = stopping(s.vehicle, s.speed, { ...w, rain: 0, snow: 0 }).stop;
  const snow = stopping(s.vehicle, s.speed, { ...w, rain: 0, snow: 1 }).stop;
  const radarClear = ranges({ ...w, interf: 0 }, s.target).radar, radarMitig = ranges({ ...w, mitig: true }, s.target).radar;
  return { stop: st, camera: r.camera, lidar: r.lidar, radar: r.radar, radarClear, radarMitig, visibility: r.V,
           speed: s.speed, snowRatio: snow / dry };
}
export function fillText(text, s) {
  const n = sceneNumbers(s);
  return text.replace(/\{(\w+)\}/g, (m, k) => {
    if (!(k in n)) throw new Error(`unknown placeholder ${m} in scenario ${s.id}`);
    return k === "snowRatio" ? n[k].toFixed(1) : String(Math.round(n[k]));
  });
}
export const hardText = (s) => fillText(s.hard, s);
export const lessonText = (s) => fillText(s.lesson, s);
