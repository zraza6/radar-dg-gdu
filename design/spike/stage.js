// Engine spike page: one renderer, render on demand, a deterministic timeline, HTML labels.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = (s) => document.querySelector(s);
const NB = " ", NAME = { camera: "Camera", lidar: "LiDAR", radar: "Radar" }, COL = { camera: "#E9D27C", lidar: "#FF8A66", radar: "#56C2FF" };
const params = new URLSearchParams(location.search);
const phone = matchMedia("(max-width: 600px)").matches;
const canvas = $("#gl"), view = $("#view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: params.has("render") });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.5 : 2));
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 2000);
const sceneId = /^[a-z-]+$/.test(params.get("scene") || "") ? params.get("scene") : "highway-rain"; // strict: only a scene file name
const { create } = await import(`../../docs/assets/scenes/scenes/${sceneId}.js`);
const S = create({ budget: phone ? 25000 : 60000 });
document.title = `Engine spike — ${S.meta.title}`; $("#t").textContent = S.meta.title;
const controls = new OrbitControls(camera, canvas); controls.enabled = false; controls.maxPolarAngle = Math.PI * 0.48; controls.addEventListener("change", () => requestRender());

const state = { t: +(params.get("t") || 0), playing: false, speed: 1, view: params.get("view") || "chase", last: 0 };
let dirty = true;
const requestRender = () => { if (!dirty) { dirty = true; requestAnimationFrame(frame); } };

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
}
function placeCamera() {
  if (state.view === "orbit") { controls.enabled = true; return; }
  controls.enabled = false;
  const v = S.views(state.t)[state.view];
  camera.up.set(...(v.up || [0, 1, 0])); camera.fov = v.fov || (state.view === "driver" ? 52 : 48);
  camera.position.set(...v.pos); camera.lookAt(...v.look); camera.updateProjectionMatrix();
  controls.target.set(...v.look);
}
// HTML labels: projected each frame, hidden behind the camera or off screen
const labelEls = new Map();
function drawLabels() {
  const w = view.clientWidth, h = view.clientHeight, seen = new Set(), placed = [], lines = [];
  for (const l of S.labels(state.t)) {
    let el = labelEls.get(l.id);
    if (!el) { el = document.createElement("div"); el.className = "lbl"; if (l.sensor) el.style.color = COL[l.sensor]; $("#labels").append(el); labelEls.set(l.id, el); }
    const p = l.pos.clone().project(camera), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    el.style.display = on ? "block" : "none"; seen.add(l.id); if (!on) continue;
    el.textContent = l.text;
    const x = Math.round(((p.x + 1) / 2) * w), y = Math.round(((1 - p.y) / 2) * h), m = Math.max(16, 0.06 * Math.min(w, h));
    const bw = el.offsetWidth, bh = el.offsetHeight;
    const lx = Math.min(Math.max(m, x - bw / 2), w - m - bw); let ly = Math.min(Math.max(m + 52, y - bh - 6), h - m - bh); // keep clear of the view buttons
    const hits = (yy) => placed.some((r) => lx < r.x + r.w + 4 && lx + bw + 4 > r.x && yy < r.y + r.h + 4 && yy + bh + 4 > r.y);
    for (let k = 0; k < 6 && hits(ly); k++) ly -= bh + 6;
    placed.push({ x: lx, y: ly, w: bw, h: bh });
    if (y - (ly + bh) > 10) lines.push(`<line x1="${lx + bw / 2}" y1="${ly + bh}" x2="${x}" y2="${y}" stroke="${l.sensor ? COL[l.sensor] : "#B5C0CB"}" stroke-opacity="0.6" stroke-width="1"/><circle cx="${x}" cy="${y}" r="2.5" fill="${l.sensor ? COL[l.sensor] : "#EEF2F6"}"/>`);
    el.style.transform = `translate(${lx}px, ${ly}px)`;
  }
  for (const [id, el] of labelEls) if (!seen.has(id)) el.style.display = "none";
  $("#leaders").innerHTML = lines.join("");
}
function ui() {
  const p = S.plan, t = state.t, f = (t / p.duration) * 100;
  $("#time").textContent = `${t.toFixed(2)} s`; $("#fill").style.width = `${f}%`; $("#handle").style.left = `${f}%`;
  $("#track").setAttribute("aria-valuemax", p.duration.toFixed(2)); $("#track").setAttribute("aria-valuenow", t.toFixed(2));
  $("#sentence").textContent = S.sentence(t); $("#lidarNote").textContent = S.note(t);
}
function frame(now) {
  dirty = false;
  if (state.playing) {
    const dt = Math.min(0.1, (now - state.last) / 1000); state.last = now; state.t += dt * state.speed;
    if (state.t >= S.plan.duration) { state.t = S.plan.duration; setPlaying(false); }
  }
  placeCamera(); S.setTime(state.t, camera); S.setEgoVisible(state.view !== "driver"); renderer.render(S.scene, camera); drawLabels(); ui();
  if (state.playing) { dirty = true; requestAnimationFrame(frame); }
}
function setPlaying(on) {
  state.playing = on; $("#play").setAttribute("aria-label", on ? "Pause the scene" : "Play the scene");
  $("#playIcon").setAttribute("d", on ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5.5v13l10.5-6.5z");
  if (on) { if (state.t >= S.plan.duration) state.t = 0; state.last = performance.now(); dirty = false; requestRender(); }
}
function replan() {
  S.setParams(Object.fromEntries(S.meta.params.map((q) => [q.key, q.options ? $(`#p-${q.key}`).value : +$(`#p-${q.key}`).value])));
  state.t = Math.min(state.t, S.plan.duration);
  for (const q of S.meta.params) if (!q.options) $(`#o-${q.key}`).textContent = q.display ? q.display(S.params[q.key]) : `${S.params[q.key]}${NB}${q.unit}`;
  $("#track").querySelectorAll(".marker").forEach((m) => m.remove());
  let lastLabel = null;
  for (const e of S.plan.events) {
    const m = document.createElement("div"); m.className = "marker"; m.title = e.label; m.style.left = `${(e.t / S.plan.duration) * 100}%`;
    m.style.background = e.sensor && e.id.endsWith("detect") ? COL[e.sensor] : e.id === "stopped" ? "var(--ok)" : e.id === "impact" ? "var(--bad)" : "var(--ink2)";
    if (e.id.endsWith("detect") || e.id === "stopped" || e.id === "impact") {
      const text = e.id === "stopped" ? "Stopped" : e.id === "impact" ? "Impact" : NAME[e.sensor], pos = e.t / S.plan.duration;
      // events at (almost) the same moment share one label instead of overlapping
      if (lastLabel && pos - lastLabel.pos < 0.06) lastLabel.el.textContent += `, ${text}`;
      else { const sp = document.createElement("span"); sp.textContent = text; m.append(sp); lastLabel = { pos, el: sp }; }
    }
    $("#track").append(m);
  }
  $("#ranges").innerHTML = ["camera", "lidar", "radar"].map((k) => `<div class="range-item"><span class="who"><span class="swatch" style="background:${COL[k]}"></span>${NAME[k]}</span><span class="readout">${S.plan.ranges[k].toFixed(1)}<span class="unit">m</span></span></div>`).join("");
  $("#foot").textContent = S.footnote();
  requestRender();
}
// controls
$("#play").addEventListener("click", () => setPlaying(!state.playing));
$("#speed").addEventListener("change", (e) => (state.speed = +e.target.value));
$("#next").addEventListener("click", () => { const n = S.plan.events.find((e) => e.t > state.t + 1e-6); state.t = n ? n.t : S.plan.duration; requestRender(); });
$("#views").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; state.view = b.dataset.v; for (const x of $("#views").children) x.setAttribute("aria-pressed", String(x === b)); requestRender(); });
const tr = $("#track"), seek = (ev) => { const r = tr.getBoundingClientRect(); state.t = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * S.plan.duration; requestRender(); };
tr.addEventListener("pointerdown", (e) => { tr.setPointerCapture(e.pointerId); seek(e); });
tr.addEventListener("pointermove", (e) => { if (tr.hasPointerCapture(e.pointerId)) seek(e); });
tr.addEventListener("keydown", (e) => {
  const d = S.plan.duration, st = e.shiftKey ? 1 : 0.1;
  if (e.key === "ArrowRight") state.t = Math.min(d, state.t + st); else if (e.key === "ArrowLeft") state.t = Math.max(0, state.t - st);
  else if (e.key === "Home") state.t = 0; else if (e.key === "End") state.t = d; else if (e.key === " ") setPlaying(!state.playing); else return;
  e.preventDefault(); requestRender();
});
$("#panel").innerHTML = S.meta.params.map((q) => q.options
  ? `<div class="param"><label for="p-${q.key}">${q.label}</label><select class="speed" id="p-${q.key}" style="width:100%;margin-top:6px">${q.options.map(([v, n]) => `<option value="${v}"${v === q.value ? " selected" : ""}>${n}</option>`).join("")}</select></div>`
  : `<div class="param"><label for="p-${q.key}">${q.label} <output id="o-${q.key}" class="num"></output></label><input id="p-${q.key}" type="range" min="${q.min}" max="${q.max}" step="${q.step}" value="${q.value}"></div>`).join("");
for (const q of S.meta.params) $(`#p-${q.key}`).addEventListener(q.options ? "change" : "input", replan);
new ResizeObserver(resize).observe(view);
for (const x of $("#views").children) x.setAttribute("aria-pressed", String(x.dataset.v === state.view));
const { texturesReady } = await import("../../docs/assets/scenes/assets/library.js");
replan(); resize();
await texturesReady(); // deterministic: the first rendered frame already has its textures
// deterministic hook for tests and film frames: render exactly the frame at time t
window.__spike = { renderAt(t, v) { state.t = t; if (v) { state.view = v; for (const x of $("#views").children) x.setAttribute("aria-pressed", String(x.dataset.v === v)); } placeCamera(); S.setTime(t, camera); S.setEgoVisible(state.view !== "driver"); renderer.render(S.scene, camera); drawLabels(); ui(); return canvas.toDataURL("image/png").length; }, plan: () => S.plan };
document.documentElement.dataset.ready = "1";
