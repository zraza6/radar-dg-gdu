// Hero: a night street through a rainy windshield. On first load one radar sweep clears the
// blur and draws the detection; on desktop the stage is pinned and the rain builds with scroll
// while a readout shows each sensor's range shrinking (link budget of scripts/sensor_weather.py).
import { $, C, DUR, FONT_TEXT, reduced, mulberry32, fitCanvas, loop, sweep, snap, isDesktop, TAU } from "./core.js";
import { linkBudget, Z0 } from "./physics.js";

// hero still: generated night road (2688 × 1520), pedestrian with umbrella in the right third
const SC = { box: [0.779, 0.4375, 0.856, 0.651] };
const IMG = { w: 2688, h: 1520, posX: 0.5, posY: 0.6 };
const NS = "http://www.w3.org/2000/svg";

export function initHero() {
  const frame = $("#heroFrame"), sharp = $("#heroSharp"), band = $("#heroBand"), svg = $("#heroOverlay");
  const title = $("#heroTitle"), img = $("#heroImg"), drops = $("#heroDrops"), ph = $("#heroPh");
  const M = window.RADAR_MEDIA && window.RADAR_MEDIA.local && window.RADAR_MEDIA.local.hero;
  if (M && ph) ph.style.backgroundImage = `url(${M.ph})`;
  // headline: two fixed lines so animating the width axis can never re-wrap the text
  title.innerHTML = `<span style="display:block;white-space:nowrap">Seeing through</span><span style="display:block;white-space:nowrap">the rain</span>`;
  title.setAttribute("aria-label", "Seeing through the rain");

  // ---- image placement (object-fit: cover + an optional zoom on desktop to keep the pedestrian clear of the text)
  const pics = frame.querySelectorAll("picture");
  function view() {
    const W = frame.clientWidth, H = frame.clientHeight;
    // portrait frames show the right part of the image so the pedestrian stays in view
    IMG.posX = W / H < 1.1 ? 0.86 : W / H < 1.5 ? 0.7 : 0.5;
    frame.querySelectorAll("img").forEach((im) => (im.style.objectPosition = `${IMG.posX * 100}% ${IMG.posY * 100}%`));
    // desktop: zoom about the left edge just enough that the pedestrian clears the headline column
    let z = 1; const ox = 0, oy = 0.62;
    if (isDesktop()) {
      const fr = frame.getBoundingClientRect(), copy = document.querySelector(".hero-copy");
      // measure the headline at its final width (a hidden clone), so the zoom never changes mid-animation
      const probe = title.cloneNode(true); probe.removeAttribute("id");
      Object.assign(probe.style, { position: "absolute", visibility: "hidden", left: "0", top: "0", fontStretch: getComputedStyle(document.documentElement).getPropertyValue("--hero-wdth-end").trim() || "100%" });
      copy.appendChild(probe);
      const hw = Math.max(...[...probe.children].map((e) => e.getBoundingClientRect().width)); probe.remove();
      const cl = copy.getBoundingClientRect().left;
      const right = Math.max(cl + hw, ...[...copy.querySelectorAll("p, .btn-row")].map((e) => e.getBoundingClientRect().right)) - fr.left + 32;
      const s0 = Math.max(W / IMG.w, H / IMG.h), pedLeft = (W - IMG.w * s0) * IMG.posX + SC.box[0] * IMG.w * s0;
      z = Math.min(1.8, Math.max(1, right / Math.max(1, pedLeft)));
    }
    pics.forEach((p) => { p.style.transform = z === 1 ? "" : `scale(${z})`; p.style.transformOrigin = `${ox * 100}% ${oy * 100}%`; });
    const s = Math.max(W / IMG.w, H / IMG.h), iw = IMG.w * s, ih = IMG.h * s;
    const x0 = (W - iw) * IMG.posX, y0 = (H - ih) * IMG.posY;
    // map image fraction -> frame px (cover, then zoom about origin)
    const map = (u, v) => { const x = x0 + u * iw, y = y0 + v * ih; return [ox * W + (x - ox * W) * z, oy * H + (y - oy * H) * z]; };
    return { W, H, map };
  }

  // ---- overlay: detection box + range rings, kept inside the image safe area (6% of short side, >= 16 px)
  let drawn = false, smooth = null, lastP = 0;
  function overlay(progress = 1) {
    lastP = progress;
    const { W, H, map } = view();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
    const SAFE = Math.max(16, Math.min(W, H) * 0.06);
    const [bx0, by0] = map(SC.box[0], SC.box[1]), [bx1, by1] = map(SC.box[2], SC.box[3]);
    let b = { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 };
    const cut = { l: b.x < SAFE, t: b.y < SAFE, r: b.x + b.w > W - SAFE, b: b.y + b.h > H - SAFE };
    const x0 = Math.max(b.x, SAFE), y0 = Math.max(b.y, SAFE), x1 = Math.min(b.x + b.w, W - SAFE), y1 = Math.min(b.y + b.h, H - SAFE);
    b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    if (smooth) for (const k of "xywh") smooth[k] += (b[k] - smooth[k]) * 0.25; else smooth = { ...b };
    const R = (v) => Math.round(v) + 0.5;
    const narrow = W < 520;
    const label = narrow ? "Ped · 35 m" : "Pedestrian · 35 m";
    const lh = 26, pad = 10, lw = label.length * 7.4 + pad * 2;
    let ly = b.y - lh - 6; if (ly < SAFE) ly = b.y + 6;
    let lx = Math.min(Math.max(b.x, SAFE), W - SAFE - lw);
    // range rings from the car (bottom centre of the frame)
    const cx = W / 2, cy = H + H * 0.05, rings = [0.42, 0.62, 0.82].map((f) => f * H);
    const ringsSvg = rings.map((r, i) => `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${C.radar}" stroke-opacity="${0.22 - i * 0.05}" stroke-width="1.25" stroke-dasharray="3 7"/>`).join("");
    const len = 2 * (b.w + b.h);
    const dash = (side) => (cut[side] ? ` stroke-dasharray="5 5"` : "");
    svg.innerHTML = `${ringsSvg}
      <g style="opacity:${progress > 0 ? 1 : 0}">
        <rect x="${R(b.x)}" y="${R(b.y)}" width="${Math.round(b.w)}" height="${Math.round(b.h)}" rx="4" fill="none" stroke="${C.radar}" stroke-width="1.5"
          stroke-dasharray="${len}" stroke-dashoffset="${(1 - progress) * len}" ${cut.b ? "" : ""}/>
        ${cut.b ? `<line x1="${R(b.x)}" x2="${R(b.x + b.w)}" y1="${R(b.y + b.h)}" y2="${R(b.y + b.h)}" stroke="${C.s0}" stroke-width="2"/><line x1="${R(b.x)}" x2="${R(b.x + b.w)}" y1="${R(b.y + b.h)}" y2="${R(b.y + b.h)}" stroke="${C.radar}" stroke-width="1.5"${dash("b")}/>` : ""}
        <g style="opacity:${Math.max(0, progress * 2 - 1)}">
          <rect x="${Math.round(lx)}" y="${Math.round(ly)}" width="${Math.round(lw)}" height="${lh}" rx="6" fill="rgb(15 23 32 / .82)"/>
          <circle cx="${Math.round(lx) + 13}" cy="${Math.round(ly) + lh / 2}" r="3.5" fill="${C.radar}"/>
          <text x="${Math.round(lx) + 23}" y="${Math.round(ly) + 17.5}" fill="${C.ink1}" font-family='${FONT_TEXT.replace(/"/g, "&quot;")}' font-size="13" font-weight="600">${label}</text>
        </g>
      </g>`;
    drawn = true;
  }

  // ---- rain on the glass: seeded, a few large drops slide down and leave trails, many small ones sit still
  const rnd = mulberry32(17);
  const N = isDesktop() ? 140 : 60;
  const pool = Array.from({ length: N }, (_, i) => ({ x: rnd(), y: rnd(), r: i < N * 0.12 ? 3 + rnd() * 3.5 : 0.8 + rnd() * 1.8, v: i < N * 0.12 ? 0.012 + rnd() * 0.03 : 0, trail: [] , order: rnd() }));
  pool.sort((a, b) => a.order - b.order);
  let density = isDesktop() ? 0.35 : 1;
  function drawDrop(x, X, Y, r) {
    x.fillStyle = "rgba(190,210,230,0.10)"; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill();
    x.strokeStyle = "rgba(5,9,13,0.35)"; x.lineWidth = Math.max(0.6, r * 0.18); x.beginPath(); x.arc(X, Y + r * 0.08, r * 0.92, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    x.fillStyle = "rgba(255,255,255,0.55)"; x.beginPath(); x.arc(X - r * 0.3, Y - r * 0.35, Math.max(0.5, r * 0.22), 0, TAU); x.fill();
  }
  loop(frame, (dt) => {
    const { x, w, h } = fitCanvas(drops);
    x.clearRect(0, 0, w, h);
    const n = Math.round(pool.length * density);
    for (let i = 0; i < n; i++) {
      const p = pool[i];
      if (p.v && !reduced.matches) {
        p.y += p.v * dt * (0.6 + density);
        if (Math.floor(p.y * 50) !== p.lastCell) { p.lastCell = Math.floor(p.y * 50); p.trail.push([p.x, p.y]); if (p.trail.length > 8) p.trail.shift(); }
        if (p.y > 1.05) { p.y = -0.05; p.x = rnd(); p.trail = []; }
      }
      for (const [tx, ty] of p.trail) drawDrop(x, snap(tx * w), snap(ty * h), p.r * 0.35);
      drawDrop(x, snap(p.x * w), snap(p.y * h), p.r);
    }
  }, { fps: 30 });

  // ---- desktop: pinned stage, rain builds with scroll, sensor readout
  const stage = $("#heroStage"), hero = $("#top"), ro = $("#heroReadout");
  const bars = { camera: [$("#roCam"), $("#roCamV")], lidar: [$("#roLid"), $("#roLidV")], radar: [$("#roRad"), $("#roRadV")] };
  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (!isDesktop() || reduced.matches) return;
      const r = hero.getBoundingClientRect(), span = r.height - innerHeight;
      const p = Math.max(0, Math.min(1, -r.top / Math.max(1, span)));
      const rain = Math.round(p * 60);
      density = 0.35 + 0.65 * p;
      sharp.style.opacity = String(1 - 0.55 * p);
      ro.classList.toggle("on", p > 0.03);
      $("#roRain").textContent = `${rain} mm/h`;
      const lb = linkBudget(rain);
      for (const k of ["camera", "lidar", "radar"]) { bars[k][0].style.transform = `scaleX(${(lb[k] / Z0).toFixed(4)})`; bars[k][1].textContent = `${Math.round(lb[k])} m`; }
    });
  }
  addEventListener("scroll", onScroll, { passive: true });

  // ---- the signature moment, once per page load
  const intro = async () => {
    try { await img.decode(); } catch (e) {}
    await (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]) : null);
    ph && (ph.style.opacity = 0);
    if (reduced.matches) { sharp.style.setProperty("--p", "100%"); overlay(1); document.dispatchEvent(new Event("hero:done")); return; }
    sharp.style.setProperty("--p", "0%");
    const rs = getComputedStyle(document.documentElement), wEnd = rs.getPropertyValue("--hero-wdth-end").trim() || "100%";
    title.style.fontStretch = rs.getPropertyValue("--t-hero-wdth-from").trim() || "72%";
    const tAnim = title.animate([{ fontStretch: title.style.fontStretch }, { fontStretch: wEnd }], { duration: DUR.sweep, easing: getComputedStyle(document.documentElement).getPropertyValue("--ease-sweep"), fill: "forwards" });
    await sweep(sharp, band, { duration: DUR.sweep });
    tAnim.finished.then(() => { title.style.fontStretch = ""; tAnim.cancel(); });
    // boxes draw in after the sweep
    let t0 = 0;
    await new Promise((res) => { const tick = (ts) => { if (!t0) t0 = ts; const u = Math.min(1, (ts - t0) / 600); overlay(1 - Math.pow(1 - u, 3)); u < 1 ? requestAnimationFrame(tick) : res(); }; requestAnimationFrame(tick); });
    document.dispatchEvent(new Event("hero:done"));
  };
  overlay(0);
  new ResizeObserver(() => { smooth = null; drawn && overlay(lastP); }).observe(frame);
  intro();
}
