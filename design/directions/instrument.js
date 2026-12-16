// Direction board for "Instrument". All numbers come from physics.js, timeline.js, results.js and
// research/sources.json. Canvas drawings are top views to scale; rain dots are illustrative.
import { SCENARIOS, linkBudget, gRadar } from "../../docs/assets/js/physics.js";
import { planScenario } from "../../docs/assets/scenes/physics/timeline.js";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

const $ = (s) => document.querySelector(s);
const css = getComputedStyle(document.documentElement);
const C = Object.fromEntries(["ground", "s1", "s2", "raised", "line", "ink1", "ink2", "ink3", "radar", "lidar", "camera", "robust", "standard", "ok", "bad"].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
const SC = { camera: C.camera, lidar: C.lidar, radar: C.radar };
const NAME = { camera: "Camera", lidar: "LiDAR", radar: "Radar" };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FONT = '"STR Sans", sans-serif';
const r0 = (n) => Math.round(n), r1 = (n) => n.toFixed(1);
const NB = " "; // narrow no-break space between number and unit

// deterministic pseudo-random numbers (mulberry32)
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function fit(canvas) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
}

// ---------- shared top-view painter: a road along x, metres → pixels
function paintRoad(g, w, h, o) {
  const { x0, x1, laneY, lanes = 2, laneW = 3.5 } = o; // x0..x1 metres visible
  const sx = (m) => o.padL + ((m - x0) / (x1 - x0)) * (w - o.padL - o.padR);
  const ppm = (w - o.padL - o.padR) / (x1 - x0);
  const roadH = lanes * laneW * ppm * o.yScale, top = laneY - roadH / 2;
  g.fillStyle = "rgb(30 40 51 / 0.85)"; g.fillRect(sx(x0), top, sx(x1) - sx(x0), roadH);
  g.strokeStyle = C.line; g.lineWidth = 1; g.strokeRect(sx(x0) + 0.5, top + 0.5, sx(x1) - sx(x0) - 1, roadH - 1);
  g.setLineDash([3 * ppm, 9 * ppm]); g.strokeStyle = "rgb(238 242 246 / 0.35)"; // 3 m dash, 9 m gap (typical; assumed)
  for (let i = 1; i < lanes; i++) { const y = top + (roadH * i) / lanes; g.beginPath(); g.moveTo(sx(x0), y); g.lineTo(sx(x1), y); g.stroke(); }
  g.setLineDash([]);
  return { sx, ppm, top, roadH };
}
function ruler(g, sx, x0, x1, y, step) {
  g.strokeStyle = C.ink3; g.fillStyle = C.ink3; g.lineWidth = 1; g.font = `500 11.5px ${FONT}`; g.textAlign = "center"; g.fontStretch = "condensed";
  g.beginPath(); g.moveTo(sx(x0), y + 0.5); g.lineTo(sx(x1), y + 0.5); g.stroke();
  for (let m = Math.ceil(x0 / step) * step; m <= x1 + 1e-6; m += step) {
    const x = Math.round(sx(m)) + 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6); g.stroke(); g.fillText(`${m}${NB}m`, x, y + 19);
  }
}
function vehicle(g, sx, ppm, xFront, y, len, wid, yScale, fill, ghost = false) {
  const L = len * ppm, W = wid * ppm * yScale;
  g.globalAlpha = ghost ? 0.35 : 1; g.fillStyle = fill; g.beginPath(); g.roundRect(sx(xFront) - L, y - W / 2, L, W, Math.min(3, W / 3)); g.fill(); g.globalAlpha = 1;
}
function rangeWall(g, x, top, bottom, color, label, align = "left") {
  g.strokeStyle = color; g.lineWidth = 1.5; g.setLineDash([]); g.beginPath(); g.moveTo(Math.round(x) + 0.5, top); g.lineTo(Math.round(x) + 0.5, bottom); g.stroke();
  g.fillStyle = color; g.font = `500 12.5px ${FONT}`; g.textAlign = align; g.fillText(label, x + (align === "left" ? 6 : -6), top + 12);
}
function rain(g, w, h, t, density, seed) {
  // illustrative streaks: count proportional to rain rate; not drop-accurate (see note)
  const n = Math.round(density), R = rng(seed); g.strokeStyle = "rgb(181 192 203 / 0.28)"; g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < n; i++) { const x0 = R() * w, y0 = R() * h, sp = 60 + R() * 60, y = (y0 + sp * t) % h; g.moveTo(x0, y); g.lineTo(x0 - 1.5, y + 7); }
  g.stroke();
}

// ---------- 1. hero: the opening at 25 mm/h, pedestrian 60 m ahead
function drawHero() {
  const cv = $("#heroCanvas"), { g, w, h } = fit(cv), RAIN = 25, PED = 60;
  const lb = linkBudget(RAIN), x1 = 150;
  g.clearRect(0, 0, w, h);
  const narrow = w < 600, laneY = narrow ? 92 : 70, o = { x0: -10, x1, laneY, padL: 24, padR: 24, yScale: narrow ? 3.2 : 1.6 };
  const { sx, ppm, top, roadH } = paintRoad(g, w, h, o);
  
  vehicle(g, sx, ppm, 0, laneY + roadH / 4, 4.5, 1.8, o.yScale, C.ink1);
  // pedestrian 60 m ahead, crossing
  g.fillStyle = C.ink1; g.beginPath(); g.arc(sx(PED), laneY - roadH / 4, Math.max(3, 0.5 * ppm * o.yScale), 0, Math.PI * 2); g.fill();
  g.font = `500 12.5px ${FONT}`; g.textAlign = "center"; g.fillText(`Pedestrian, ${PED}${NB}m`, sx(PED), top - 10);
  const items = [["camera", lb.camera], ["lidar", lb.lidar], ["radar", lb.radar]];
  // on phones the labels are stacked so close ranges never overlap
  items.forEach(([k, v], i) => rangeWall(g, sx(v), top + roadH + 6 + (narrow ? i * 17 : 0), top + roadH + (narrow ? 82 : 40), SC[k], `${NAME[k]} ${r0(v)}${NB}m`, narrow || v > x1 * 0.8 ? "right" : "left"));
  ruler(g, sx, 0, x1, top + roadH + (narrow ? 92 : 50), narrow ? 50 : 25);
  $("#heroNote").textContent = `Top view to scale. Rain ${RAIN}${NB}mm/h; detection ranges for a pedestrian from this project's first-order model (camera range illustrative).`;
}

// ---------- 2. scene stage: highway, heavy rain
const S = SCENARIOS.find((s) => s.id === "highway-rain");
const state = { t: 0, playing: false, speed: 1, rain: 40, hazard: 200, plan: null, last: 0 };
function replan() {
  state.plan = planScenario(S, { hazard: state.hazard, over: { rain: state.rain } });
  state.t = Math.min(state.t, state.plan.duration);
  $("#rainOut").textContent = `${state.rain}${NB}mm/h`; $("#hazOut").textContent = `${state.hazard}${NB}m`;
  const track = $("#track"); track.querySelectorAll(".marker").forEach((m) => m.remove());
  for (const e of state.plan.events) {
    const m = document.createElement("div"); m.className = "marker";
    m.style.left = `${(e.t / state.plan.duration) * 100}%`;
    m.style.background = e.sensor && e.id.endsWith("detect") ? SC[e.sensor] : e.id === "impact" ? C.bad : e.id === "stopped" ? C.ok : C.ink2;
    m.title = e.label;
    if (e.id.endsWith("detect") || e.id === "stopped" || e.id === "impact") { const sp = document.createElement("span"); sp.textContent = e.id === "stopped" ? "Stopped" : e.id === "impact" ? "Impact" : NAME[e.sensor]; m.append(sp); }
    track.append(m);
  }
  track.setAttribute("aria-valuemax", state.plan.duration.toFixed(2));
  const rg = $("#ranges"); rg.innerHTML = "";
  for (const k of ["camera", "lidar", "radar"]) {
    const v = state.plan.ranges[k];
    rg.insertAdjacentHTML("beforeend", `<div class="range-item"><span class="who"><span class="swatch" style="background:${SC[k]}"></span>${NAME[k]}</span><span class="readout">${r1(v)}<span class="unit">m</span></span></div>`);
  }
  render();
}
function render() {
  const p = state.plan, t = state.t;
  $("#time").textContent = `${t.toFixed(2)} s`;
  const f = (t / p.duration) * 100; $("#fill").style.width = `${f}%`; $("#handle").style.left = `${f}%`;
  $("#track").setAttribute("aria-valuenow", t.toFixed(2)); $("#track").setAttribute("aria-valuetext", `${t.toFixed(2)} seconds`);
  const past = p.events.filter((e) => e.t <= t + 1e-9);
  $("#sentence").textContent = past.length
    ? `At t${NB}=${NB}${past.at(-1).t.toFixed(2)}${NB}s: ${past.at(-1).label}. The car needs ${r0(p.stopDistance)}${NB}m to stop on a wet road at ${S.speed}${NB}km/h.`
    : `At ${S.speed}${NB}km/h in ${state.rain}${NB}mm/h of rain, a car has stopped ${state.hazard}${NB}m ahead. Press play.`;
  drawStage();
  drawMotion();
}
function drawStage() {
  const cv = $("#stageCanvas"), { g, w, h } = fit(cv), p = state.plan, t = state.t;
  g.clearRect(0, 0, w, h);
  const narrow = w < 600, x1 = state.hazard + 30, laneY = h * (narrow ? 0.42 : 0.46);
  const o = { x0: -10, x1, laneY, lanes: 2, padL: 20, padR: 20, yScale: narrow ? 2.6 : 1.8 };
  const { sx, ppm, top, roadH } = paintRoad(g, w, h, o);
  rain(g, w, h, t, ((w * h) / 2600) * (state.rain / 40), 11);
  const ex = p.x(t), lane = laneY + roadH / 4;
  vehicle(g, sx, ppm, state.hazard, lane, 4.5, 1.8, o.yScale, C.ink2);
  vehicle(g, sx, ppm, ex, lane, 4.5, 1.8, o.yScale, C.ink1);
  const keys = narrow ? ["radar"] : ["camera", "lidar", "radar"];
  keys.forEach((k, i) => { const v = p.ranges[k]; if (v > 0) rangeWall(g, sx(Math.min(ex + v, x1)), top - 30 - i * 16, top + roadH + 4, SC[k], `${NAME[k]} ${r0(v)}${NB}m`, ex + v > x1 - 40 ? "right" : "left"); });
  // stopping zone after the brakes engage
  const tb = p.events.find((e) => e.id === "brakes-on");
  if (tb && t >= tb.t) { g.fillStyle = "rgb(238 242 246 / 0.07)"; const xs = p.x(tb.t), xe = xs + (p.speed ** 2) / (2 * p.decel); g.fillRect(sx(xs), top, sx(Math.min(xe, x1)) - sx(xs), roadH); }
  ruler(g, sx, 0, x1, top + roadH + 18, narrow ? 50 : 25);
}

// ---------- timeline control
function tick(now) {
  if (!state.playing) return;
  const dt = Math.min(0.1, (now - state.last) / 1000); state.last = now;
  state.t += dt * state.speed;
  if (state.t >= state.plan.duration) { state.t = state.plan.duration; setPlaying(false); }
  render(); if (state.playing) requestAnimationFrame(tick);
}
function setPlaying(on) {
  state.playing = on; $("#play").setAttribute("aria-label", on ? "Pause the scene" : "Play the scene");
  $("#playIcon").setAttribute("d", on ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5.5v13l10.5-6.5z");
  if (on) { if (state.t >= state.plan.duration) state.t = 0; state.last = performance.now(); requestAnimationFrame(tick); }
}
function seekFrom(ev) { const r = $("#track").getBoundingClientRect(); state.t = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * state.plan.duration; render(); }
function wireStage() {
  $("#play").addEventListener("click", () => setPlaying(!state.playing));
  $("#speed").addEventListener("change", (e) => (state.speed = +e.target.value));
  $("#next").addEventListener("click", () => { const n = state.plan.events.find((e) => e.t > state.t + 1e-6); state.t = n ? n.t : state.plan.duration; render(); });
  const tr = $("#track");
  tr.addEventListener("pointerdown", (e) => { tr.setPointerCapture(e.pointerId); seekFrom(e); });
  tr.addEventListener("pointermove", (e) => { if (tr.hasPointerCapture(e.pointerId)) seekFrom(e); });
  tr.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 1 : 0.1, d = state.plan.duration;
    if (e.key === "ArrowRight") state.t = Math.min(d, state.t + step); else if (e.key === "ArrowLeft") state.t = Math.max(0, state.t - step);
    else if (e.key === "Home") state.t = 0; else if (e.key === "End") state.t = d; else if (e.key === " ") setPlaying(!state.playing); else return;
    e.preventDefault(); render();
  });
  $("#rain").addEventListener("input", (e) => { state.rain = +e.target.value; replan(); });
  $("#hazard").addEventListener("input", (e) => { state.hazard = +e.target.value; replan(); });
}

// ---------- 3. chart: ERM vs ERM + weather randomisation per held-out domain
function drawChart() {
  const R = globalThis.RADAR_RESULTS, doms = R.domains.map((d) => d.name), models = [["erm", "Standard", C.standard], ["erm+rand", "Physics-trained", C.robust]];
  const rain = R.models.erm.B_rain.mean, rainR = R.models["erm+rand"].B_rain.mean;
  $("#chartTitle").textContent = `On unseen rain, accuracy rose from ${r1(rain)}% to ${r1(rainR)}%`;
  const W = 1100, H = 360, padL = 48, padB = 54, padT = 16, y = (v) => padT + (1 - v / 100) * (H - padT - padB);
  const label = { A_clear: "Clear", B_rain: "Rain", C_hires: "High resolution", D_interf: "Interference", E_urban: "Urban" };
  let s = "";
  for (const v of [0, 25, 50, 75, 100]) s += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${C.line}" stroke-width="1"/><text x="${padL - 10}" y="${y(v) + 4}" text-anchor="end" font-size="13" font-stretch="condensed">${v}%</text>`;
  const gw = (W - padL) / doms.length, bw = Math.min(46, gw / 4);
  doms.forEach((d, i) => {
    const cx = padL + gw * (i + 0.5);
    models.forEach(([k, name, col], j) => {
      const m = R.models[k][d], x = cx + (j - 1) * (bw + 6) + 3;
      s += `<rect x="${x}" y="${y(m.mean)}" width="${bw}" height="${y(0) - y(m.mean)}" fill="${col}" rx="2"><title>${name}, ${label[d]}: ${m.mean} ± ${m.std}%</title></rect>`;
      s += `<line x1="${x + bw / 2}" x2="${x + bw / 2}" y1="${y(m.mean + m.std)}" y2="${y(m.mean - m.std)}" stroke="${C.ink1}" stroke-width="1.5"/>`;
      if (d === "B_rain") s += `<text x="${x + bw / 2}" y="${y(m.mean + m.std) - 8}" text-anchor="middle" font-size="15" font-stretch="condensed" fill="${C.ink1}">${r1(m.mean)}%</text>`;
    });
    s += `<text x="${cx}" y="${H - padB + 24}" text-anchor="middle" font-size="14">${label[d]}${d === "B_rain" ? " (unseen)" : ""}</text>`;
  });
  s += `<text x="${padL + 4}" y="${H - 8}" font-size="13" fill="${C.ink3}">Held-out domain. Grey: standard model. Violet: trained with physics-based rain.</text>`;
  const svg = $("#chart"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = s;
  $("#chartTable").innerHTML = `<tr><th>Held-out domain</th><th>Standard</th><th>Physics-trained</th></tr>` + doms.map((d) => `<tr><td>${label[d]}</td><td>${R.models.erm[d].mean} ± ${R.models.erm[d].std}%</td><td>${R.models["erm+rand"][d].mean} ± ${R.models["erm+rand"][d].std}%</td></tr>`).join("");
}

// ---------- 4. sources: popover and drawer from research/sources.json
async function drawSources() {
  const reg = await (await fetch("../../research/sources.json")).json(), byId = Object.fromEntries(reg.sources.map((s) => [s.id, s]));
  $("#gamma").textContent = gRadar(25).toFixed(2);
  const s = byId["itu-p838-3"];
  $("#pop").innerHTML = `<h4>${s.title}</h4><div class="meta">${s.authors.join(", ")}, ${s.year} · ${s.identifier}</div><div class="value">${s.quote_or_value}</div><span class="badge">Published</span><br><a href="${s.url}">Open the source</a>`;
  $("#citeBtn").addEventListener("click", (e) => { const open = e.currentTarget.getAttribute("aria-expanded") === "true"; e.currentTarget.setAttribute("aria-expanded", String(!open)); $("#pop").hidden = open; });
  const groups = [
    ["Physics", [["Radar rain attenuation, γ = k·R<sup>α</sup>", "itu-p838-3"], ["Radar fog attenuation", "itu-p840-9"], ["LiDAR rain anchor, 35 dB/km", "zhang-survey-2112"], ["LiDAR rain exponent 0.6", "goodin-2019"]]],
    ["Numbers", [["Detection ranges", "sim-link-budget"]]],
    ["Behaviour", [["Reaction 0.5 s, 6 m/s² on a wet road", "assumption-braking"]]],
    ["Visual", [["Rain streaks decorative, not drop-accurate", null]]],
  ];
  const kind = (id) => (id ? { published: "Published", simulated: "Simulated", assumed: "Assumed" }[byId[id]?.kind] || "Missing" : "Exaggerated");
  $("#drawerBody").innerHTML = groups.map(([g, items]) => `<section><h5>${g}</h5><ul>${items.map(([what, id]) => `<li><span>${what}</span><span class="k">${kind(id)}</span></li>`).join("")}</ul></section>`).join("");
}

// ---------- 5/6. readouts and palette
function drawReadouts() {
  const lb = linkBudget(25), R = globalThis.RADAR_RESULTS;
  const items = [[r1(lb.radar), "m", "Radar at 25 mm/h"], [r1(lb.lidar), "m", "LiDAR at 25 mm/h"], [gRadar(25).toFixed(2), "dB/km", "Rain loss, 77 GHz"], [r1(R.models["erm+rand"].B_rain.mean), "%", "Unseen rain, physics-trained"]];
  $("#readouts").innerHTML = items.map(([v, u, k]) => `<div><div class="readout">${v}<span class="unit">${u}</span></div><div class="small">${k}</div></div>`).join("");
}
function contrast(a, b) {
  const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}
function drawPalette() {
  const rows = [["Ground", "ground", "page"], ["Surface", "s1", "panels"], ["Raised", "raised", "popovers"], ["Line", "line", "hairlines"], ["Ink", "ink1", "text"], ["Ink, secondary", "ink2", "supporting text"], ["Ink, tertiary", "ink3", "notes"],
    ["Radar", "radar", "radar only"], ["LiDAR", "lidar", "LiDAR only"], ["Camera", "camera", "camera only"], ["Physics-trained", "robust", "the robust model"], ["Correct", "ok", "with a word"], ["Wrong", "bad", "with a word"]];
  $("#palette").innerHTML = rows.map(([n, k, use]) => {
    const isText = !["ground", "s1", "raised", "line"].includes(k), cr = isText ? `, ${contrast(C[k], C.raised).toFixed(1)}:1 on raised` : "";
    return `<div class="chip"><div class="fill" style="background:${C[k]}"></div><div class="info"><b>${n}</b>${C[k]} · ${use}${cr}</div></div>`;
  }).join("");
}

// ---------- 7. motion: a strip of the same timeline, looping
let motionStart = performance.now();
function drawMotion() {
  const cv = $("#motionCanvas"), { g, w, h } = fit(cv), p = state.plan;
  const loop = p.duration, t = reduced ? loop : ((performance.now() - motionStart) / 1000) % loop;
  g.clearRect(0, 0, w, h);
  const sx = (tt) => 12 + (tt / loop) * (w - 24);
  g.strokeStyle = C.line; g.beginPath(); g.moveTo(sx(0), h / 2 + 0.5); g.lineTo(sx(loop), h / 2 + 0.5); g.stroke();
  for (const e of p.events) { g.fillStyle = e.sensor && e.id.endsWith("detect") ? SC[e.sensor] : e.id === "stopped" ? C.ok : e.id === "impact" ? C.bad : C.ink2; g.fillRect(Math.round(sx(e.t)), h / 2 - 12, 2, 24); }
  // speed over time, drawn as a trace above the axis
  g.strokeStyle = C.ink1; g.lineWidth = 1.5; g.beginPath();
  for (let i = 0; i <= 200; i++) { const tt = (i / 200) * loop, yy = h / 2 - 14 - (p.speedAt(tt) / p.speed) * (h / 2 - 22); i ? g.lineTo(sx(tt), yy) : g.moveTo(sx(tt), yy); }
  g.stroke(); g.lineWidth = 1;
  g.fillStyle = C.ink1; g.beginPath(); g.arc(sx(t), h / 2 - 14 - (p.speedAt(t) / p.speed) * (h / 2 - 22), 5, 0, Math.PI * 2); g.fill();
  $("#motionText").textContent = `Speed over time, ${S.speed}${NB}km/h to 0. Ticks mark detections, braking and the stop. Scene time ${t.toFixed(2)}${NB}s of ${loop.toFixed(2)}${NB}s.`;
}
function motionLoop() { drawMotion(); if (!reduced) requestAnimationFrame(motionLoop); }

// ---------- scroll: Lenis smooth scrolling on desktop, synced with GSAP's ticker and ScrollTrigger.
// Off with reduced motion (native scroll) and on touch (Lenis keeps native touch scrolling by default).
function motion() {
  gsap.registerPlugin(ScrollTrigger);
  if (reduced) return;
  const lenis = new Lenis({ autoRaf: false, lerp: 0.12 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000)); gsap.ticker.lagSmoothing(0);
  // the one orchestrated moment: the result bars grow once when the chart is 60 % in view
  const bars = [...document.querySelectorAll("#chart rect")];
  gsap.from(bars, { attr: { y: (i, el) => +el.getAttribute("y") + +el.getAttribute("height"), height: 0 }, duration: 0.68, ease: "power3.out", stagger: 0.05,
    scrollTrigger: { trigger: "#chart", start: "top 60%", once: true } });
}

// ---------- start
document.fonts.ready.then(() => {
  drawHero(); drawChart(); drawReadouts(); drawPalette(); wireStage(); replan(); drawSources(); motionLoop(); motion();
  addEventListener("resize", () => { drawHero(); render(); });
  document.documentElement.dataset.ready = "1";
});
