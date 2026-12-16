// How a radar sees: chirp -> range-Doppler map -> network. Pinned on desktop (one stage, three
// steps); stacked cards on phones, each animating once when 60% visible.
import { $, $$, C, FONT_TEXT, reduced, fitCanvas, loop, once, isDesktop } from "./core.js";

const RAMP = [[15, 23, 32], [20, 52, 92], [36, 110, 170], [92, 200, 255], [200, 236, 255], [255, 255, 255]];
function ramp(v) { const p = Math.max(0, Math.min(1, v)) * (RAMP.length - 1), i = Math.floor(p), f = p - i, a = RAMP[i], b = RAMP[Math.min(RAMP.length - 1, i + 1)]; return `rgb(${a.map((q, k) => Math.round(q + (b[k] - q) * f)).join(",")})`; }

let maps = null; // two real maps from the simulator: clear and rain
function makeMaps() {
  const R = window.RadarLab; if (!R) return null;
  const out = {};
  for (const [k, d] of [["clear", R.DOMAINS.A_clear], ["rain", R.DOMAINS.B_rain]]) {
    const frames = [];
    const obj = R.makeObject("pedestrian", d, 77), g = R.RNG(3);
    for (let t = 0; t < 24; t++) {
      const raw = R.render(obj, d, g, t * 3); let hi = -Infinity; for (const v of raw) hi = Math.max(hi, v);
      const med = Float32Array.from(raw).sort()[512];
      frames.push(Array.from(raw, (v) => Math.pow(Math.max(0, (v - med) / (hi - med)), 0.8)));
    }
    out[k] = frames;
  }
  return out;
}

function label(x, text, X, Y, col = C.ink2, align = "left") { x.fillStyle = col; x.font = `500 13px ${FONT_TEXT}`; x.textAlign = align; x.textBaseline = "middle"; x.fillText(text, Math.round(X), Math.round(Y)); }

function drawChirp(x, w, h, t, hold) {
  const S = Math.max(16, Math.min(w, h) * 0.06) + 8, X0 = S + 8, X1 = w - S, Y0 = S + 12, Y1 = h - S - 22;
  x.strokeStyle = C.line; x.lineWidth = 1;
  x.beginPath(); x.moveTo(Math.round(X0) + 0.5, Y0); x.lineTo(Math.round(X0) + 0.5, Y1); x.lineTo(X1, Math.round(Y1) + 0.5); x.stroke();
  label(x, "frequency", X0 + 8, Y0, C.ink3); label(x, "time", X1, Y1 + 16, C.ink3, "right");
  const per = (X1 - X0) / 3.2, delay = per * 0.16, shift = (Y1 - Y0) * 0.06, head = hold ? Math.min(X1, X0 + t * 90) : X0 + ((t * 70) % (X1 - X0));
  const saw = (px, off, dy) => { const u = ((px - X0 - off) % per + per) % per / per; return Y1 - 8 - u * (Y1 - Y0 - 24) - dy; };
  for (const [off, dy, col, w0, dash] of [[0, 0, C.radar, 2, []], [delay, shift, C.ink1, 1.5, [5, 5]]]) {
    x.strokeStyle = col; x.lineWidth = w0; x.setLineDash(dash); x.beginPath();
    let prev = null;
    for (let px = X0 + off; px <= Math.min(head, X1); px += 1.5) { const y = saw(px, off, dy); if (prev !== null && y > prev + 10) x.moveTo(px, y); else px === X0 + off ? x.moveTo(px, y) : x.lineTo(px, y); prev = y; }
    x.stroke(); x.setLineDash([]);
  }
  // annotate one chirp: delay and shift
  if (head > X0 + per * 1.6) {
    const ax = X0 + per * 1.35, yTx = saw(ax, 0, 0), yRx = saw(ax, delay, shift);
    x.strokeStyle = C.ink2; x.lineWidth = 1; x.beginPath(); x.moveTo(ax, yTx); x.lineTo(ax, yRx); x.stroke();
    const lx = Math.round(Math.min(ax + 12, X1 - 128)), ly = Math.round((yTx + yRx) / 2);
    x.fillStyle = "rgba(15,23,32,0.88)"; x.beginPath(); x.roundRect ? x.roundRect(lx - 8, ly - 22, 132, 44, 8) : x.rect(lx - 8, ly - 22, 132, 44); x.fill();
    label(x, "delay → distance", lx, ly - 9, C.ink1);
    label(x, "shift → speed", lx, ly + 10, C.ink2);
  }
  label(x, "sent", X0 + 10, Y1 - 24, C.radar); label(x, "echo", X0 + delay + 10, Y1 - 8, C.ink1);
}

function drawMap(x, w, h, t) {
  if (!maps) maps = makeMaps(); if (!maps) return;
  const rainy = Math.floor(t / 2.8) % 2 === 1, F = maps[rainy ? "rain" : "clear"][Math.floor(t * 12) % 24];
  const S = Math.max(16, Math.min(w, h) * 0.06), size = Math.min(w - 2 * S, h - 2 * S - 40), x0 = Math.round((w - size) / 2), y0 = Math.round(S + 8), cell = size / 32;
  for (let n = 0; n < 32; n++) for (let m = 0; m < 32; m++) { x.fillStyle = ramp(F[n * 32 + m]); x.fillRect(Math.floor(x0 + m * cell), Math.floor(y0 + (31 - n) * cell), Math.ceil(cell), Math.ceil(cell)); }
  x.strokeStyle = C.line; x.lineWidth = 1; x.strokeRect(x0 - 0.5, y0 - 0.5, Math.round(size) + 1, Math.round(size) + 1);
  label(x, "← approaching", x0, y0 + size + 18, C.ink3); label(x, "receding →", x0 + size, y0 + size + 18, C.ink3, "right");
  label(x, rainy ? "Pedestrian in rain: a haze of small, slow returns" : "Pedestrian: arms and legs spread across speeds", w / 2, y0 + size + 40 > h - S ? h - S : y0 + size + 40, rainy ? C.ink1 : C.ink2, "center");
}

function drawNet(x, w, h, t) {
  if (!maps) maps = makeMaps(); if (!maps) return;
  const S = Math.max(16, Math.min(w, h) * 0.06) + 4, F = maps.clear[Math.floor(t * 12) % 24], narrow = w < 560;
  const usable = w - 2 * S, pulse = (t * 0.9) % 1;
  // layout: wide = patch | blocks | outputs in one row; narrow = patch + blocks on top, outputs below
  const pw = narrow ? Math.min(usable * 0.34, h * 0.36) : Math.min(usable * 0.26, h * 0.42);
  const rowY = narrow ? S + 8 : h / 2 - pw / 2, px = Math.round(S), py = Math.round(rowY), cell = pw / 32;
  for (let n = 0; n < 32; n++) for (let m = 0; m < 32; m++) { x.fillStyle = ramp(F[n * 32 + m]); x.fillRect(Math.floor(px + m * cell), Math.floor(py + (31 - n) * cell), Math.ceil(cell), Math.ceil(cell)); }
  label(x, "32 × 32 patch", px, py + pw + 16, C.ink3);
  const blocks = [[16, 0.8], [32, 0.6], [64, 0.42]], area = narrow ? usable - pw : usable * 0.42;
  const bw = Math.max(14, area * 0.14), gap = Math.max(18, area * 0.12), bx0 = px + pw + gap;
  blocks.forEach(([ch, s], i) => {
    const bh = pw * s, bx = bx0 + i * (bw + gap), by = py + pw / 2 - bh / 2, lit = Math.abs(pulse * 4 - (i + 1)) < 0.5;
    for (let k = 3; k >= 0; k--) { x.fillStyle = k ? C.s3 : lit ? C.radar : C.s2; x.globalAlpha = k ? 0.6 : 1; x.fillRect(Math.round(bx + k * 4), Math.round(by - k * 4), Math.round(bw), Math.round(bh)); }
    x.globalAlpha = 1; label(x, String(ch), bx + bw / 2, py + pw + 16, C.ink3, "center");
  });
  const P = [["Car", 0.02], ["Pedestrian", 0.94], ["Cyclist", 0.03], ["Static", 0.01]];
  const ox = narrow ? S : bx0 + 3 * (bw + gap) + 8, oy0 = narrow ? py + pw + 44 : h / 2 - 60, rowH = narrow ? 26 : 32;
  const barX = ox + 90, barMax = Math.max(40, w - S - barX - 8);
  P.forEach(([n, p], i) => {
    const y = oy0 + i * rowH, on = n === "Pedestrian";
    label(x, n, ox, y + 4, on ? C.ink1 : C.ink3);
    x.fillStyle = C.s3; x.fillRect(Math.round(barX), Math.round(y), Math.round(barMax), 8);
    x.fillStyle = on ? C.radar : C.n1; x.fillRect(Math.round(barX), Math.round(y), Math.max(2, Math.round(barMax * p * Math.min(1, pulse * 1.6 + (t > 5 ? 1 : 0)))), 8);
  });
  label(x, "illustration of one output", ox, Math.min(h - S, oy0 + 4 * rowH + 6), C.ink3);
}

const DRAW = [drawChirp, drawMap, drawNet];

export function initHow() {
  const stage = $("#howCanvas"), steps = $$(".step");
  let active = 0, tStage = 0;
  // desktop: one pinned stage, the step nearest the middle is active
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { active = +e.target.dataset.step; steps.forEach((s) => s.classList.toggle("active", s === e.target)); tStage = 0; } }), { rootMargin: "-45% 0px -45% 0px" });
  steps.forEach((s) => io.observe(s));
  loop(stage, (dt) => { if (!isDesktop()) return; tStage += reduced.matches ? 0 : dt; const { x, w, h } = fitCanvas(stage); x.clearRect(0, 0, w, h); DRAW[active](x, w, h, reduced.matches ? 30 : tStage, reduced.matches); }, { fps: 30 });
  // phone: each card animates once (6 s) when 60% visible, then holds its last frame
  steps.forEach((s, i) => {
    const c = $("canvas", s); let t = 0, started = false;
    once(s, () => { started = true; }, 0.6);
    let drawnAt = -1, sizeKey = "";
    loop(c, (dt) => {
      if (isDesktop()) return;
      if (started && !reduced.matches && t < 6) t += dt;
      const tt = reduced.matches ? 30 : t, r = c.getBoundingClientRect(), key = r.width + "x" + r.height;
      if (tt === drawnAt && key === sizeKey) return; // holding the last frame: nothing to redraw
      drawnAt = tt; sizeKey = key;
      const { x, w, h } = fitCanvas(c); x.clearRect(0, 0, w, h); DRAW[i](x, w, h, tt, true);
    }, { fps: 30 });
  });
}
