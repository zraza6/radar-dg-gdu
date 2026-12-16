// The sensor figure: a subtle pointer parallax (max 8 px, desktop only) and, on desktop, the
// orbit clip as 16 still frames scrubbed by scroll (frames, not a <video>, so scrubbing is smooth).
import { $, reduced, fine, isDesktop, snap } from "./core.js";
import { createViewer } from "./viewer3d.js";

// "Turn it in 3D": the same sensor as a 3D model (generated from the render, see README) that the
// visitor turns with a finger. Created on the first press; the photo returns on the second.
function init3d(fig) {
  const btn = $("#sensor3dBtn"), box = $("#sensor3d"), M = (window.RADAR_MEDIA || {}).local;
  const m = M && M.models && M.models.sensor;
  if (!btn || !m) { btn && (btn.hidden = true); return; }
  let v = null, on = false;
  box.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
  btn.addEventListener("click", async () => {
    on = !on;
    btn.setAttribute("aria-pressed", String(on));
    $("span", btn).textContent = on ? "Back to the photo" : "Turn it in 3D";
    fig.classList.toggle("is-3d", on);
    box.hidden = !on;
    if (on && !v) {
      box.classList.add("v3d-loading");
      try { v = await createViewer(box, { src: m.src, label: "Radar sensor, 3D model", saturation: 0.35, distance: 0.8 }); }
      catch { box.classList.remove("v3d-loading"); box.hidden = true; fig.classList.remove("is-3d"); btn.hidden = true; }
    }
  });
}

const FRAMES = 16;

export function initSensor() {
  const fig = $("#sensor"); if (!fig) return;
  const img = $("img", fig), cv = $("#sensorOrbit");
  init3d(fig);
  // parallax
  if (fine.matches && !reduced.matches) {
    let raf = 0, tx = 0, ty = 0;
    fig.addEventListener("pointermove", (e) => {
      const r = fig.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * -16; ty = ((e.clientY - r.top) / r.height - 0.5) * -10;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; const t = `translate3d(${snap(tx)}px, ${snap(ty)}px, 0) scale(1.03)`; img.style.transform = t; cv.style.transform = t; });
    });
    fig.addEventListener("pointerleave", () => { img.style.transform = cv.style.transform = "scale(1.03)"; });
    img.style.transform = cv.style.transform = "scale(1.03)";
    img.style.transition = cv.style.transition = "transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms";
  }
  // scroll-scrubbed orbit (desktop, motion allowed)
  if (!isDesktop() || reduced.matches) return;
  const frames = [];
  let loaded = 0, last = -1;
  const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: "100% 0px" });
  io.observe(fig);
  function load() {
    for (let i = 0; i < FRAMES; i++) {
      const im = new Image(); im.decoding = "async"; im.src = `assets/media/orbit/orbit-${String(i).padStart(2, "0")}.webp`;
      im.decode().then(() => { loaded++; if (loaded === FRAMES) { cv.classList.add("on"); draw(); } }).catch(() => {});
      frames.push(im);
    }
    addEventListener("scroll", () => requestAnimationFrame(draw), { passive: true });
    addEventListener("resize", () => { last = -1; draw(); });
  }
  function draw() {
    if (loaded < FRAMES) return;
    const r = fig.getBoundingClientRect(), p = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight + r.height)));
    const i = Math.min(FRAMES - 1, Math.floor(p * FRAMES));
    const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(r.width * d), H = Math.round(r.height * d);
    if (i === last && cv.width === W) return; last = i;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext("2d"), f = frames[i], s = Math.max(W / f.naturalWidth, H / f.naturalHeight);
    x.drawImage(f, (W - f.naturalWidth * s) / 2, (H - f.naturalHeight * s) / 2, f.naturalWidth * s, f.naturalHeight * s);
  }
}
