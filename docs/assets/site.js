/* site.js: hero, scenario simulator + AEB, radar AI lab, CFAR lab, results, physics. */
{
const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COL = { cam: "#f5c84c", lidar: "#ff7a3d", radar: "#3b9cff", us: "#b48cff", ok: "#2fd28a", bad: "#ff4d5e", ink: "#e9eef4", ink2: "#9aa7b5", line: "#243040" };

function fit(c) { // size a canvas to its CSS box at device pixel ratio
  const r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0);
  return { x, w: r.width, h: r.height };
}
function onVisible(el, cb) { // run cb(visible) when element enters/leaves viewport
  if (!("IntersectionObserver" in window)) { cb(true); return; }
  new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting)), { rootMargin: "100px" }).observe(el);
}
function chips(el, items, multi, onChange, initial) {
  const state = new Set(initial || []);
  el.innerHTML = items.map(([k, l]) => `<button type="button" class="chip${state.has(k) ? " on" : ""}" data-k="${k}">${l}</button>`).join("");
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    const k = b.dataset.k;
    if (multi) { state.has(k) ? state.delete(k) : state.add(k); }
    else { state.clear(); state.add(k); }
    el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", state.has(c.dataset.k)));
    onChange(state);
  });
  return {
    state, set(keys) { state.clear(); keys.forEach((k) => state.add(k)); el.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", state.has(c.dataset.k))); },
  };
}

/* ======================= physics ======================= */
const TARGETS = {
  car: { name: "Stopped car", cam: 180, lidar: 200, radar: 250, us: 5, night: 150, w: 1.9, l: 4.5 },
  truck: { name: "Truck", cam: 200, lidar: 220, radar: 300, us: 5, night: 170, w: 2.5, l: 9 },
  pedestrian: { name: "Pedestrian", cam: 110, lidar: 150, radar: 120, us: 5, night: 45, w: 0.6, l: 0.5 },
  child: { name: "Child", cam: 90, lidar: 120, radar: 90, us: 5, night: 40, w: 0.45, l: 0.4 },
  cyclist: { name: "Cyclist", cam: 130, lidar: 150, radar: 140, us: 5, night: 90, w: 0.7, l: 1.8 },
  deer: { name: "Deer", cam: 100, lidar: 150, radar: 130, us: 5, night: 60, w: 0.5, l: 1.6 },
  bike: { name: "Small bike on the ground", cam: 40, lidar: 60, radar: 40, us: 5, night: 25, w: 0.6, l: 1.2 },
};
const gRadar = (R) => R > 0 ? 1.132 * Math.pow(R, 0.7177) : 0;                       // ITU-R P.838-3, 77 GHz
const gLidarRain = (R) => R > 0 ? 35 * Math.pow(R / 25, 0.6) : 0;                      // anchored power law
const fogVis = (s) => 20 * Math.pow(500, s / 100);                                    // slider -> visibility (m)
function kimDbPerKm(Vm) {                                                             // Kim model, 905 nm
  const V = Vm / 1000; let q;
  if (V > 50) q = 1.6; else if (V > 6) q = 1.3; else if (V > 1) q = 0.16 * V + 0.34; else if (V > 0.5) q = V - 0.5; else q = 0;
  return 4.343 * (3.912 / V) * Math.pow(0.905 / 0.55, -q);
}
function solveRange(z0, f) { // largest z in (0, z0] with f(z) >= 0, f decreasing
  if (f(z0) >= 0) return z0; let lo = 0.01, hi = z0;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; f(m) >= 0 ? lo = m : hi = m; } return lo;
}
function ranges(w, tk) {
  const t = TARGETS[tk], V = fogVis(w.fog);
  // radar
  const gR = gRadar(w.rain) + gRadar(w.snow * 1.0);
  const I = Math.max(0, w.interf - (w.mitig ? 12 : 0)), LI = 10 * Math.log10(1 + Math.pow(10, I / 10));
  let radar = solveRange(t.radar, (z) => 40 * Math.log10(t.radar / z) - 2 * gR * z / 1000 - LI);
  if (w.occluded) radar = Math.min(radar * 0.55, 35);
  // lidar
  const gL = gLidarRain(w.rain) + 3 * gLidarRain(w.snow) + (V < 10000 ? kimDbPerKm(V) : 0);
  const win = 3 * (1 - Math.exp(-(w.rain + 3 * w.snow) / 10)) + (w.glare ? 1.5 : 0);
  let lidar = solveRange(t.lidar, (z) => 20 * Math.log10(t.lidar / z) - 2 * gL * z / 1000 - win);
  if (w.occluded) lidar = Math.min(lidar, w.emerge);
  // camera
  const Vr = w.rain > 0 ? 12 * Math.pow(w.rain, -0.6) : 1e9, Vs = w.snow > 0 ? Math.pow(w.snow, -0.7) : 1e9;
  const Veff = 1 / (1 / (V / 1000) + 1 / Vr + 1 / Vs) * 1000;
  let base = t.cam;
  if (w.light === "dusk") base = Math.max(t.night, t.cam * 0.75);
  if (w.light === "night") base = t.night;
  if (w.light === "tunnel") base = t.cam * 0.85;
  let cam = Math.min(base, 0.6 * Veff) * (1 - 0.3 * Math.min(w.rain / 50, 1));
  if (w.glare) cam *= 0.15;
  if (w.occluded) cam = Math.min(cam, w.emerge);
  // ultrasonic
  const us = t.us * (1 - 0.2 * Math.min(w.rain / 50, 1));
  return { cam, lidar, radar, us, V, Veff };
}
function aeb(w, D) {
  const v = w.speed / 3.6, tl = 0.5, a = w.snow > 0.5 ? 3 : (w.rain > 0.5 ? 6 : 8);
  const stop = v * tl + v * v / (2 * a), ok = D >= stop;
  const db = D - v * tl, vi = db <= 0 ? v : Math.sqrt(Math.max(0, v * v - 2 * a * db));
  return { stop, ok, vImpact: ok ? 0 : vi * 3.6, a, margin: D - stop };
}

/* ======================= hero ======================= */
(function hero() {
  const c = $("#heroCanvas"), vid = $("#heroVideo");
  let run = true, t = 0, last = 0;
  vid.addEventListener("loadeddata", () => { vid.style.opacity = 1; });
  const rv = window.RADAR_MEDIA && window.RADAR_MEDIA.remote.hero_video;
  if (rv) { const so = document.createElement("source"); so.src = rv; so.type = "video/mp4"; vid.appendChild(so); vid.load(); }
  const drops = Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 }));
  function frame(ts) {
    if (!run) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; t += reduced ? 0 : dt;
    const { x, w, h } = fit(c), vx = w * 0.5, vy = h * 0.42;
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#070b10"); g.addColorStop(0.42, "#0d1a28"); g.addColorStop(1, "#05080c");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // city glow
    for (let i = 0; i < 40; i++) { const bx = (i * 97.3 % 1) * w, bh = 20 + (i * 53.7 % 1) * h * 0.16;
      x.fillStyle = "rgba(30,48,70,0.5)"; x.fillRect(bx, vy - bh, w * 0.03, bh);
      x.fillStyle = "rgba(245,200,76,0.18)"; for (let k = 0; k < 4; k++) x.fillRect(bx + 4, vy - bh + 6 + k * 9, 3, 3); }
    // road
    x.fillStyle = "#0b1118"; x.beginPath(); x.moveTo(vx - 8, vy); x.lineTo(vx + 8, vy); x.lineTo(w * 1.1, h); x.lineTo(-w * 0.1, h); x.fill();
    // wet reflections
    const rg = x.createLinearGradient(0, vy, 0, h); rg.addColorStop(0, "rgba(59,156,255,0)"); rg.addColorStop(1, "rgba(59,156,255,0.06)");
    x.fillStyle = rg; x.fill();
    // lane dashes
    x.strokeStyle = "rgba(220,230,240,0.55)";
    for (let k = 0; k < 14; k++) {
      const p = ((k / 14 + t * 0.12) % 1), p2 = Math.min(1, p + 0.025), y1 = vy + (h - vy) * p * p, y2 = vy + (h - vy) * p2 * p2;
      x.lineWidth = 1 + 5 * p; x.beginPath(); x.moveTo(vx, y1); x.lineTo(vx, y2); x.stroke();
    }
    // road users silhouettes
    const ped = { x: vx - w * 0.06, y: vy + (h - vy) * 0.16, s: 0.5 }, car = { x: vx + w * 0.05, y: vy + (h - vy) * 0.08, s: 0.32 };
    // radar pulse
    const ph = (t * 0.45) % 1, ry = h - (h - vy) * ph;
    const hit = (o) => Math.abs(ry - o.y) < 22;
    x.fillStyle = hit(car) ? "rgba(59,156,255,0.9)" : "rgba(20,30,40,0.95)";
    x.fillRect(car.x - 28 * car.s * 2, car.y - 22 * car.s * 2, 56 * car.s * 2, 22 * car.s * 2);
    x.fillStyle = "rgba(255,77,94,0.85)"; x.fillRect(car.x - 26 * car.s * 2, car.y - 10 * car.s * 2, 8, 4); x.fillRect(car.x + 18 * car.s * 2, car.y - 10 * car.s * 2, 8, 4);
    x.fillStyle = hit(ped) ? "rgba(59,156,255,0.95)" : "rgba(18,26,36,0.95)";
    x.beginPath(); x.arc(ped.x, ped.y - 36 * ped.s * 2, 6, 0, TAU); x.fill(); x.fillRect(ped.x - 6, ped.y - 30 * ped.s * 2, 12, 26 * ped.s * 2);
    x.strokeStyle = x.fillStyle; x.lineWidth = 4; x.beginPath();
    const sw = Math.sin(t * 5) * 6; x.moveTo(ped.x, ped.y - 4 * ped.s); x.lineTo(ped.x - sw, ped.y + 10); x.moveTo(ped.x, ped.y - 4 * ped.s); x.lineTo(ped.x + sw, ped.y + 10); x.stroke();
    for (let k = 0; k < 3; k++) {
      const p = ((t * 0.45) + k / 3) % 1, yy = h - (h - vy) * p, rw = (1 - p) * w * 0.7 + 30;
      x.strokeStyle = `rgba(59,156,255,${0.55 * (1 - p)})`; x.lineWidth = 2 + 3 * (1 - p);
      x.beginPath(); x.ellipse(vx, yy, rw, rw * 0.12, 0, Math.PI * 1.08, Math.PI * 1.92); x.stroke();
    }
    // rain
    x.strokeStyle = "rgba(170,195,220,0.28)"; x.lineWidth = 1;
    for (const d of drops) { const y = ((d.y + t * 1.4 * d.s) % 1) * h, xx = d.x * w; x.beginPath(); x.moveTo(xx, y); x.lineTo(xx - 2, y + 14 * d.s); x.stroke(); }
    requestAnimationFrame(frame);
  }
  onVisible($("#top"), (v) => { if (v && !run) { run = true; requestAnimationFrame(frame); } else if (!v) run = false; });
  requestAnimationFrame(frame);
  // narration
  const a = $("#narr"), b = $("#listen");
  a.addEventListener("loadedmetadata", () => { b.style.display = "inline-block"; b.textContent = `▶ Listen to the intro (${Math.round(a.duration)} s)`; });
  b.addEventListener("click", () => { if (a.paused) { a.play().catch(() => {}); b.textContent = "❚❚ Pause"; } else { a.pause(); b.textContent = "▶ Listen to the intro"; } });
  a.addEventListener("ended", () => { b.textContent = "▶ Listen again"; cap.textContent = ""; });
  const cap = $("#caption"), W = (window.RADAR_MEDIA && window.RADAR_MEDIA.captions) || [];
  a.addEventListener("timeupdate", () => {
    let i = 0; while (i + 1 < W.length && W[i + 1][1] <= a.currentTime) i++;
    const s0 = Math.max(0, i - 6), s1 = Math.min(W.length, i + 5);
    cap.innerHTML = W.slice(s0, s1).map(([w], j) => s0 + j === i ? `<b>${w}</b>` : w).join(" ");
  });
})();

/* ======================= scenarios ======================= */
const SCENARIOS = [
  { id: "highway-rain", title: "Highway, heavy rain", sub: "Stopped car ahead at 110 km/h", road: "highway", target: "car", speed: 110, rain: 40, fog: 100, snow: 0, interf: 0, light: "day", d0: 200,
    lesson: "Rain cuts LiDAR range far more than radar range; spray also hurts the camera. Wet road means longer braking.", grad: ["#16324a", "#0b1622"] },
  { id: "night-pedestrian", title: "City at night", sub: "Pedestrian in dark clothes", road: "urban", target: "pedestrian", speed: 50, rain: 0, fog: 100, snow: 0, interf: 0, light: "night", d0: 110,
    lesson: "Active sensors (LiDAR, radar) do not need daylight. The camera only sees as far as the headlights reach.", grad: ["#1c1d3a", "#0a0b16"] },
  { id: "fog", title: "Dense fog", sub: "Stopped car, 60 m visibility", road: "rural", target: "car", speed: 80, rain: 0, fog: 18, snow: 0, interf: 0, light: "day", d0: 170,
    lesson: "Fog is LiDAR's and the camera's worst case. Radar barely notices fog at 77 GHz.", grad: ["#4a5560", "#1d232a"] },
  { id: "snow", title: "Snowstorm", sub: "Cyclist on the road edge", road: "rural", target: "cyclist", speed: 70, rain: 0, fog: 70, snow: 6, interf: 0, light: "dusk", d0: 150,
    lesson: "Snowflakes scatter light strongly, and the road is slippery: braking needs almost three times the distance.", grad: ["#3c4d63", "#141b25"] },
  { id: "glare", title: "Low sun glare", sub: "Pedestrian in the backlight", road: "urban", target: "pedestrian", speed: 50, rain: 0, fog: 100, snow: 0, interf: 0, light: "day", glare: true, d0: 110,
    lesson: "Sun straight ahead blinds the camera. LiDAR loses a little to sunlight noise; radar is unaffected.", grad: ["#6a4a1c", "#1d140a"] },
  { id: "occluded-child", title: "Child behind a parked car", sub: "Steps out at 14 m", road: "urban", target: "child", speed: 40, rain: 0, fog: 100, snow: 0, interf: 0, light: "day", occluded: true, d0: 60,
    lesson: "Camera and LiDAR need line of sight. Radar can partly see under parked cars through multipath, which buys precious metres.", grad: ["#2a3a24", "#0f150d"] },
  { id: "tunnel", title: "Tunnel, many radars", sub: "End of a traffic jam", road: "tunnel", target: "car", speed: 90, rain: 0, fog: 100, snow: 0, interf: 18, light: "tunnel", d0: 200,
    lesson: "Dozens of radars in one tube raise the noise floor (mutual interference). Turn on interference mitigation and watch radar range recover.", grad: ["#4a3214", "#160f07"] },
  { id: "parking", title: "Parking, reversing", sub: "A child's bike right behind", road: "parking", target: "bike", speed: 6, rain: 0, fog: 100, snow: 0, interf: 0, light: "tunnel", d0: 4, view: 7, lidarBlind: 5,
    lesson: "Close to the car, roof LiDAR cannot see low objects. Ultrasonic sensors and the rear camera are made for this.", grad: ["#2b2f38", "#0e1014"] },
  { id: "deer", title: "Rural road, deer", sub: "Animal on the road at night", road: "rural", target: "deer", speed: 90, rain: 0, fog: 85, snow: 0, interf: 0, light: "night", d0: 160,
    lesson: "At 90 km/h the car needs ~65 m to stop. Low beams reach less; radar and LiDAR see the deer well before that.", grad: ["#1d2a1c", "#080c08"] },
];
const SENSORS = [["cam", "Camera", COL.cam], ["lidar", "LiDAR", COL.lidar], ["radar", "Radar", COL.radar], ["us", "Ultrasonic", COL.us]];

const MEDIA = (window.RADAR_MEDIA && window.RADAR_MEDIA.remote) || { scenarios: {} };
const S = { sc: SCENARIOS[0], w: {}, on: new Set(["cam", "lidar", "radar", "us"]), confirm: false, cones: true, fx: true,
  d: 0, v: 0, phase: "idle", detAt: null, detBy: [], tDet: 0, travelled: 0, impactV: 0 };

(function scenarios() {
  const gal = $("#gallery");
  gal.innerHTML = SCENARIOS.map((s) => `<button type="button" class="sc" role="listitem" data-id="${s.id}">
    <div class="img" style="background-image:url('assets/scenarios/${s.id}.png')${MEDIA.scenarios[s.id] ? `,url('${MEDIA.scenarios[s.id]}')` : ""},linear-gradient(135deg,${s.grad[0]},${s.grad[1]})"></div>
    <div class="t"><b>${s.title}</b><span>${s.sub}</span></div></button>`).join("");
  gal.addEventListener("click", (e) => { const b = e.target.closest(".sc"); if (b) { load(SCENARIOS.find((s) => s.id === b.dataset.id)); $("#scene").scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }); } });

  const tsel = $("#sTarget");
  tsel.innerHTML = Object.entries(TARGETS).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("");
  const lightChips = chips($("#light"), [["day", "Day"], ["dusk", "Dusk"], ["night", "Night"], ["tunnel", "Artificial"]], false, (s) => { S.w.light = [...s][0]; update(); }, ["day"]);
  const tog = chips($("#toggles"), [["cam", "Camera"], ["lidar", "LiDAR"], ["radar", "Radar"], ["us", "Ultrasonic"], ["confirm", "Require 2 sensors"], ["glare", "Sun glare"], ["occluded", "Occluded"], ["mitig", "Interference mitigation"]], true, (s) => {
    S.on = new Set(["cam", "lidar", "radar", "us"].filter((k) => s.has(k)));
    S.confirm = s.has("confirm"); S.w.glare = s.has("glare"); S.w.occluded = s.has("occluded"); S.w.mitig = s.has("mitig"); update();
  }, ["cam", "lidar", "radar", "us"]);
  const views = chips($("#views"), [["cones", "Sensor cones"], ["fx", "Weather"]], true, (s) => { S.cones = s.has("cones"); S.fx = s.has("fx"); }, ["cones", "fx"]);

  const sl = { speed: ["#sSpeed", "#oSpeed", (v) => `${v} km/h`], rain: ["#sRain", "#oRain", (v) => v == 0 ? "none" : `${v} mm/h`],
    fog: ["#sFog", "#oFog", (v) => { const V = fogVis(v); return v >= 100 ? "clear" : V >= 1000 ? `${(V / 1000).toFixed(1)} km` : `${Math.round(V)} m`; }],
    snow: ["#sSnow", "#oSnow", (v) => v == 0 ? "none" : `${v} mm/h`], interf: ["#sInt", "#oInt", (v) => v == 0 ? "none" : `+${v} dB`] };
  for (const [k, [i, o, f]] of Object.entries(sl)) $(i).addEventListener("input", (e) => { S.w[k] = +e.target.value; $(o).textContent = f(S.w[k]); update(); });
  tsel.addEventListener("change", () => { S.w.target = tsel.value; update(); reset(); });

  function load(s) {
    S.sc = s;
    S.w = { speed: s.speed, rain: s.rain, fog: s.fog, snow: s.snow, interf: s.interf, light: s.light, glare: !!s.glare, occluded: !!s.occluded, mitig: false, target: s.target, emerge: 14 };
    for (const [k, [i, o, f]] of Object.entries(sl)) { $(i).value = S.w[k]; $(o).textContent = f(S.w[k]); }
    tsel.value = s.target; lightChips.set([s.light]);
    const on = ["cam", "lidar", "radar", "us", ...(s.glare ? ["glare"] : []), ...(s.occluded ? ["occluded"] : [])];
    tog.set(on); S.on = new Set(["cam", "lidar", "radar", "us"]); S.confirm = false;
    $("#scTitle").textContent = s.title; $("#scLesson").textContent = s.lesson;
    gal.querySelectorAll(".sc").forEach((b) => b.classList.toggle("on", b.dataset.id === s.id));
    update(); reset();
  }

  function fused(r) {
    const list = SENSORS.filter(([k]) => S.on.has(k)).map(([k, n]) => {
      let z = r[k];
      if (k === "lidar" && S.sc.lidarBlind) z = 0; // roof LiDAR cannot see low objects right behind the car
      return { k, n, z };
    }).sort((a, b) => b.z - a.z);
    if (!list.length) return { D: 0, by: [] };
    if (S.confirm) return list.length > 1 ? { D: list[1].z, by: list.slice(0, 2) } : { D: 0, by: [] };
    return { D: list[0].z, by: [list[0]] };
  }
  function update() {
    const r = ranges(S.w, S.w.target), f = fused(r), A = aeb(S.w, f.D);
    S.r = r; S.f = f; S.A = A;
    const mx = Math.max(60, ...SENSORS.map(([k]) => r[k]), A.stop * 1.1);
    $("#sens").innerHTML = SENSORS.map(([k, n, c]) => {
      let z = r[k]; if (k === "lidar" && S.sc.lidarBlind) z = 0;
      const off = !S.on.has(k), pct = Math.min(100, z / mx * 100), stp = Math.min(100, A.stop / mx * 100);
      const st = off ? "off" : z < 1 ? "blind" : `${z < 10 ? z.toFixed(1) : Math.round(z)} m`;
      return `<div class="srow" style="opacity:${off ? 0.35 : 1}"><span><span class="dot" style="background:${c}"></span>${n}</span><div class="bar"><div style="width:${off ? 0 : pct}%;background:${c}"></div><s style="left:${stp}%"></s></div><em>${st}</em></div>`;
    }).join("");
    const v = $("#verdict"), ms = (x) => x < 10 ? x.toFixed(1) : Math.round(x);
    const by = f.by.map((b) => b.n).join(" + ") || "no sensor";
    if (A.ok) { v.className = "verdict ok"; v.innerHTML = `<b>Stops in time</b><span class="muted">Detected at ${ms(f.D)} m by ${by}. Needs ${ms(A.stop)} m to stop (${A.a} m/s² braking), ${ms(A.margin)} m to spare.</span>`; }
    else { v.className = "verdict bad"; v.innerHTML = `<b>Impact at ${Math.round(A.vImpact)} km/h</b><span class="muted">Detected at ${ms(f.D)} m by ${by}, but stopping needs ${ms(A.stop)} m on this surface. Try lower speed, other sensors or better weather.</span>`; }
  }
  function reset() { S.d = S.sc.d0; S.v = S.w.speed / 3.6; S.phase = "idle"; S.detAt = null; S.travelled = 0; S.tDet = 0; S.impactV = 0; }
  $("#drive").addEventListener("click", () => { reset(); S.phase = "driving"; });
  $("#reset").addEventListener("click", reset);
  S.reset = reset; S.update = update;
  load(SCENARIOS[0]);
})();

(function sceneLoop() {
  const c = $("#scene"); let run = false, last = 0, t = 0;
  const parts = Array.from({ length: 500 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));
  function step(dt) {
    if (S.phase === "idle" || S.phase === "stopped" || S.phase === "impact") return;
    const D = S.f.D, lat = 0.5;
    if (S.phase === "driving" && S.d <= D && S.d > 0.05) { S.phase = "detected"; S.detAt = S.d; S.tDet = 0; }
    if (S.phase === "detected") { S.tDet += dt; if (S.tDet >= lat) S.phase = "braking"; }
    if (S.phase === "braking") S.v = Math.max(0, S.v - S.A.a * dt);
    const dd = S.v * dt; S.d -= dd; S.travelled += dd;
    const stopGap = S.sc.road === "parking" ? 0.25 : 1.2;
    if (S.d <= stopGap && S.v > 0.05) { S.phase = "impact"; S.impactV = S.v * 3.6; S.d = stopGap; }
    else if (S.v <= 0.01 && (S.phase === "braking")) S.phase = "stopped";
  }
  function drawTarget(x, k, px, py, sc) {
    const t = TARGETS[k];
    x.save(); x.translate(px, py);
    if (k === "car" || k === "truck") {
      x.fillStyle = "#c9d3de"; x.beginPath(); x.roundRect(-t.w / 2 * sc, -t.l * sc, t.w * sc, t.l * sc, 4); x.fill();
      x.fillStyle = "#ff4d5e"; x.fillRect(-t.w / 2 * sc, -3, 5, 3); x.fillRect(t.w / 2 * sc - 5, -3, 5, 3);
      x.fillStyle = "#3a4656"; x.fillRect(-t.w / 2 * sc + 3, -t.l * sc * 0.75, t.w * sc - 6, t.l * sc * 0.2);
    } else if (k === "deer") {
      x.fillStyle = "#b88452"; x.beginPath(); x.ellipse(0, -t.l * sc / 2, t.w * sc * 0.6, t.l * sc / 2, 0, 0, TAU); x.fill();
      x.beginPath(); x.arc(0, -t.l * sc - 4, 5, 0, TAU); x.fill();
    } else if (k === "bike" || k === "cyclist") {
      x.strokeStyle = "#e9eef4"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -t.l * sc); x.stroke();
      x.fillStyle = k === "cyclist" ? "#ff4d5e" : "#f5c84c"; x.beginPath(); x.arc(0, -t.l * sc * 0.55, Math.max(4, t.w * sc * 0.5), 0, TAU); x.fill();
    } else {
      const r = Math.max(4, t.w * sc * 0.6); x.fillStyle = k === "child" ? "#f5c84c" : "#e9eef4";
      x.beginPath(); x.arc(0, -r, r, 0, TAU); x.fill();
      const sw = Math.sin(t * 0 + performance.now() / 160) * r * 0.8; x.strokeStyle = x.fillStyle; x.lineWidth = 2;
      x.beginPath(); x.moveTo(-sw, 2); x.lineTo(sw, -2); x.stroke();
    }
    x.restore();
  }
  function frame(ts) {
    if (!run) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; t += dt;
    step(dt);
    const { x, w, h } = fit(c), sc = S.sc, view = sc.view || Math.max(60, sc.d0 * 1.08);
    const egoY = h * 0.86, ppm = (h * 0.8) / view, cx = w / 2;
    const laneW = sc.road === "parking" ? 2.6 : 3.6, lanes = sc.road === "highway" ? 3 : sc.road === "parking" ? 1 : 2;
    const roadW = lanes * laneW * Math.max(ppm, 7);
    const lateral = Math.max(ppm, 7); // keep road readable when the view is long
    // background
    const bg = { highway: "#0f1620", urban: "#121820", rural: "#0e1a12", tunnel: "#16120c", parking: "#15181d" }[sc.road];
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (sc.road === "rural") { x.fillStyle = "#13261a"; for (let i = 0; i < 26; i++) { const yy = ((i * 61 + S.travelled * ppm) % (h + 40)) - 20; x.beginPath(); x.arc(i % 2 ? cx - roadW / 2 - 22 : cx + roadW / 2 + 22, yy, 12, 0, TAU); x.fill(); } }
    if (sc.road === "urban") { x.fillStyle = "#1b222c"; x.fillRect(0, 0, cx - roadW / 2 - 18, h); x.fillRect(cx + roadW / 2 + 18, 0, w, h); }
    if (sc.road === "tunnel") { x.fillStyle = "#2a2116"; x.fillRect(0, 0, cx - roadW / 2 - 8, h); x.fillRect(cx + roadW / 2 + 8, 0, w, h);
      for (let i = 0; i < 16; i++) { const yy = ((i * 70 + S.travelled * ppm) % (h + 70)) - 35; x.fillStyle = "rgba(255,170,60,0.75)"; x.fillRect(cx - roadW / 2 - 6, yy, 4, 18); x.fillRect(cx + roadW / 2 + 2, yy, 4, 18); } }
    // road surface
    x.fillStyle = sc.road === "parking" ? "#20242b" : "#0b0f14"; x.fillRect(cx - roadW / 2, 0, roadW, h);
    if (S.w.rain > 0 || S.w.snow > 0) { x.fillStyle = S.w.snow > 0 ? "rgba(220,230,240,0.08)" : "rgba(59,156,255,0.05)"; x.fillRect(cx - roadW / 2, 0, roadW, h); }
    x.strokeStyle = "rgba(230,236,242,0.5)"; x.lineWidth = 2; x.setLineDash([16, 18]); x.lineDashOffset = -S.travelled * ppm;
    for (let i = 1; i < lanes; i++) { const lx = cx - roadW / 2 + i * roadW / lanes; x.beginPath(); x.moveTo(lx, 0); x.lineTo(lx, h); x.stroke(); }
    x.setLineDash([]); x.strokeStyle = "rgba(230,236,242,0.7)";
    x.beginPath(); x.moveTo(cx - roadW / 2, 0); x.lineTo(cx - roadW / 2, h); x.moveTo(cx + roadW / 2, 0); x.lineTo(cx + roadW / 2, h); x.stroke();
    // distance grid
    x.fillStyle = COL.ink2; x.font = "12px Inter, sans-serif";
    const stepM = view > 120 ? 50 : view > 40 ? 20 : 2;
    for (let m = stepM; m < view; m += stepM) { const yy = egoY - m * ppm; x.fillStyle = "rgba(154,167,181,0.18)"; x.fillRect(0, yy, cx - roadW / 2 - 4, 1); x.fillStyle = COL.ink2; x.fillText(`${m} m`, 6, yy - 4); }
    // target + occluder
    const egoLane = cx + (lanes > 1 ? roadW / lanes * (lanes === 3 ? 0 : -0.5) : 0);
    const ty = egoY - S.d * ppm, tk = S.w.target;
    let tx = egoLane;
    if (S.w.occluded) {
      const parkX = cx + roadW / 2 + 1 * lateral; const prog = Math.max(0, Math.min(1, (S.w.emerge * 1.6 - S.d) / (S.w.emerge * 0.8)));
      tx = parkX - prog * (parkX - egoLane) * 0.9;
      x.fillStyle = "#56606e"; x.beginPath(); x.roundRect(parkX - 1.0 * lateral, ty - 1.5 * lateral * 3, 1.9 * lateral, 4.5 * lateral, 4); x.fill();
    }
    drawTarget(x, tk, tx, ty, Math.max(ppm, 6));
    // sensor cones
    const shown = SENSORS.filter(([k]) => S.on.has(k));
    if (S.cones) for (const [k, , col] of shown) {
      let z = S.r[k]; if (k === "lidar" && sc.lidarBlind) z = 0;
      const rad = Math.min(z, view * 1.05) * ppm, fov = { cam: 0.45, lidar: 0.9, radar: 0.26, us: 1.2 }[k];
      if (rad < 2) continue;
      const g = x.createRadialGradient(egoLane, egoY, 0, egoLane, egoY, rad); g.addColorStop(0, col + "30"); g.addColorStop(1, col + "08");
      x.fillStyle = g; x.beginPath(); x.moveTo(egoLane, egoY); x.arc(egoLane, egoY, rad, -Math.PI / 2 - fov, -Math.PI / 2 + fov); x.closePath(); x.fill();
      x.strokeStyle = col; x.lineWidth = 1.5; x.setLineDash([5, 5]); x.beginPath(); x.arc(egoLane, egoY, rad, -Math.PI / 2 - fov, -Math.PI / 2 + fov); x.stroke(); x.setLineDash([]);
      if (k === "radar" && !reduced) { const p = (t * 0.9) % 1; x.strokeStyle = `rgba(59,156,255,${0.7 * (1 - p)})`; x.lineWidth = 2.5; x.beginPath(); x.arc(egoLane, egoY, rad * p, -Math.PI / 2 - fov, -Math.PI / 2 + fov); x.stroke(); }
      if (k === "lidar" && !reduced) { const a0 = -Math.PI / 2 + Math.sin(t * 3) * fov; x.strokeStyle = "rgba(255,122,61,0.6)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(egoLane, egoY); x.lineTo(egoLane + Math.cos(a0) * rad, egoY + Math.sin(a0) * rad); x.stroke(); }
    }
    // detection markers on target
    let mk = 0;
    for (const [k, , col] of shown) { let z = S.r[k]; if (k === "lidar" && sc.lidarBlind) z = 0;
      if (S.d <= z && z > 0.5) { x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.arc(tx, ty - 6, 12 + mk * 5, 0, TAU); x.stroke(); mk++; } }
    // ego vehicle
    x.fillStyle = "#e9eef4"; x.beginPath(); x.roundRect(egoLane - 0.95 * lateral, egoY, 1.9 * lateral, 4.5 * lateral, 6); x.fill();
    x.fillStyle = "#3b9cff"; x.fillRect(egoLane - 0.5 * lateral, egoY - 2, lateral, 3);
    if (S.phase === "braking" || S.phase === "stopped") { x.fillStyle = "#ff4d5e"; x.fillRect(egoLane - 0.95 * lateral, egoY + 4.5 * lateral - 4, 8, 4); x.fillRect(egoLane + 0.95 * lateral - 8, egoY + 4.5 * lateral - 4, 8, 4); }
    // weather + light overlays
    if (S.fx) {
      const V = S.r.V;
      if (V < 9000) { const g = x.createLinearGradient(0, egoY, 0, 0); for (let i = 0; i <= 6; i++) { const m = (view * i / 6); g.addColorStop(i / 6, `rgba(200,210,220,${Math.min(0.92, 1 - Math.exp(-3 * m / V))})`); } x.fillStyle = g; x.fillRect(0, 0, w, egoY); }
      if (S.w.light === "night" || S.w.light === "dusk") {
        x.save(); x.fillStyle = S.w.light === "night" ? "rgba(2,4,10,0.72)" : "rgba(10,10,30,0.35)"; x.beginPath(); x.rect(0, 0, w, h);
        const hb = TARGETS[tk].night * ppm; x.moveTo(egoLane, egoY); x.arc(egoLane, egoY, hb, -Math.PI / 2 + 0.28, -Math.PI / 2 - 0.28, true); x.closePath(); x.fill("evenodd"); x.restore();
      }
      if (S.w.glare) { const g = x.createRadialGradient(cx, -h * 0.05, 0, cx, -h * 0.05, h * 0.9); g.addColorStop(0, "rgba(255,240,200,0.95)"); g.addColorStop(0.35, "rgba(255,200,120,0.45)"); g.addColorStop(1, "rgba(255,200,120,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      if (S.w.rain > 0) { x.strokeStyle = "rgba(170,195,220,0.35)"; x.lineWidth = 1; const n = Math.min(parts.length, Math.round(S.w.rain * 5));
        for (let i = 0; i < n; i++) { const p = parts[i], y = ((p.y + t * 1.6 * p.s) % 1) * h, xx = p.x * w; x.beginPath(); x.moveTo(xx, y); x.lineTo(xx - 2, y + 10 * p.s); x.stroke(); } }
      if (S.w.snow > 0) { x.fillStyle = "rgba(240,245,255,0.8)"; const n = Math.min(parts.length, Math.round(S.w.snow * 40));
        for (let i = 0; i < n; i++) { const p = parts[i], y = ((p.y + t * 0.18 * p.s) % 1) * h, xx = (p.x + Math.sin(t + i) * 0.01) * w; x.beginPath(); x.arc(xx, y, 1.2 * p.s, 0, TAU); x.fill(); } }
    }
    // HUD
    x.fillStyle = "rgba(10,14,19,0.78)"; x.beginPath(); x.roundRect(8, 8, Math.min(w - 16, 300), 54, 10); x.fill();
    x.fillStyle = COL.ink; x.font = "600 14px Inter, sans-serif";
    const st = { idle: "Ready · press Drive", driving: "Driving…", detected: "Hazard detected · reacting", braking: "Emergency braking", stopped: "Stopped safely", impact: `Collision at ${Math.round(S.impactV)} km/h` }[S.phase];
    x.fillStyle = S.phase === "impact" ? COL.bad : S.phase === "stopped" ? COL.ok : COL.ink; x.fillText(st, 18, 30);
    x.fillStyle = COL.ink2; x.font = "13px Inter, sans-serif";
    x.fillText(`${Math.round(S.v * 3.6)} km/h · gap ${S.d < 10 ? S.d.toFixed(1) : Math.round(S.d)} m${S.detAt ? ` · seen at ${S.detAt < 10 ? S.detAt.toFixed(1) : Math.round(S.detAt)} m` : ""}`, 18, 50);
    requestAnimationFrame(frame);
  }
  onVisible(c, (v) => { if (v && !run) { run = true; last = performance.now(); requestAnimationFrame(frame); } else if (!v) run = false; });
})();

/* ======================= radar AI lab ======================= */
(function lab() {
  const R = window.RadarLab, D = window.RADAR_MODELS;
  if (!R || !D) return;
  const models = { std: R.loadModel(D.models.standard), rob: R.loadModel(D.models.robust) };
  const L = { cls: "pedestrian", fx: new Set(), sensor: "A", seed: 11, t: 0, paused: false, g: R.RNG(5), spg: [] };
  chips($("#labObj"), R.CLASSES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]), false, (s) => { L.cls = [...s][0]; newObj(); }, ["pedestrian"]);
  chips($("#labFx"), [["rain", "Rain"], ["interf", "Interference"], ["urban", "Multipath + phase noise"]], true, (s) => { L.fx = s; }, []);
  chips($("#labSensor"), [["A", "Reference"], ["C", "High-res"], ["E", "Low-cost"]], false, (s) => { L.sensor = [...s][0]; newObj(); }, ["A"]);
  function dom() {
    const base = { A: R.DOMAINS.A_clear, C: R.DOMAINS.C_hires, E: { snr: 16, rr: 0.4, vr: 0.5, win: "hamming" } }[L.sensor];
    const d = Object.assign({}, base);
    if (L.fx.has("rain")) { d.rain = 30; d.att = 5; }
    if (L.fx.has("interf")) { d.ip = 0.8; d.idb = 12; }
    if (L.fx.has("urban")) { d.mp = 0.6; d.pn = 0.25; d.snr = Math.min(d.snr, 16); }
    return d;
  }
  function newObj() { L.seed = (Math.random() * 1e9) | 0; L.obj = R.makeObject(L.cls, dom(), L.seed); L.spg = []; }
  $("#labNew").addEventListener("click", newObj);
  $("#labPause").addEventListener("click", (e) => { L.paused = !L.paused; e.target.textContent = L.paused ? "Resume" : "Pause"; });
  $("#labAcc").textContent = `Measured on the unseen rain domain during export: standard ${(D.accuracy.standard.rain_acc * 100).toFixed(1)} %, weather-randomised ${(D.accuracy.robust.rain_acc * 100).toFixed(1)} %. Both were trained only on clear, high-res, interference and urban domains.`;
  const rdc = $("#rdc"), rx = rdc.getContext("2d"), img = rx.createImageData(32, 32);
  const sp = $("#spg"), sx = sp.getContext("2d"), simg = sx.createImageData(96, 32);
  const MAG = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 253, 191]];
  const mag = (v) => { const p = Math.max(0, Math.min(1, v)) * 7, i = Math.floor(p), f = p - i, a = MAG[i], b = MAG[Math.min(7, i + 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  function bars(el, p, truth) {
    el.innerHTML = R.CLASSES.map((c, i) => `<div class="prow"><span>${c}</span><div class="bar"><div style="width:${(p[i] * 100).toFixed(0)}%;background:${c === truth ? COL.ok : "#5b6b7d"}"></div></div><em>${(p[i] * 100).toFixed(0)}%</em></div>`).join("");
  }
  function tick() {
    if (L.paused || !L.visible) return;
    const d = dom(); if (!L.obj) newObj();
    L.t += 5;
    const raw = R.render(L.obj, d, L.g, L.t), x = R.normalize(raw);
    // range-Doppler image (row 0 = far range at top)
    let lo = Infinity, hi = -Infinity; for (const v of raw) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const sorted = Float32Array.from(raw).sort(), med = sorted[512];
    for (let n = 0; n < 32; n++) for (let m = 0; m < 32; m++) { const [r, g, b] = mag((raw[n * 32 + m] - med) / (hi - med)), o = ((31 - n) * 32 + m) * 4; img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255; }
    rx.putImageData(img, 0, 0);
    // spectrogram column: Doppler power summed over range
    const col = new Float32Array(32); for (let m = 0; m < 32; m++) { let s = 0; for (let n = 0; n < 32; n++) s += Math.pow(10, raw[n * 32 + m] / 10); col[m] = 10 * Math.log10(s); }
    L.spg.push(col); if (L.spg.length > 96) L.spg.shift();
    let cmax = -Infinity, cmin = Infinity; L.spg.forEach((c) => c.forEach((v) => { cmax = Math.max(cmax, v); cmin = Math.min(cmin, v); }));
    simg.data.fill(0); for (let i = 3; i < simg.data.length; i += 4) simg.data[i] = 255;
    const off = 96 - L.spg.length;
    L.spg.forEach((c, j) => { for (let m = 0; m < 32; m++) { const [r, g, b] = mag((c[m] - cmin - (cmax - cmin) * 0.35) / ((cmax - cmin) * 0.65)), o = ((31 - m) * 96 + off + j) * 4; simg.data[o] = r; simg.data[o + 1] = g; simg.data[o + 2] = b; } });
    sx.putImageData(simg, 0, 0);
    // both networks
    const ps = R.softmax(R.infer(models.std, x)), pr = R.softmax(R.infer(models.rob, x));
    const show = (el, p, out) => { const i = p.indexOf(Math.max(...p)); out.textContent = `${R.CLASSES[i]} · ${(p[i] * 100).toFixed(0)}%`; out.className = "pred " + (R.CLASSES[i] === L.cls ? "ok" : "bad"); bars(el, p, L.cls); };
    show($("#probStd"), ps, $("#pStd")); show($("#probRob"), pr, $("#pRob"));
    $("#labInfo").textContent = `true class: ${L.cls}`;
  }
  onVisible($("#lab"), (v) => { L.visible = v; });
  setInterval(tick, reduced ? 1200 : 380);
})();

/* ======================= CFAR lab ======================= */
(function cfar() {
  const c = $("#cfarc"), NB = 256, T = [[60, 15], [66, 12], [122, 9], [205, 20]];
  const C = { method: "CA", g: 2, n: 12, p: 4, i: 0, anim: true, sig: null };
  chips($("#cfMethod"), [["CA", "CA-CFAR"], ["GO", "GO-CFAR"], ["OS", "OS-CFAR"]], false, (s) => { C.method = [...s][0]; draw(); }, ["CA"]);
  const bind = (id, o, k, f) => $(id).addEventListener("input", (e) => { C[k] = +e.target.value; $(o).textContent = f(C[k]); draw(); });
  bind("#cfG", "#oG", "g", (v) => v); bind("#cfT", "#oT", "n", (v) => v); bind("#cfP", "#oP", "p", (v) => `1e-${v}`); bind("#cfI", "#oI", "i", (v) => v ? `+${v} dB` : "none");
  $("#oG").textContent = C.g; $("#oT").textContent = C.n; $("#oP").textContent = "1e-4"; $("#oI").textContent = "none";
  function gen() {
    const s = new Float64Array(NB), floor = (b) => (b >= 170 ? 12 : 0) + (C.i && b >= 90 && b < 150 ? C.i : 0);
    for (let b = 0; b < NB; b++) { let u = 0; while (!u) u = Math.random(); s[b] = Math.pow(10, floor(b) / 10) * -Math.log(u); }
    for (const [b, snr] of T) { const p = Math.pow(10, (snr + floor(b)) / 10); s[b] += p; s[b - 1] += p * 0.2; s[b + 1] += p * 0.2; }
    C.sig = s;
  }
  function osAlpha(N, k, pfa) { // Pfa = prod_{i=0}^{k-1} (N-i)/(N-i+a)
    let lo = 0, hi = 1e4; for (let it = 0; it < 80; it++) { const a = (lo + hi) / 2; let p = 1; for (let i = 0; i < k; i++) p *= (N - i) / (N - i + a); p > pfa ? lo = a : hi = a; } return (lo + hi) / 2;
  }
  function draw() {
    if (!C.sig) gen();
    const { x, w, h } = fit(c), s = C.sig, pfa = Math.pow(10, -C.p), N = 2 * C.n, g = C.g;
    const th = new Float64Array(NB).fill(NaN), det = [];
    const alphaCA = N * (Math.pow(pfa, -1 / N) - 1), k = Math.max(1, Math.round(0.75 * N)), aOS = osAlpha(N, k, pfa);
    const aGO = C.n * (Math.pow(pfa / 2, -1 / C.n) - 1);
    for (let b = g + C.n; b < NB - g - C.n; b++) {
      const L = [], Rr = []; for (let j = 1; j <= C.n; j++) { L.push(s[b - g - j]); Rr.push(s[b + g + j]); }
      let thr;
      if (C.method === "CA") thr = alphaCA * (L.reduce((a, v) => a + v, 0) + Rr.reduce((a, v) => a + v, 0)) / N;
      else if (C.method === "GO") thr = aGO * Math.max(L.reduce((a, v) => a + v, 0), Rr.reduce((a, v) => a + v, 0)) / C.n;
      else { const all = L.concat(Rr).sort((a, v) => a - v); thr = aOS * all[k - 1]; }
      th[b] = thr; if (s[b] > thr) det.push(b);
    }
    const isT = (b) => T.some(([t]) => Math.abs(t - b) <= 1);
    const hits = T.filter(([t]) => det.some((b) => Math.abs(b - t) <= 1)).length, fa = det.filter((b) => !isT(b)).length;
    $("#kH").textContent = hits; $("#kM").textContent = T.length - hits; $("#kF").textContent = fa;
    const db = (v) => 10 * Math.log10(v + 1e-9), Y = (v) => h - 18 - (db(v) + 10) / 50 * (h - 30), X = (b) => 8 + b / (NB - 1) * (w - 16);
    x.clearRect(0, 0, w, h);
    x.fillStyle = "rgba(255,122,61,0.07)"; x.fillRect(X(170), 0, X(255) - X(170), h - 18);
    if (C.i) { x.fillStyle = "rgba(180,140,255,0.08)"; x.fillRect(X(90), 0, X(150) - X(90), h - 18); }
    x.fillStyle = COL.ink2; x.font = "11px Inter, sans-serif"; x.fillText("clutter edge", X(172), 14); if (C.i) x.fillText("interference", X(92), 14);
    x.strokeStyle = "#5b6b7d"; x.lineWidth = 1.2; x.beginPath(); for (let b = 0; b < NB; b++) b ? x.lineTo(X(b), Y(s[b])) : x.moveTo(X(b), Y(s[b])); x.stroke();
    x.strokeStyle = COL.cam; x.lineWidth = 2; x.beginPath(); let st = false; for (let b = 0; b < NB; b++) { if (isNaN(th[b])) { st = false; continue; } st ? x.lineTo(X(b), Y(th[b])) : x.moveTo(X(b), Y(th[b])); st = true; } x.stroke();
    for (const [t] of T) { x.fillStyle = COL.ink; x.beginPath(); x.moveTo(X(t), h - 4); x.lineTo(X(t) - 5, h - 13); x.lineTo(X(t) + 5, h - 13); x.fill(); }
    for (const b of det) { x.fillStyle = isT(b) ? COL.ok : COL.bad; x.beginPath(); x.arc(X(b), Y(s[b]), 4.5, 0, TAU); x.fill(); }
  }
  $("#cfNew").addEventListener("click", () => { gen(); draw(); });
  $("#cfAnim").addEventListener("click", (e) => { C.anim = !C.anim; e.target.textContent = `Animate: ${C.anim ? "on" : "off"}`; });
  let vis = false; onVisible(c, (v) => { vis = v; if (v) draw(); });
  setInterval(() => { if (vis && C.anim && !reduced) { gen(); draw(); } }, 900);
  new ResizeObserver(() => draw()).observe(c);
})();

/* ======================= results ======================= */
(function results() {
  const Rz = window.RADAR_RESULTS; if (!Rz) return;
  const M = [["erm", "Standard (ERM)", "#8aa0b8"], ["gdu", "Gated Domain Units", "#b48cff"], ["erm+rand", "ERM + weather rand.", "#2fd28a"], ["gdu+rand", "GDU + weather rand.", "#f5c84c"]];
  const el = $("#rbars");
  el.innerHTML = Rz.domains.map((d) => `<div class="rg"><h3>${d.name.replace("_", " · ")} <span>${d.desc}</span></h3>${M.map(([k, l, c]) => {
    const r = Rz.models[k][d.name];
    return `<div class="rb" data-m="${k}" data-d="${d.name}" role="button" tabindex="0"><span>${l}</span><div class="bar"><div style="width:0%;background:${c}" data-w="${r.mean}"></div></div><em>${r.mean.toFixed(1)} ± ${r.std.toFixed(1)}</em></div>`;
  }).join("")}</div>`).join("");
  onVisible(el, (v) => { if (v) el.querySelectorAll(".bar div").forEach((b) => b.style.width = b.dataset.w + "%"); });
  function cm(m, d) {
    const r = Rz.models[m][d], C = r.confusion, lab = M.find((q) => q[0] === m)[1];
    $("#cmTitle").textContent = `${lab} on unseen ${d}`; $("#cmSub").textContent = `Row = true class, column = predicted (% of row, ${r.n} seeds pooled). Accuracy ${r.mean.toFixed(1)} %.`;
    let html = `<div class="h"></div>${Rz.classes.map((c) => `<div class="h">${c}</div>`).join("")}`;
    C.forEach((row, i) => { const s = row.reduce((a, v) => a + v, 0);
      html += `<div class="h" style="text-align:left">${Rz.classes[i]}</div>` + row.map((v, j) => { const p = v / s; const bg = i === j ? `rgba(47,210,138,${0.15 + 0.75 * p})` : `rgba(255,77,94,${p * 0.9})`;
        return `<div style="background:${bg};color:${p > 0.5 ? "#0a0e13" : "#e9eef4"}">${(p * 100).toFixed(0)}</div>`; }).join(""); });
    $("#cm").innerHTML = html;
    el.querySelectorAll(".rb").forEach((b) => b.style.outline = (b.dataset.m === m && b.dataset.d === d) ? "1px solid #3b9cff" : "none");
  }
  el.addEventListener("click", (e) => { const b = e.target.closest(".rb"); if (b) cm(b.dataset.m, b.dataset.d); });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter") { const b = e.target.closest(".rb"); if (b) cm(b.dataset.m, b.dataset.d); } });
  cm("erm", "B_rain");
})();

/* ======================= physics chart ======================= */
(function physics() {
  const c = $("#phc"), P = { w: "rain", t: "pedestrian", hx: null };
  const NOTES = { rain: "Rain: radar loses ~11 dB/km at 25 mm/h, LiDAR ~35 dB/km. The camera loses contrast and gets drops on the lens.",
    fog: "Fog: droplets of a few micrometres scatter light very strongly, so LiDAR and camera collapse together. At 77 GHz fog is almost transparent.",
    snow: "Snow: flakes scatter light even more than rain does. Radar sees wet snow roughly like rain of the same water content.",
    night: "Night: LiDAR and radar bring their own illumination. The camera is limited by headlight reach, worst for dark clothes." };
  chips($("#phW"), [["rain", "Rain"], ["fog", "Fog"], ["snow", "Snow"], ["night", "Night (+rain)"]], false, (s) => { P.w = [...s][0]; draw(); }, ["rain"]);
  chips($("#phT"), [["pedestrian", "Pedestrian"], ["car", "Car"], ["cyclist", "Cyclist"], ["deer", "Deer"]], false, (s) => { P.t = [...s][0]; draw(); }, ["pedestrian"]);
  $("#phLegend").innerHTML = SENSORS.map(([, n, col]) => `<span><span class="dot" style="background:${col}"></span>${n}</span>`).join("");
  const AX = { rain: { lab: "rain rate (mm/h)", xs: (u) => u * 100, fmt: (v) => `${Math.round(v)} mm/h` },
    fog: { lab: "visibility (log scale)", xs: (u) => 100 - u * 100, fmt: (v) => { const V = fogVis(v); return V >= 1000 ? `${(V / 1000).toFixed(1)} km` : `${Math.round(V)} m`; } },
    snow: { lab: "snowfall, water equivalent (mm/h)", xs: (u) => u * 20, fmt: (v) => `${v.toFixed(1)} mm/h` },
    night: { lab: "rain rate at night (mm/h)", xs: (u) => u * 100, fmt: (v) => `${Math.round(v)} mm/h` } };
  function wAt(v) {
    const w = { rain: 0, fog: 100, snow: 0, interf: 0, light: "day", glare: false, occluded: false, mitig: false, emerge: 14 };
    if (P.w === "rain") w.rain = v; if (P.w === "fog") w.fog = v; if (P.w === "snow") w.snow = v; if (P.w === "night") { w.rain = v; w.light = "night"; }
    return w;
  }
  function draw() {
    const { x, w, h } = fit(c), l = 44, b = 34, tp = 12, rp = 12, ax = AX[P.w];
    const ymax = Math.max(...["cam", "lidar", "radar"].map((k) => TARGETS[P.t][k])) * 1.08;
    const X = (u) => l + u * (w - l - rp), Y = (z) => h - b - z / ymax * (h - b - tp);
    x.clearRect(0, 0, w, h); x.font = "12px Inter, sans-serif";
    for (let z = 0; z <= ymax; z += ymax > 200 ? 100 : 50) { x.strokeStyle = "#1c2633"; x.beginPath(); x.moveTo(l, Y(z)); x.lineTo(w - rp, Y(z)); x.stroke(); x.fillStyle = COL.ink2; x.fillText(`${z} m`, 4, Y(z) + 4); }
    x.fillStyle = COL.ink2;
    [0, 1].forEach((u) => { const t = ax.fmt(ax.xs(u)); x.textAlign = u === 0 ? "left" : "right"; x.fillText(t, X(u), h - b + 16); });
    x.textAlign = "center"; x.fillText(ax.lab, X(0.5), h - b + 16); x.textAlign = "left";
    for (const [k, n, col] of SENSORS) {
      x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath();
      for (let i = 0; i <= 120; i++) { const u = i / 120, z = ranges(wAt(ax.xs(u)), P.t)[k]; i ? x.lineTo(X(u), Y(z)) : x.moveTo(X(u), Y(z)); }
      x.stroke();
    }
    if (P.hx != null) {
      const u = Math.max(0, Math.min(1, (P.hx - l) / (w - l - rp))), v = ax.xs(u), r = ranges(wAt(v), P.t);
      x.strokeStyle = "#5b6b7d"; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(u), tp); x.lineTo(X(u), h - b); x.stroke(); x.setLineDash([]);
      const lines = [ax.fmt(v), ...SENSORS.map(([k, n]) => `${n}: ${r[k] < 10 ? r[k].toFixed(1) : Math.round(r[k])} m`)];
      const bx = Math.min(X(u) + 10, w - 150); x.fillStyle = "rgba(17,24,33,0.95)"; x.beginPath(); x.roundRect(bx, tp + 4, 140, 18 * lines.length + 8, 8); x.fill();
      lines.forEach((t, i) => { x.fillStyle = i ? SENSORS[i - 1][2] : COL.ink; x.fillText(t, bx + 10, tp + 22 + i * 18); });
      SENSORS.forEach(([k, , col]) => { x.fillStyle = col; x.beginPath(); x.arc(X(u), Y(r[k]), 4, 0, TAU); x.fill(); });
    }
    $("#phNote").textContent = NOTES[P.w];
  }
  const mv = (e) => { const r = c.getBoundingClientRect(); P.hx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; draw(); };
  c.addEventListener("pointermove", mv); c.addEventListener("pointerleave", () => { P.hx = null; draw(); });
  new ResizeObserver(draw).observe(c);
})();

/* ======================= nav + repo link ======================= */
(function nav() {
  const links = [...document.querySelectorAll("nav .links a")];
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { links.forEach((l) => l.classList.toggle("on", l.getAttribute("href") === "#" + e.target.id)); } }), { rootMargin: "-45% 0px -50% 0px" });
    links.forEach((a) => io.observe($(a.getAttribute("href"))));
  }
  if (location.hostname.endsWith("github.io")) {
    const user = location.hostname.split(".")[0], repo = location.pathname.split("/").filter(Boolean)[0] || "";
    $("#repoLink").href = `https://github.com/${user}/${repo}`;
  } else $("#repoLink").href = "https://github.com/search?q=radar-dg-gdu&type=repositories";
})();
}
