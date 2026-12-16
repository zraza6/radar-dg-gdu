// Engine spike page: one renderer, render on demand, a deterministic timeline, HTML labels.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { gsap } from "gsap";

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
let dirty = false; // false: the first requestRender() schedules a frame (it was true, so a normal page never drew)
const requestRender = () => { if (!dirty) { dirty = true; requestAnimationFrame(frame); } };

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
}
// view changes are blended over 0.7 s with GSAP (interface motion only; the scene clock stays linear).
// Both poses are evaluated at the current scene time, so the blend also works while playing.
const blend = { k: 1, from: null };
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
function pose(name) {
  const v = S.views(state.t)[name];
  return { pos: new THREE.Vector3(...v.pos), look: new THREE.Vector3(...v.look), up: new THREE.Vector3(...(v.up || [0, 1, 0])), fov: v.fov || (name === "driver" ? 52 : 48) };
}
function switchView(name) {
  if (name === state.view) return;
  const prev = state.view; state.view = name;
  if (name === "orbit" || prev === "orbit" || reducedMotion || params.has("render")) { blend.k = 1; requestRender(); return; }
  blend.from = prev; blend.k = 0;
  gsap.to(blend, { k: 1, duration: 0.7, ease: "power2.inOut", overwrite: true, onUpdate: requestRender, onComplete: requestRender });
}
function placeCamera() {
  if (state.view === "orbit") { controls.enabled = true; return; }
  controls.enabled = false;
  const b = pose(state.view);
  if (blend.k < 1 && blend.from && blend.from !== "orbit") {
    const a = pose(blend.from);
    b.pos.lerpVectors(a.pos, b.pos, blend.k); b.look.lerpVectors(a.look, b.look, blend.k); b.up.lerpVectors(a.up, b.up, blend.k).normalize(); b.fov = a.fov + (b.fov - a.fov) * blend.k;
  }
  camera.up.copy(b.up); camera.fov = b.fov;
  camera.position.copy(b.pos); camera.lookAt(b.look); camera.updateProjectionMatrix();
  controls.target.copy(b.look);
}
// HTML labels: projected each frame, hidden behind the camera or off screen
const labelEls = new Map();
function drawLabels() {
  const w = view.clientWidth, h = view.clientHeight, seen = new Set(), placed = [], lines = [];
  // the hazard first, and the screen area of the hazard itself is kept free of labels
  const all = S.labels(state.t).sort((a, b) => (b.id === "hazard") - (a.id === "hazard"));
  const hz = all.find((l) => l.id === "hazard");
  if (hz) {
    const a = hz.pos.clone().project(camera), g0 = new THREE.Vector3(hz.pos.x, 0, hz.pos.z).project(camera);
    if (a.z < 1 && g0.z < 1) {
      const ax = ((a.x + 1) / 2) * w, ay = ((1 - a.y) / 2) * h, gy = ((1 - g0.y) / 2) * h, hh = Math.max(8, gy - ay), ww = Math.max(24, 1.6 * hh);
      placed.push({ x: ax - ww / 2, y: ay, w: ww, h: hh });
    }
  }
  for (const l of all) {
    let el = labelEls.get(l.id);
    if (!el) { el = document.createElement("div"); el.className = "lbl"; if (l.sensor) el.style.color = COL[l.sensor]; $("#labels").append(el); labelEls.set(l.id, el); }
    const p = l.pos.clone().project(camera), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    el.style.display = on ? "block" : "none"; seen.add(l.id); if (!on) continue;
    el.textContent = l.text;
    const x = Math.round(((p.x + 1) / 2) * w), y = Math.round(((1 - p.y) / 2) * h), m = Math.max(16, 0.06 * Math.min(w, h));
    const bw = el.offsetWidth, bh = el.offsetHeight;
    const top = Math.max(m + 52, $("#views").offsetTop + $("#views").offsetHeight + 8); // keep clear of the view buttons
    const clampX = (v) => Math.min(Math.max(m, v), w - m - bw), y0 = Math.min(Math.max(top, y - bh - 6), h - m - bh);
    const hits = (xx, yy) => placed.some((r) => xx < r.x + r.w + 4 && xx + bw + 4 > r.x && yy < r.y + r.h + 4 && yy + bh + 4 > r.y);
    // candidates: above the point, stacking upwards while there is room under the buttons; then
    // beside it (right, left); downwards only as a last resort
    let lx = clampX(x - bw / 2), ly = y0, found = false;
    for (const cx of [clampX(x - bw / 2), clampX(x + 14), clampX(x - bw - 14)]) {
      for (let yy = y0; yy >= top && !found; yy -= bh + 6) if (!hits(cx, yy)) { lx = cx; ly = yy; found = true; }
      if (found) break;
    }
    if (!found) { lx = clampX(x - bw / 2); ly = y0; for (let k = 0; k < 8 && hits(lx, ly); k++) ly += bh + 6; }
    placed.push({ x: lx, y: ly, w: bw, h: bh });
    // leader from the nearest point of the label to the anchor
    const ex = Math.min(Math.max(x, lx), lx + bw), ey = Math.min(Math.max(y, ly), ly + bh);
    if (Math.hypot(x - ex, y - ey) > 10) lines.push(`<line x1="${ex}" y1="${ey}" x2="${x}" y2="${y}" stroke="${l.sensor ? COL[l.sensor] : "#B5C0CB"}" stroke-opacity="0.6" stroke-width="1"/><circle cx="${x}" cy="${y}" r="2.5" fill="${l.sensor ? COL[l.sensor] : "#EEF2F6"}"/>`);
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
// sources: the scene's manifest, with titles and links resolved from the source register
(async () => {
  let reg = {};
  try { reg = Object.fromEntries((await (await fetch("../../research/sources.json")).json()).sources.map((x) => [x.id, x])); } catch { /* register unavailable: ids are shown instead */ }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const GROUP = { geometry: "Geometry", physics: "Physics", behaviour: "Behaviour", visual: "Drawing" };
  $("#sources").innerHTML = Object.entries(S.sources || {}).map(([g, items]) => `<div class="src-group"><h3>${GROUP[g] || esc(g)}</h3><ul>${items.map((it) => {
    const r = it.src ? reg[it.src] : null;
    const ref = it.src ? `<span class="ref">${r ? `<a href="${esc(r.url)}" rel="noopener">${esc(r.title)}</a>${r.year ? ` (${r.year})` : ""}` : esc(it.src)}</span>` : "";
    return `<li><span class="kind" data-k="${esc(it.kind)}">${esc(it.kind)}</span><span>${esc(it.what)}${ref}</span></li>`;
  }).join("")}</ul></div>`).join("");
})();
// controls
$("#play").addEventListener("click", () => setPlaying(!state.playing));
$("#speed").addEventListener("change", (e) => (state.speed = +e.target.value));
$("#next").addEventListener("click", () => { const n = S.plan.events.find((e) => e.t > state.t + 1e-6); state.t = n ? n.t : S.plan.duration; requestRender(); });
$("#views").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; switchView(b.dataset.v); for (const x of $("#views").children) x.setAttribute("aria-pressed", String(x === b)); });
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
window.__spike = { renderAt(t, v) { state.t = t; if (v) { state.view = v; blend.k = 1; for (const x of $("#views").children) x.setAttribute("aria-pressed", String(x.dataset.v === v)); } placeCamera(); S.setTime(t, camera); S.setEgoVisible(state.view !== "driver"); renderer.render(S.scene, camera); drawLabels(); ui(); return canvas.toDataURL("image/png").length; }, plan: () => S.plan, cameraPosition: () => camera.position.toArray().map((v) => +v.toFixed(2)) };
document.documentElement.dataset.ready = "1";
