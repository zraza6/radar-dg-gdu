// The 16:9 film: a fixed list of shots over the site's scenes, rendered frame by frame. Within a
// shot the scene clock runs at a constant rate (shown on screen when it is not 1x); every number on
// screen comes from the scene's plan or the model. Cuts dip to black for 0.35 s (presentation only).
import * as THREE from "three";
import { SCENARIOS, hardText, VEHICLES } from "../../docs/assets/js/physics.js";
import { texturesReady } from "../../docs/assets/scenes/assets/library.js";
import { labelLayer, LABEL_COLOR } from "../../docs/assets/scenes/engine/labels.js";

const FPS = 24, W = 1920, H = 1080, FADE = 0.35, NB = "\u202f";
// scene shots end at the end of the scene's plan; `speed` is the constant scene-time rate
const FILM_SHOTS = [
  { card: "title", dur: 5 },
  { scene: "highway-rain", view: "chase", dur: 7, speed: 1 },
  { scene: "fog", view: "chase", dur: 7, speed: 1 },
  { scene: "night-pedestrian", view: "driver", dur: 6, speed: 1 },
  { scene: "occluded-child", view: "chase", dur: 6, speed: 1 },
  { scene: "snow", view: "chase", dur: 7, speed: 1 },
  { scene: "glare", view: "chase", dur: 5, speed: 1 },
  { scene: "tunnel", view: "chase", dur: 7, speed: 1 },
  { scene: "parking", view: "chase", dur: 5, speed: 1 },
  { scene: "deer", view: "driver", dur: 6, speed: 1 },
  { scene: "drone-wire", view: "chase", dur: 7, speed: 1 },
  { scene: "harbour", view: "chase", dur: 7, speed: 4 },
  { scene: "warehouse", view: "driver", dur: 6, speed: 1 },
  { scene: "rail", view: "chase", dur: 7, speed: 3 },
  { card: "end", dur: 6 },
];

const $ = (s) => document.querySelector(s);
const renderer = new THREE.WebGLRenderer({ canvas: $("#gl"), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
const camera = new THREE.PerspectiveCamera(48, W / H, 0.1, 2000);
const drawLabels = labelLayer($("#labels"), $("#leaders"), { top: 150 });
const cache = new Map();
async function sceneFor(id) {
  if (!cache.has(id)) {
    for (const [k, v] of cache) { v.scene.traverse((o) => { o.geometry?.dispose?.(); }); cache.delete(k); } // one scene in memory at a time
    const { create } = await import(`../../docs/assets/scenes/scenes/${id}.js`);
    const S = create({ budget: 60000 }); await texturesReady(); cache.set(id, S);
  }
  return cache.get(id);
}
const card = (kind) => kind === "title"
  ? `<p class="small">An independent student project</p><h1>Seeing through<br>the rain</h1><p>Thirteen situations, three sensors: camera, LiDAR and radar. Each scene is built in code, to scale; every number comes from the model.</p>`
  : `<h1>Which sensor<br>still sees?</h1><p>Every scene, with its sliders and the source of every value:<br><b style="color:var(--ink1)">zraza6.github.io/radar-dg-gdu/scenes</b></p><p class="small">Ranges are a first-order link budget; braking values are assumed. Not affiliated with any company.</p>`;

async function renderFrame(i) {
  const T = i / FPS; let k = starts.findIndex((s, j) => T >= s && (j === SHOTS.length - 1 || T < starts[j + 1])); if (k < 0) k = SHOTS.length - 1;
  const shot = SHOTS[k], local = T - starts[k];
  $("#fade").style.opacity = String(Math.max(0, 1 - Math.min(local, shot.dur - local) / FADE));
  if (shot.card) {
    $("#card").style.display = "grid"; $("#card").innerHTML = card(shot.card);
    for (const id of ["#title", "#bottom", "#labels", "#leaders"]) $(id).style.display = "none";
    return;
  }
  $("#card").style.display = "none"; for (const id of ["#title", "#bottom", "#labels", "#leaders"]) $(id).style.display = "";
  const S = await sceneFor(shot.scene), plan = S.plan;
  const t = Math.max(0, plan.duration - shot.dur * shot.speed) + local * shot.speed; // linear scene clock
  const v = S.views(t)[shot.view];
  camera.up.set(...(v.up || [0, 1, 0])); camera.fov = v.fov || (shot.view === "driver" ? 52 : 48);
  camera.position.set(...v.pos); camera.lookAt(...v.look); camera.updateProjectionMatrix();
  S.setTime(t, camera); S.setEgoVisible(shot.view !== "driver");
  renderer.render(S.scene, camera);
  drawLabels(S.labels(t), camera, W, H);
  const sc = SCENARIOS.find((s) => s.id === shot.scene), past = plan.events.filter((e) => e.t <= t + 1e-9);
  $("#sceneTitle").textContent = sc.title;
  $("#tag").textContent = `${VEHICLES[sc.vehicle].name} · ${S.params.speed ?? sc.speed}${NB}km/h${shot.speed !== 1 ? ` · shown at ${shot.speed}× speed` : ""}`;
  $("#hard").textContent = hardText(sc);
  $("#event").innerHTML = past.length ? `t${NB}=${NB}${past.at(-1).t.toFixed(1)}${NB}s · <b>${past.at(-1).label}</b>` : "&nbsp;";
  $("#ranges").innerHTML = ["camera", "lidar", "radar"].map((s) => `<div><i style="background:${LABEL_COLOR[s]}"></i>${{ camera: "Camera", lidar: "LiDAR", radar: "Radar" }[s]}<b>${Math.round(plan.ranges[s])}${NB}m</b></div>`).join("");
}
// one-scene mode: ?scene=<id> renders that scene's whole timeline with the film's view and speed
const q = new URLSearchParams(location.search), only = /^[a-z-]+$/.test(q.get("scene") || "") ? q.get("scene") : null;
export let SHOTS = FILM_SHOTS;
if (only) {
  const base = FILM_SHOTS.find((s) => s.scene === only) || { view: "chase", speed: 1 };
  const plan = (await sceneFor(only)).plan, speed = +(q.get("speed") || base.speed);
  SHOTS = [{ scene: only, view: q.get("view") || base.view, speed, dur: plan.duration / speed, full: true }];
}
const starts = []; let acc = 0; for (const s of SHOTS) { starts.push(acc); acc += s.dur; }
const TOTAL = acc, FRAMES = Math.round(TOTAL * FPS);
await document.fonts.ready;
window.__film = { fps: FPS, frames: FRAMES, total: TOTAL, renderFrame };
document.documentElement.dataset.ready = "1";
