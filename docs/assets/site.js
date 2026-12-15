/* site.js: hero, scenario simulator + AEB, radar AI lab, CFAR lab, results, physics. */
{
const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;
{ const arc = CanvasRenderingContext2D.prototype.arc; // never throw on a tiny negative radius from rounding
  CanvasRenderingContext2D.prototype.arc = function (x, y, r, a, b, ccw) { return arc.call(this, x, y, Math.max(0, r), a, b, ccw); }; }
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COL = { cam: "#e8d27a", lidar: "#ff7d5c", radar: "#4cc3ff", us: "#b99cff", ok: "#43d39a", bad: "#ff5d6c", ink: "#eef2f5", ink2: "#a9b6c3", line: "#34485a" };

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
  wire: { name: "Power line (thin cable)", cam: 150, lidar: 70, radar: 160, us: 5, night: 20, w: 40, l: 0.1 },
  kayak: { name: "Kayak", cam: 500, lidar: 200, radar: 350, us: 5, night: 60, w: 0.7, l: 4 },
  worker: { name: "Warehouse worker", cam: 60, lidar: 40, radar: 50, us: 5, night: 25, w: 0.6, l: 0.5 },
  stalled: { name: "Car stalled on the tracks", cam: 400, lidar: 250, radar: 450, us: 5, night: 180, w: 4.5, l: 1.9 },
};
const gRadar = (R) => R > 0 ? 1.132 * Math.pow(R, 0.7177) : 0;                       // ITU-R P.838-3, 77 GHz
const gRadarX = (R) => R > 0 ? 0.0101 * Math.pow(R, 1.276) : 0;                    // ITU-R P.838-3, 10 GHz (marine X-band)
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
  const gR = w.band === "x" ? gRadarX(w.rain) + gRadarX(w.snow) : gRadar(w.rain) + gRadar(w.snow * 1.0);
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
  const k = w.snow > 0.5 ? 2 : (w.rain > 0.5 ? 1 : 0), dec = w.decel || [8, 6, 3];
  const v = w.speed / 3.6, tl = w.latency || 0.5, a = dec[k];
  const stop = v * tl + v * v / (2 * a), ok = D >= stop;
  const db = D - v * tl, vi = db <= 0 ? v : Math.sqrt(Math.max(0, v * v - 2 * a * db));
  return { stop, ok, vImpact: ok ? 0 : vi * 3.6, a, margin: D - stop };
}

const MEDIA = (window.RADAR_MEDIA && window.RADAR_MEDIA.remote) || { scenarios: {} };
const S = { sc: null, w: {}, on: new Set(["cam", "lidar", "radar", "us"]), confirm: false, cones: true, fx: true,

  d: 0, v: 0, phase: "idle", detAt: null, detBy: [], tDet: 0, travelled: 0, impactV: 0 };

/* ======================= hero: the windshield ======================= */
// One orchestrated moment: rain builds up on the glass and blurs the road, the wiper
// clears it for a second, and the radar overlay stays sharp the whole time.
(function hero() {
  const c = $("#heroCanvas"), vid = $("#heroVideo");
  const scene = document.createElement("canvas"), small = document.createElement("canvas"), mask = document.createElement("canvas"), tmp = document.createElement("canvas");
  let run = true, t = 0, last = 0, useVideo = false, drops = [];
  const rv = window.RADAR_MEDIA && window.RADAR_MEDIA.remote.hero_video;
  if (rv) { const so = document.createElement("source"); so.src = rv; so.type = "video/mp4"; vid.appendChild(so); vid.load(); }
  vid.addEventListener("playing", () => { useVideo = true; });
  vid.play && vid.play().catch(() => {});
  function drawScene(x, w, h) {
    if (useVideo && vid.readyState >= 2) {
      const r = Math.max(w / vid.videoWidth, h / vid.videoHeight), vw = vid.videoWidth * r, vh = vid.videoHeight * r;
      x.drawImage(vid, (w - vw) / 2, (h - vh) / 2, vw, vh); return;
    }
    const vx = w * (w > 760 ? 0.72 : 0.62), vy = h * (w > 760 ? 0.46 : 0.26);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0e1822"); g.addColorStop(0.5, "#22303e"); g.addColorStop(1, "#141b23");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) { // street lamps (sodium)
      const p = i / 28, side = i % 2 ? 1 : -1, d = 1 - p, px = vx + side * (w * 0.62) * d * d + side * 6, py = vy - h * 0.34 * d * d - 4;
      const r = 2 + 26 * d * d; const lg = x.createRadialGradient(px, py, 0, px, py, r * 3);
      lg.addColorStop(0, "rgba(255,190,90,0.95)"); lg.addColorStop(0.25, "rgba(240,162,59,0.35)"); lg.addColorStop(1, "rgba(240,162,59,0)");
      x.fillStyle = lg; x.beginPath(); x.arc(px, py, r * 3, 0, TAU); x.fill();
    }
    x.fillStyle = "#11171e"; x.beginPath(); x.moveTo(vx - 6, vy); x.lineTo(vx + 6, vy); x.lineTo(w * 1.2, h); x.lineTo(-w * 0.2, h); x.fill();
    const rg = x.createLinearGradient(0, vy, 0, h); rg.addColorStop(0, "rgba(240,162,59,0.05)"); rg.addColorStop(1, "rgba(240,162,59,0.16)"); x.fillStyle = rg; x.fill();
    x.strokeStyle = "rgba(235,240,245,0.6)";
    for (let k = 0; k < 12; k++) { const p = ((k / 12 + t * 0.09) % 1), p2 = Math.min(1, p + 0.03);
      x.lineWidth = 1 + 6 * p; x.beginPath(); x.moveTo(vx, vy + (h - vy) * p * p); x.lineTo(vx, vy + (h - vy) * p2 * p2); x.stroke(); }
    // tail lights of a car ahead and a pedestrian silhouette
    const cy = vy + (h - vy) * 0.05, cx = vx + w * 0.035;
    x.fillStyle = "#0b1016"; x.fillRect(cx - 26, cy - 22, 52, 22);
    for (const dx of [-22, 16]) { const lg = x.createRadialGradient(cx + dx + 3, cy - 10, 0, cx + dx + 3, cy - 10, 26); lg.addColorStop(0, "rgba(255,70,70,0.95)"); lg.addColorStop(1, "rgba(255,70,70,0)"); x.fillStyle = lg; x.beginPath(); x.arc(cx + dx + 3, cy - 10, 26, 0, TAU); x.fill(); }
    const px = vx - w * 0.07, py = vy + (h - vy) * 0.2;
    x.fillStyle = "#0a0e13"; x.beginPath(); x.arc(px, py - 52, 7, 0, TAU); x.fill(); x.fillRect(px - 7, py - 45, 14, 30);
    x.strokeStyle = "#0a0e13"; x.lineWidth = 5; const sw = Math.sin(t * 4) * 7; x.beginPath(); x.moveTo(px, py - 16); x.lineTo(px - sw, py); x.moveTo(px, py - 16); x.lineTo(px + sw, py); x.stroke();
    S.heroTargets = [{ x: cx, y: cy - 11, w: 66, h: 34, label: "car", d: 74 }, { x: px, y: py - 30, w: 30, h: 66, label: "pedestrian", d: 41 }];
  }
  function frame(ts) {
    if (!run) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; t += reduced ? 0 : dt;
    const { x, w, h } = fit(c);
    for (const k of [scene, mask, tmp]) { if (k.width !== Math.round(w)) { k.width = Math.round(w); k.height = Math.round(h); } }
    small.width = Math.max(1, Math.round(w / 10)); small.height = Math.max(1, Math.round(h / 10));
    const sx = scene.getContext("2d"); drawScene(sx, w, h);
    // blurred copy: down- and up-sample (cheap blur)
    const smx = small.getContext("2d"); smx.imageSmoothingEnabled = true; smx.drawImage(scene, 0, 0, small.width, small.height);
    x.imageSmoothingEnabled = true; x.drawImage(small, 0, 0, w, h);
    // wiper: pivot bottom centre-left, sweeps every 3.4 s
    const per = 3.4, ph = (t % per) / per, swing = ph < 0.42 ? Math.sin(Math.PI * ph / 0.42) : 0;
    const piv = { x: w * 0.36, y: h * 1.04 }, L = Math.hypot(w, h) * 0.78, ang = Math.PI * (1.03 + 0.9 * swing);
    // mask: cleared glass fades back to wet
    const mx = mask.getContext("2d");
    mx.globalCompositeOperation = "destination-out"; mx.fillStyle = `rgba(0,0,0,${reduced ? 0 : 0.012})`; mx.fillRect(0, 0, w, h);
    mx.globalCompositeOperation = "source-over";
    if (swing > 0.01 || reduced) { mx.fillStyle = "#000"; mx.beginPath(); mx.moveTo(piv.x, piv.y);
      const a0 = reduced ? Math.PI : ang - 0.06, a1 = reduced ? Math.PI * 2 : ang + 0.06;
      mx.arc(piv.x, piv.y, L, a0, a1); mx.closePath(); mx.fill(); }
    // sharp scene through the mask
    const tx = tmp.getContext("2d"); tx.globalCompositeOperation = "source-over"; tx.clearRect(0, 0, w, h); tx.drawImage(scene, 0, 0, w, h);
    tx.globalCompositeOperation = "destination-in"; tx.drawImage(mask, 0, 0, w, h); x.drawImage(tmp, 0, 0, w, h);
    // drops: spawn, get wiped
    if (!reduced) for (let i = 0; i < 6; i++) drops.push({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 3.5 });
    if (drops.length > 1400) drops.splice(0, drops.length - 1400);
    if (swing > 0.01) drops = drops.filter((p) => { const a = Math.atan2(p.y - piv.y, p.x - piv.x); const aa = a < 0 ? a + 2 * Math.PI : a; return !(Math.abs(aa - ang) < 0.07 && Math.hypot(p.x - piv.x, p.y - piv.y) < L); });
    for (const p of drops) { x.fillStyle = "rgba(220,235,250,0.16)"; x.beginPath(); x.arc(p.x, p.y, p.r, 0, TAU); x.fill(); x.fillStyle = "rgba(255,255,255,0.38)"; x.beginPath(); x.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.32, 0, TAU); x.fill(); }
    // wiper blade
    if (swing > 0.01) { x.strokeStyle = "#06090c"; x.lineCap = "round"; x.lineWidth = 9; x.beginPath(); x.moveTo(piv.x, piv.y); x.lineTo(piv.x + Math.cos(ang) * L, piv.y + Math.sin(ang) * L); x.stroke(); }
    // radar overlay: always sharp
    if (!useVideo && S.heroTargets) {
      x.font = "600 13px Archivo, system-ui, sans-serif";
      for (const o of S.heroTargets) { x.strokeStyle = "#4cc3ff"; x.lineWidth = 2; x.strokeRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h);
        x.fillStyle = "rgba(20,30,40,0.85)"; const lab = `${o.label}  ${o.d} m`, tw = x.measureText(lab).width + 12; x.fillRect(o.x - o.w / 2, o.y - o.h / 2 - 22, tw, 20);
        x.fillStyle = "#4cc3ff"; x.fillText(lab, o.x - o.w / 2 + 6, o.y - o.h / 2 - 8); }
    }
    requestAnimationFrame(frame);
  }
  onVisible($("#top"), (v) => { if (v && !run) { run = true; requestAnimationFrame(frame); } else if (!v) run = false; });
  requestAnimationFrame(frame);
  // narration
  const a = $("#narr"), b = $("#listen");
  a.addEventListener("loadedmetadata", () => { b.style.display = "inline-flex"; b.textContent = `Listen to the intro (${Math.round(a.duration)} s)`; });
  b.addEventListener("click", () => { if (a.paused) { a.play().catch(() => {}); b.textContent = "Pause the intro"; } else { a.pause(); b.textContent = "Listen to the intro"; } });
  const cap = $("#caption"), W = (window.RADAR_MEDIA && window.RADAR_MEDIA.captions) || [];
  a.addEventListener("ended", () => { b.textContent = "Listen again"; cap.textContent = ""; });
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
  { id: "drone-wire", world: "air", title: "Drone in fog", sub: "Power line ahead", road: "air", target: "wire", speed: 54, rain: 0, fog: 26, snow: 0, interf: 0, light: "day", d0: 130,
    vehicle: "drone", decel: [6, 5, 4], latency: 0.3,
    lesson: "Thin cables are a classic drone killer: the camera loses them in fog and LiDAR gets only a few points off a 2 cm wire. A radar sees the long cable as a strong line reflector.", grad: ["#4c5660", "#1d2329"] },
  { id: "harbour", world: "sea", title: "Harbour at night", sub: "Kayak in a ferry's path", road: "sea", target: "kayak", speed: 22, rain: 12, fog: 80, snow: 0, interf: 0, light: "night", band: "x", d0: 320, view: 340,
    vehicle: "ship", decel: [0.35, 0.35, 0.35], latency: 2,
    lesson: "A ship needs hundreds of metres to stop, so detection range decides everything. Marine radars use the 9 GHz X-band, where rain barely attenuates at all.", grad: ["#13283a", "#060d14"] },
  { id: "warehouse", world: "indoor", title: "Dusty warehouse", sub: "Worker steps into a robot's aisle", road: "indoor", target: "worker", speed: 8, rain: 0, fog: 30, snow: 0, interf: 0, light: "tunnel", d0: 16, view: 20,
    vehicle: "robot", decel: [1.5, 1.5, 1.5], latency: 0.2,
    lesson: "Dust is fog for light: LiDAR safety scanners and cameras lose range, while radar and ultrasonic barely care. Mobile robots mix all of them.", grad: ["#3d3524", "#15120b"] },
  { id: "rail", world: "rail", title: "Level crossing, snow", sub: "Car stalled on the tracks", road: "rail", target: "stalled", speed: 100, rain: 0, fog: 55, snow: 4, interf: 0, light: "dusk", d0: 470, view: 500,
    vehicle: "train", decel: [1.0, 0.9, 0.7], latency: 1,
    lesson: "A train needs ~500 m to stop from 100 km/h in snow, beyond what any onboard sensor sees. That is why crossings get their own radar that warns the train early.", grad: ["#38424d", "#12171c"] },
];
const WORLDS = [["all", "All"], ["road", "Roads"], ["air", "Air"], ["sea", "Sea"], ["indoor", "Indoors"], ["rail", "Rail"]];
const SENSORS = [["cam", "Camera", COL.cam], ["lidar", "LiDAR", COL.lidar], ["radar", "Radar", COL.radar], ["us", "Ultrasonic", COL.us]];


(function scenarios() {
  const gal = $("#gallery");
  chips($("#worlds"), WORLDS, false, (st) => { const k = [...st][0];
    gal.querySelectorAll(".sc").forEach((b) => { const sc = SCENARIOS.find((q) => q.id === b.dataset.id); b.style.display = (k === "all" || (sc.world || "road") === k) ? "" : "none"; }); }, ["all"]);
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
    S.w = { speed: s.speed, rain: s.rain, fog: s.fog, snow: s.snow, interf: s.interf, light: s.light, glare: !!s.glare, occluded: !!s.occluded, mitig: false, target: s.target, emerge: 14, band: s.band || "77", decel: s.decel, latency: s.latency };
    for (const [k, [i, o, f]] of Object.entries(sl)) { $(i).value = S.w[k]; $(o).textContent = f(S.w[k]); }
    tsel.value = s.target; lightChips.set([s.light]);
    const on = ["cam", "lidar", "radar", "us", ...(s.glare ? ["glare"] : []), ...(s.occluded ? ["occluded"] : [])];
    tog.set(on); S.on = new Set(["cam", "lidar", "radar", "us"]); S.confirm = false;
    $("#scTitle").textContent = s.title; $("#scLesson").textContent = s.lesson;
    gal.querySelectorAll(".sc").forEach((b) => b.classList.toggle("on", b.dataset.id === s.id));
    const sc = $("#scene"); sc.classList.remove("swap"); void sc.offsetWidth; sc.classList.add("swap");
    $("#drive").disabled = false; $("#drive").textContent = "Run";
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
    if (A.ok) { v.className = "verdict ok"; v.innerHTML = `<b>${S.sc.vehicle === "drone" ? "Stops in the air in time" : "Stops in time"}</b><span class="muted">Detected at ${ms(f.D)} m by ${by}. Needs ${ms(A.stop)} m to stop (${A.a} m/s² braking), ${ms(A.margin)} m to spare.</span>`; }
    else { v.className = "verdict bad"; v.innerHTML = `<b>Impact at ${Math.round(A.vImpact)} km/h</b><span class="muted">Detected at ${ms(f.D)} m by ${by}, but stopping needs ${ms(A.stop)} m at ${A.a} m/s². Try lower speed, other sensors or better weather.</span>`; }
  }
  function reset() { S.d = S.sc.d0; S.v = S.w.speed / 3.6; S.phase = "idle"; S.detAt = null; S.travelled = 0; S.tDet = 0; S.impactV = 0; }
  $("#drive").addEventListener("click", () => { reset(); S.phase = "driving"; const b = $("#drive"); b.disabled = true; b.textContent = "Running"; });
  $("#reset").addEventListener("click", reset);
  S.reset = reset; S.update = update;
  load(SCENARIOS[0]);
})();

(function sceneLoop() {
  const c = $("#scene"); let run = false, last = 0, t = 0;
  const parts = Array.from({ length: 500 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));
  function step(dt) {
    if (S.phase === "idle" || S.phase === "stopped" || S.phase === "impact") return;
    const D = S.f.D, lat = S.w.latency || 0.5;
    if (S.phase === "driving" && S.d <= D && S.d > 0.05) { S.phase = "detected"; S.detAt = S.d; S.tDet = 0; }
    if (S.phase === "detected") { S.tDet += dt; if (S.tDet >= lat) S.phase = "braking"; }
    if (S.phase === "braking") S.v = Math.max(0, S.v - S.A.a * dt);
    const dd = S.v * dt; S.d -= dd; S.travelled += dd;
    const stopGap = S.sc.road === "parking" ? 0.25 : S.sc.vehicle === "robot" ? 0.4 : 1.2;
    if (S.d <= stopGap && S.v > 0.05) { S.phase = "impact"; S.impactV = S.v * 3.6; S.d = stopGap; finish(); }
    else if (S.v <= 0.01 && (S.phase === "braking")) { S.phase = "stopped"; finish(); }
  }
  function finish() {
    const v = $("#verdict"); v.classList.remove("reveal"); void v.offsetWidth; v.classList.add("reveal");
    const b = $("#drive"); b.disabled = false; b.textContent = "Run again";
  }
  function drawTarget(x, k, px, py, sc) {
    const t = TARGETS[k];
    x.save(); x.translate(px, py);
    if (k === "car" || k === "truck") {
      x.fillStyle = "#c9d3de"; x.beginPath(); x.roundRect(-t.w / 2 * sc, -t.l * sc, t.w * sc, t.l * sc, 4); x.fill();
      x.fillStyle = "#ff4d5e"; x.fillRect(-t.w / 2 * sc, -3, 5, 3); x.fillRect(t.w / 2 * sc - 5, -3, 5, 3);
      x.fillStyle = "#3a4656"; x.fillRect(-t.w / 2 * sc + 3, -t.l * sc * 0.75, t.w * sc - 6, t.l * sc * 0.2);
    } else if (k === "wire") {
      x.strokeStyle = "#1a1e22"; x.lineWidth = 2; for (const dy of [0, -6]) { x.beginPath(); x.moveTo(-2000, dy); x.quadraticCurveTo(0, dy + 8, 2000, dy); x.stroke(); }
      x.fillStyle = "#1a1e22"; x.fillRect(-150, -26, 6, 30); x.fillRect(144, -26, 6, 30);
    } else if (k === "kayak") {
      x.fillStyle = "#f0a23b"; x.beginPath(); x.ellipse(0, -t.l * sc / 2, Math.max(3, t.w * sc / 2), t.l * sc / 2, 0, 0, TAU); x.fill();
      x.fillStyle = "#e9eef4"; x.beginPath(); x.arc(0, -t.l * sc / 2, 3, 0, TAU); x.fill();
    } else if (k === "stalled") {
      x.fillStyle = "#c9d3de"; x.beginPath(); x.roundRect(-t.w / 2 * sc, -t.l * sc, t.w * sc, t.l * sc, 4); x.fill();
      x.fillStyle = "#3a4656"; x.fillRect(-t.w * sc * 0.25, -t.l * sc + 3, t.w * sc * 0.5, t.l * sc - 6);
    } else if (k === "deer") {
      x.fillStyle = "#b88452"; x.beginPath(); x.ellipse(0, -t.l * sc / 2, t.w * sc * 0.6, t.l * sc / 2, 0, 0, TAU); x.fill();
      x.beginPath(); x.arc(0, -t.l * sc - 4, 5, 0, TAU); x.fill();
    } else if (k === "bike" || k === "cyclist") {
      x.strokeStyle = "#e9eef4"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -t.l * sc); x.stroke();
      x.fillStyle = k === "cyclist" ? "#ff4d5e" : "#f5c84c"; x.beginPath(); x.arc(0, -t.l * sc * 0.55, Math.max(4, t.w * sc * 0.5), 0, TAU); x.fill();
    } else {
      const r = Math.max(4, t.w * sc * 0.6); x.fillStyle = k === "child" ? "#f5c84c" : k === "worker" ? "#f0a23b" : "#e9eef4";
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
    const world = sc.world || "road";
    if (world === "road") {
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
    } else {
      const off = S.travelled * ppm;
      if (world === "air") {
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#3a4652"); g.addColorStop(1, "#22303b"); x.fillStyle = g; x.fillRect(0, 0, w, h);
        x.fillStyle = "rgba(90,120,80,0.25)"; for (let i = 0; i < 18; i++) { const yy = ((i * 97 + off * 0.6) % (h + 120)) - 60; x.fillRect((i * 137) % w - 40, yy, 160, 70); }
      } else if (world === "sea") {
        x.fillStyle = "#0c2233"; x.fillRect(0, 0, w, h); x.strokeStyle = "rgba(120,170,210,0.18)"; x.lineWidth = 1.5;
        for (let i = 0; i < 40; i++) { const yy = ((i * 37 + off) % (h + 40)) - 20, xx = (i * 173) % w; x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + 14, yy - 5, xx + 28, yy); x.stroke(); }
      } else if (world === "indoor") {
        x.fillStyle = "#2b2a26"; x.fillRect(0, 0, w, h); const aisle = 3.2 * lateral;
        x.fillStyle = "#3f3b33"; for (let i = 0; i < 30; i++) { const yy = ((i * 54 + off) % (h + 54)) - 54; x.fillRect(cx - aisle / 2 - 60, yy, 52, 46); x.fillRect(cx + aisle / 2 + 8, yy, 52, 46); }
        x.strokeStyle = "rgba(240,162,59,0.8)"; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - aisle / 2, 0); x.lineTo(cx - aisle / 2, h); x.moveTo(cx + aisle / 2, 0); x.lineTo(cx + aisle / 2, h); x.stroke();
      } else if (world === "rail") {
        x.fillStyle = "#24282b"; x.fillRect(0, 0, w, h); x.fillStyle = "#3a3530"; x.fillRect(cx - 2.2 * lateral, 0, 4.4 * lateral, h);
        x.fillStyle = "#4b4136"; for (let i = 0; i < 60; i++) { const yy = ((i * 18 + off) % (h + 18)) - 18; x.fillRect(cx - 1.8 * lateral, yy, 3.6 * lateral, 5); }
        x.strokeStyle = "#a9b1b8"; x.lineWidth = 3; for (const dx of [-0.75, 0.75]) { x.beginPath(); x.moveTo(cx + dx * lateral, 0); x.lineTo(cx + dx * lateral, h); x.stroke(); }
      }
      if (S.w.snow > 0) { x.fillStyle = "rgba(230,236,242,0.12)"; x.fillRect(0, 0, w, h); }
    }
    // distance grid
    x.fillStyle = COL.ink2; x.font = "12px Archivo, system-ui, sans-serif";
    const stepM = view > 120 ? 50 : view > 40 ? 20 : 2;
    for (let m = stepM; m < view; m += stepM) { const yy = egoY - m * ppm; x.fillStyle = "rgba(154,167,181,0.18)"; x.fillRect(0, yy, world === "road" ? cx - roadW / 2 - 4 : w, 1); x.fillStyle = COL.ink2; x.fillText(`${m} m`, 6, yy - 4); }
    // target + occluder
    const egoLane = world !== "road" ? cx : cx + (lanes > 1 ? roadW / lanes * (lanes === 3 ? 0 : -0.5) : 0);
    const ty = egoY - S.d * ppm, tk = S.w.target;
    let tx = egoLane;
    if (S.w.occluded) {
      const parkX = cx + roadW / 2 + 1 * lateral; const prog = Math.max(0, Math.min(1, (S.w.emerge * 1.6 - S.d) / (S.w.emerge * 0.8)));
      tx = parkX - prog * (parkX - egoLane) * 0.9;
      x.fillStyle = "#56606e"; x.beginPath(); x.roundRect(parkX - 1.0 * lateral, ty - 1.5 * lateral * 3, 1.9 * lateral, 4.5 * lateral, 4); x.fill();
    }
    if (world === "rail") { x.fillStyle = "#30363c"; x.fillRect(0, ty - 4.5 * lateral * 0.5 - 2.5 * lateral, w, 5 * lateral);
      const blink = Math.floor(t * 2) % 2; x.fillStyle = blink ? "#ff5d6c" : "#5a2328"; x.beginPath(); x.arc(cx - 3 * lateral, ty - 3.6 * lateral, 6, 0, TAU); x.arc(cx + 3 * lateral, ty + 1.2 * lateral, 6, 0, TAU); x.fill(); }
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
    const veh = sc.vehicle || "car", braking = S.phase === "braking" || S.phase === "stopped";
    if (veh === "drone") {
      x.strokeStyle = "#e9eef4"; x.lineWidth = 3; const r0 = 1.1 * lateral, yc = egoY + r0;
      x.beginPath(); x.moveTo(egoLane - r0, yc - r0); x.lineTo(egoLane + r0, yc + r0); x.moveTo(egoLane + r0, yc - r0); x.lineTo(egoLane - r0, yc + r0); x.stroke();
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.strokeStyle = "rgba(233,238,244,0.7)"; x.lineWidth = 1.5; x.beginPath(); x.arc(egoLane + dx * r0, yc + dy * r0, 0.55 * lateral, 0, TAU); x.stroke(); }
    } else if (veh === "ship") {
      x.fillStyle = "#e9eef4"; x.beginPath(); x.moveTo(egoLane, egoY - 0.5 * lateral); x.lineTo(egoLane + 1.6 * lateral, egoY + 2 * lateral); x.lineTo(egoLane + 1.6 * lateral, egoY + 9 * lateral); x.lineTo(egoLane - 1.6 * lateral, egoY + 9 * lateral); x.lineTo(egoLane - 1.6 * lateral, egoY + 2 * lateral); x.closePath(); x.fill();
    } else if (veh === "robot") {
      x.fillStyle = "#e9eef4"; x.beginPath(); x.roundRect(egoLane - 0.7 * lateral, egoY, 1.4 * lateral, 1.4 * lateral, 4); x.fill();
      x.fillStyle = "#8a6a3a"; x.fillRect(egoLane - 0.55 * lateral, egoY + 0.15 * lateral, 1.1 * lateral, 1.1 * lateral);
    } else if (veh === "train") {
      x.fillStyle = "#c8d0d8"; x.beginPath(); x.roundRect(egoLane - 1.5 * lateral, egoY, 3 * lateral, 40 * lateral, 10); x.fill();
      x.fillStyle = "#f5e6a8"; x.fillRect(egoLane - 0.4 * lateral, egoY - 2, 0.8 * lateral, 4);
    } else {
      x.fillStyle = "#e9eef4"; x.beginPath(); x.roundRect(egoLane - 0.95 * lateral, egoY, 1.9 * lateral, 4.5 * lateral, 6); x.fill();
      x.fillStyle = "#4cc3ff"; x.fillRect(egoLane - 0.5 * lateral, egoY - 2, lateral, 3);
      if (braking) { x.fillStyle = "#ff5d6c"; x.fillRect(egoLane - 0.95 * lateral, egoY + 4.5 * lateral - 4, 8, 4); x.fillRect(egoLane + 0.95 * lateral - 8, egoY + 4.5 * lateral - 4, 8, 4); }
    }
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
    x.fillStyle = COL.ink; x.font = "600 14px Archivo, system-ui, sans-serif";
    const st = { idle: "Ready. Press Drive", driving: "Driving…", detected: "Hazard detected, reacting", braking: "Emergency braking", stopped: sc.vehicle === "drone" ? "Holding position safely" : "Stopped safely", impact: `Collision at ${Math.round(S.impactV)} km/h` }[S.phase];
    x.fillStyle = S.phase === "impact" ? COL.bad : S.phase === "stopped" ? COL.ok : COL.ink; x.fillText(st, 18, 30);
    x.fillStyle = COL.ink2; x.font = "13px Archivo, system-ui, sans-serif";
    x.fillText(`${sc.vehicle === "ship" ? Math.round(S.v * 1.944) + " kn" : Math.round(S.v * 3.6) + " km/h"}, gap ${S.d < 10 ? S.d.toFixed(1) : Math.round(S.d)} m${S.detAt ? `, seen at ${S.detAt < 10 ? S.detAt.toFixed(1) : Math.round(S.detAt)} m` : ""}`, 18, 50);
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
    const show = (el, p, out) => { const i = p.indexOf(Math.max(...p)); if (out.dataset.c !== R.CLASSES[i]) { out.dataset.c = R.CLASSES[i]; out.classList.remove("flip"); void out.offsetWidth; out.classList.add("flip"); } out.textContent = `${R.CLASSES[i]} ${(p[i] * 100).toFixed(0)}%`; out.className = "pred " + (R.CLASSES[i] === L.cls ? "ok" : "bad"); bars(el, p, L.cls); };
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
    x.fillStyle = COL.ink2; x.font = "11px Archivo, system-ui, sans-serif"; x.fillText("clutter edge", X(172), 14); if (C.i) x.fillText("interference", X(92), 14);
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
  el.innerHTML = Rz.domains.map((d) => `<div class="rg"><h3>${d.name.replace("_", " ")} <span>${d.desc}</span></h3>${M.map(([k, l, c]) => {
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
    x.clearRect(0, 0, w, h); x.font = "12px Archivo, system-ui, sans-serif";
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

/* ======================= vital signs from radar phase ======================= */
{
  const c = document.querySelector("#vit"); if (c) {
    const V = { b: 14, h: 72, f: 60 }; let t = 0, last = 0, run = false;
    const fmt = () => { document.querySelector("#oB").textContent = `${V.b} /min`; document.querySelector("#oH").textContent = `${V.h} bpm`; };
    document.querySelector("#vB").addEventListener("input", (e) => { V.b = +e.target.value; fmt(); });
    document.querySelector("#vH").addEventListener("input", (e) => { V.h = +e.target.value; fmt(); });
    const host = document.querySelector("#vF");
    host.innerHTML = [[24, "24 GHz"], [60, "60 GHz"], [77, "77 GHz"]].map(([k, l]) => `<button type="button" class="chip${k === 60 ? " on" : ""}" data-k="${k}">${l}</button>`).join("");
    host.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; V.f = +b.dataset.k; host.querySelectorAll(".chip").forEach((q) => q.classList.toggle("on", q === b)); });
    fmt();
    const disp = (tt) => 1.0 * Math.sin(2 * Math.PI * V.b / 60 * tt) + 0.1 * Math.sin(2 * Math.PI * V.h / 60 * tt); // mm
    function frame(ts) {
      if (!run) return;
      const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; t += dt;
      const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
      const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); const w = r.width, h = r.height;
      x.clearRect(0, 0, w, h); const lam = 300 / V.f, span = 10; // mm, seconds shown
      const rows = [["chest motion (mm)", (tt) => disp(tt), 1.3, "#e9eef4"], [`radar phase at ${V.f} GHz (rad)`, (tt) => 4 * Math.PI * disp(tt) / lam, 4 * Math.PI * 1.3 / lam, "#4cc3ff"]];
      rows.forEach(([lab, f, amp, col], i) => {
        const y0 = h * (0.27 + i * 0.47), hh = h * 0.18;
        x.strokeStyle = "#2c3a48"; x.beginPath(); x.moveTo(10, y0); x.lineTo(w - 10, y0); x.stroke();
        x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
        for (let px = 0; px <= w - 20; px += 2) { const tt = t - span + px / (w - 20) * span, v = f(tt) / amp; px ? x.lineTo(10 + px, y0 - v * hh) : x.moveTo(10, y0 - v * hh); }
        x.stroke(); x.fillStyle = "#a9b6c3"; x.font = "12px Archivo, system-ui, sans-serif"; x.fillText(`${lab}   peak ${(amp).toFixed(1)}`, 12, y0 - hh - 8);
      });
      requestAnimationFrame(frame);
    }
    new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && !run) { run = true; requestAnimationFrame(frame); } else if (!e.isIntersecting) run = false; })).observe(c);
  }
}
