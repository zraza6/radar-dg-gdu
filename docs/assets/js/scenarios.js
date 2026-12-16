// Scenarios: 13 cards with a world filter (sliding pill, FLIP re-flow) and a panel per card with
// live weather controls, sensor ranges and the stopping distance drawn on the image.
import { $, $$, C, FONT_TEXT, reduced, segmented, range, fitCanvas, fmtM, icon, ease, isDesktop } from "./core.js";
import { SCENARIOS, WORLDS, WORLD_NAME, ranges, stopping, weatherOf, fogVis, VEHICLES, hardText, lessonText } from "./physics.js";
import { swipeToClose } from "./nav.js";
import { createViewer, preload3d } from "./viewer3d.js";

const SENS = [["camera", "Camera", () => C.camera], ["lidar", "LiDAR", () => C.lidar], ["radar", "Radar", () => C.radar]];
const media = () => (window.RADAR_MEDIA || {});

// card stills: the 3D render of the scene (diorama) when it exists, otherwise the photo
const still = (id) => { const m = media(); const d = m.local && m.local.dioramas && m.local.dioramas[id];
  return d ? { L: d, R: m.remote.dioramas && m.remote.dioramas[id] } : { L: m.local && m.local.scenarios[id], R: m.remote && m.remote.scenarios[id] }; };
const model = (id) => { const m = media().local && media().local.models; return m && m[id]; };
function pictureHTML(id, sizes, eager = false) {
  const { L, R } = still(id);
  if (!L) return `<img src="${R}" alt="" loading="lazy" decoding="async">`;
  const ss = (ext) => L.srcset[ext].map(([u, w]) => `${u} ${w}w`).join(", ");
  const fallback = L.srcset.webp[L.srcset.webp.length - 1][0];
  return `<picture><source type="image/avif" srcset="${ss("avif")}" sizes="${sizes}"><source type="image/webp" srcset="${ss("webp")}" sizes="${sizes}">
    <img src="${fallback}" alt="" width="${L.w}" height="${L.h}" ${eager ? "" : 'loading="lazy"'} decoding="async" data-remote="${R || ""}"></picture>`;
}
// local first, hosted original as fallback
document.addEventListener("error", (e) => {
  const t = e.target;
  if (t.tagName === "IMG" && t.dataset.remote && !t.dataset.fell) { t.dataset.fell = "1"; t.closest("picture")?.querySelectorAll("source").forEach((s) => s.remove()); t.src = t.dataset.remote; }
}, true);

function bars(r, max) {
  return SENS.map(([k, n, col]) => `<div class="sbar"><span>${n}</span><span class="track"><i style="background:${col()};transform:scaleX(${Math.max(0.005, Math.min(1, r[k] / max)).toFixed(4)})"></i></span><em>${r[k] < 0.5 ? "blind" : fmtM(r[k]) + " m"}</em></div>`).join("");
}

export function initScenarios() {
  const host = $("#cards");
  let world = "all";
  host.innerHTML = SCENARIOS.map((s) => {
    const r = ranges(weatherOf(s), s.target), st = stopping(s.vehicle, s.speed, weatherOf(s)).stop;
    const max = Math.max(r.camera, r.lidar, r.radar, st) * 1.05;
    const { L } = still(s.id);
    return `<button type="button" class="card sq sq-lg" role="listitem" data-id="${s.id}" data-world="${s.world}" aria-label="${s.title}. Open scenario">
      <div class="card-img" style="${L ? `background-image:url(${L.ph})` : ""}">${pictureHTML(s.id, "(min-width:1280px) 33vw, (min-width:600px) 50vw, 84vw")}<span class="open-hint" aria-hidden="true">${icon(model(s.id) ? "i-turn" : "i-expand")}</span>${model(s.id) ? `<span class="card-3d">3D</span>` : ""}</div>
      <div class="card-body"><span class="card-world">${WORLD_NAME[s.world]} · ${VEHICLES[s.vehicle].name.toLowerCase()} at ${s.speed} km/h</span><h3 class="t-h3">${s.title}</h3><p class="card-hard">${hardText(s)}</p>
        <div class="sbars" aria-label="Detection range in this weather">${bars(r, max)}</div></div></button>`;
  }).join("");
  const cards = $$(".card", host);

  function layout(animateIt) {
    const first = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
    let lead = null;
    cards.forEach((c) => { const on = world === "all" || c.dataset.world === world; c.hidden = !on; c.classList.remove("lead"); if (on && !lead) lead = c; });
    if (lead && matchMedia("(min-width: 600px)").matches && (world === "all" || cards.filter((c) => !c.hidden).length > 1)) lead.classList.add("lead");
    if (!animateIt || reduced.matches) return;
    cards.filter((c) => !c.hidden).forEach((c) => {
      const a = first.get(c), b = c.getBoundingClientRect();
      if (!a.width) { c.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }); return; }
      const dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width, sy = a.height / b.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01) return;
      c.animate([{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: "0 0", transform: "none" }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    });
    if (!matchMedia("(min-width: 600px)").matches) host.scrollTo({ left: 0, behavior: "instant" });
  }
  segmented($("#worlds"), WORLDS, "all", (k) => { world = k; layout(true); });
  layout(false);
  addEventListener("resize", () => layout(false));

  // phone: the card in the centre of the scroller slowly zooms; desktop zooms on hover (CSS)
  if (!matchMedia("(hover: hover)").matches) {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("zoom", e.intersectionRatio > 0.9 && !reduced.matches)), { root: host, threshold: [0, 0.9, 1] });
    cards.forEach((c) => io.observe(c));
  }
  host.addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) openPanel(SCENARIOS.find((s) => s.id === c.dataset.id), c); });
  initPanel();
}

// ---------------- panel ----------------
let P = null;
function initPanel() {
  const dlg = $("#scPanel");
  P = { dlg, s: null, w: null, from: null };
  // "Good conditions" is the favourable case: daylight, no rain, fog, snow or low sun
  P.weather = segmented($("#scpWeather"), [["scene", "Scene"], ["clear", "Good conditions"], ["rain", "Heavy rain"], ["fog", "Fog"]], "scene", (k) => {
    const s = P.s, base = weatherOf(s);
    P.over = k === "clear" ? { light: "day", glare: false, snow: 0 } : k === "scene" ? {} : P.over;
    if (k === "scene") { P.rain.set(base.rain); P.fog.set(base.fog); }
    if (k === "clear") { P.rain.set(0); P.fog.set(100); }
    if (k === "rain") { P.rain.set(50); P.fog.set(100); }
    if (k === "fog") { P.rain.set(0); P.fog.set(20); }
    update();
  });
  P.over = {};
  P.view = segmented($("#scpView"), [["3d", "3D"], ["photo", "Photo"]], "3d", (k) => showView(k));
  // a drag on the 3D scene turns it; it must not start the sheet's swipe-to-close
  $("#scpV3d").addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
  // warm the 3D library while the visitor reads the cards
  const near = new IntersectionObserver((es) => { if (es[0].isIntersecting) { near.disconnect(); preload3d().catch(() => {}); } }, { rootMargin: "50% 0px" });
  near.observe($("#cards"));
  P.rain = range($("#scpRain"), $("#scpRainO"), (v) => (v ? `${v} mm/h` : "none"), () => { P.weather.set(""); update(); });
  P.fog = range($("#scpFog"), $("#scpFogO"), (v) => { const V = fogVis(v); return v >= 100 ? "clear" : V >= 1000 ? `${(V / 1000).toFixed(1)} km` : `${Math.round(V)} m`; }, () => { P.weather.set(""); update(); });
  $("#scpClose").addEventListener("click", closePanel);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); closePanel(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closePanel(); });
  swipeToClose(dlg, $(".panel-inner", dlg), closePanel);
  new ResizeObserver(() => P.s && draw()).observe($("#scpMedia"));
}

function openPanel(s, card) {
  P.s = s; P.from = card;
  const L = media().local && media().local.scenarios[s.id];
  const img = $("#scpImg");
  img.src = L ? L.srcset.webp[L.srcset.webp.length - 1][0] : media().remote.scenarios[s.id];
  img.dataset.remote = (media().remote && media().remote.scenarios[s.id]) || "";
  img.alt = `${s.title}: ${hardText(s)}`;
  $("#scpMedia").style.backgroundImage = L ? `url(${L.ph})` : "";
  $("#scpMedia").style.backgroundSize = "cover";
  $("#scp-h").textContent = s.title;
  $("#scpWorld").textContent = `${WORLD_NAME[s.world]} · ${VEHICLES[s.vehicle].name.toLowerCase()} at ${s.speed} km/h · ${hardText(s)}`;
  $("#scpLesson").textContent = lessonText(s);
  P.rain.set(s.rain); P.fog.set(s.fog); P.weather.set("scene"); P.over = {};
  $("#scpView").hidden = !model(s.id);
  P.dlg.showModal();
  update();
  showView(model(s.id) ? "3d" : "photo");
  // FLIP: grow from the card's own position
  if (!reduced.matches && card) {
    const a = card.getBoundingClientRect(), b = P.dlg.getBoundingClientRect();
    const sx = a.width / b.width, sy = a.height / b.height, dx = a.left - b.left, dy = a.top - b.top;
    P.dlg.animate([{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.6 }, { transformOrigin: "0 0", transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    $(".panel-body", P.dlg).animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 420 + 120, easing: "linear" });
  }
}
function closePanel() {
  const dlg = P.dlg, card = P.from;
  const done = () => { dlg.close(); dlg.style.transform = ""; card && card.focus({ preventScroll: true }); };
  if (reduced.matches || !card) return done();
  const a = card.getBoundingClientRect(), b = dlg.getBoundingClientRect();
  dlg.animate([{ transformOrigin: "0 0", transform: "none", opacity: 1 }, { transformOrigin: "0 0", transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: 0 }], { duration: 280, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }).finished.then(() => { done(); dlg.getAnimations().forEach((x) => x.cancel()); });
}

function update() {
  const s = P.s, w = weatherOf(s, { ...P.over, rain: P.rain.value, fog: P.fog.value });
  P.w = w;
  if (P.v3d && P.cur === "3d") P.v3d.setWeather(sky(w, s));
  const r = ranges(w, s.target), st = stopping(s.vehicle, s.speed, w);
  P.r = r; P.st = st;
  const max = Math.max(r.camera, r.lidar, r.radar, st.stop) * 1.05;
  $("#scpBars").innerHTML = bars(r, max);
  $("#scpReadout").innerHTML = `Needs <b>${fmtM(st.stop)} m</b> to stop. Camera sees <b>${fmtM(r.camera)} m</b>, LiDAR <b>${fmtM(r.lidar)} m</b>, radar <b>${fmtM(r.radar)} m</b>.`;
  const inTime = SENS.filter(([k]) => r[k] >= st.stop).map(([, n]) => n);
  const v = $("#scpVerdict");
  if (inTime.length === 3) v.innerHTML = `<span class="state ok">${icon("i-ok")}All three sensors see it in time.</span>`;
  else if (inTime.length) v.innerHTML = `<span class="state ok">${icon("i-ok")}${list(inTime)} ${inTime.length > 1 ? "see" : "sees"} it in time.</span>`;
  else v.innerHTML = `<span class="state bad">${icon("i-bad")}No sensor sees it in time.</span>`;
  draw();
}
const list = (a) => (a.length < 2 ? a[0] : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// distance ruler drawn over the image, inside its safe area
function draw() {
  const c = $("#scpCanvas"), { x, w, h } = fitCanvas(c), r = P.r, st = P.st.stop;
  x.clearRect(0, 0, w, h);
  if (w < 160 || h < 120 || !P.dlg.open) return;
  const SAFE = Math.max(16, Math.min(w, h) * 0.06);
  const max = niceMax(Math.max(r.camera, r.lidar, r.radar, st) * 1.08);
  const x0 = SAFE + 4, x1 = w - SAFE - 4, rowH = 10, gap = 8, top = h - SAFE - 3 * (rowH + gap) - 30;
  const X = (m) => x0 + (m / max) * (x1 - x0);
  // scrim behind the ruler
  const g = x.createLinearGradient(0, top - 60, 0, h); g.addColorStop(0, "rgba(10,16,22,0)"); g.addColorStop(1, "rgba(10,16,22,0.86)");
  x.fillStyle = g; x.fillRect(0, top - 60, w, h - top + 60);
  x.font = `500 13px ${FONT_TEXT}`; x.textBaseline = "middle";
  SENS.forEach(([k, n, col], i) => {
    const y = Math.round(top + i * (rowH + gap));
    x.fillStyle = "rgba(255,255,255,0.12)"; roundRect(x, x0, y, x1 - x0, rowH, 5); x.fill();
    x.fillStyle = col(); roundRect(x, x0, y, Math.max(2, X(r[k]) - x0), rowH, 5); x.fill();
  });
  // ticks
  const step = max > 400 ? 100 : max > 160 ? 50 : max > 60 ? 20 : max > 20 ? 5 : 1, ty = Math.round(top + 3 * (rowH + gap) + 8);
  x.fillStyle = "rgba(241,244,247,0.7)"; x.textAlign = "center";
  for (let m = 0; m <= max + 0.01; m += step) { const xx = Math.round(X(m)); if (xx < x0 + 10 && m) continue; x.fillText(`${m}${m === 0 ? " m" : ""}`, Math.min(Math.max(xx, x0 + 12), x1 - 12), ty + 6); }
  // stopping distance line + label (label clamped inside the safe area)
  const sx = Math.round(X(Math.min(st, max))) + 0.5;
  x.strokeStyle = C.ink1; x.lineWidth = 1.5; x.setLineDash(st > max ? [4, 4] : []);
  x.beginPath(); x.moveTo(sx, top - 26); x.lineTo(sx, ty - 2); x.stroke(); x.setLineDash([]);
  const lab = `Needs ${fmtM(st)} m to stop`, lw = x.measureText(lab).width + 20, lh = 26;
  let lx = Math.min(Math.max(sx - lw / 2, SAFE), w - SAFE - lw), ly = top - 26 - lh - 4;
  x.fillStyle = "rgba(241,244,247,0.95)"; roundRect(x, Math.round(lx), Math.round(ly), Math.round(lw), lh, 6); x.fill();
  x.fillStyle = C.s0; x.font = `600 13px ${FONT_TEXT}`; x.textAlign = "center"; x.fillText(lab, Math.round(lx + lw / 2), Math.round(ly + lh / 2) + 0.5);
}
function niceMax(v) { const steps = [10, 20, 40, 60, 80, 100, 150, 200, 250, 300, 400, 500, 600, 800]; return steps.find((s) => s >= v) || Math.ceil(v / 100) * 100; }
function roundRect(x, X, Y, W, H, r) { x.beginPath(); W = Math.max(0, W); H = Math.max(0, H); x.roundRect ? x.roundRect(X, Y, W, H, Math.max(0, Math.min(r, H / 2, W / 2))) : x.rect(X, Y, W, H); }

// ---------------- 3D view ----------------
// the panel's weather drives what is drawn over the 3D scene (same numbers as the bars)
const sky = (w, s) => ({ rain: w.rain, snow: w.snow, vis: w.fog >= 100 ? Infinity : fogVis(w.fog), light: w.light, glare: w.glare, dust: s.world === "indoor" });
async function showView(k) {
  const s = P.s, m = model(s.id), box = $("#scpV3d");
  if (k === "3d" && !m) k = "photo";
  P.cur = k; P.view.set(k);
  box.hidden = k !== "3d";
  $("#scpMedia").classList.toggle("is-3d", k === "3d");
  $("#scpImg").style.visibility = k === "3d" ? "hidden" : "";
  if (k !== "3d") return;
  try {
    if (!P.v3d) { box.classList.add("v3d-loading"); P.v3d = await createViewer(box, { label: "Scenario, 3D scene", distance: matchMedia("(max-width: 599px)").matches ? 0.86 : 0.95 }); }
    if (P.v3dSrc !== m.src) { P.v3dSrc = m.src; box.classList.remove("v3d-touched"); await P.v3d.setModel(m.src, { azimuth: m.azimuth }); }
    if (P.s === s) P.v3d.setWeather(sky(P.w, s));
  } catch (err) { box.classList.remove("v3d-loading"); P.view.set("photo"); P.cur = "photo"; box.hidden = true; $("#scpImg").style.visibility = ""; $("#scpMedia").classList.remove("is-3d"); }
}
