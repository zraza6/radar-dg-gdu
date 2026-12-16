// CFAR: power across range bins, the adaptive threshold, detections. Same detector maths as before.
import { $, C, FONT_TEXT, segmented, range, fitCanvas, mulberry32, crisp } from "./core.js";

const NB = 200, TARGETS = [[48, 15], [53, 12], [100, 10], [160, 20]];
const EXPLAIN = {
  CA: "Cell averaging: the threshold is the mean of the training cells around each cell. Simple and optimal in uniform noise, but two close targets hide each other.",
  GO: "Greatest of: averages each side separately and keeps the larger. Holds at a clutter edge, at the cost of missing weak targets beside strong ones.",
  OS: "Ordered statistic: sorts the training cells and takes one rank. Robust to close targets, a little less sensitive in plain noise.",
};

export function initCfar() {
  const c = $("#cfarC"), K = { type: "CA", g: 2, n: 12, p: 4, seed: 7, sig: null };
  segmented($("#cfType"), [["CA", "Cell averaging"], ["GO", "Greatest of"], ["OS", "Ordered statistic"]], "CA", (k) => { K.type = k; draw(); });
  range($("#cfG"), $("#cfGO"), (v) => String(v), (v) => { K.g = v; draw(); });
  range($("#cfN"), $("#cfNO"), (v) => `${v} per side`, (v) => { K.n = v; draw(); });
  range($("#cfP"), $("#cfPO"), (v) => `10⁻${String(v).replace(".5", "½")}`.replace("10⁻2", "10⁻²").replace("10⁻3", "10⁻³").replace("10⁻4", "10⁻⁴").replace("10⁻5", "10⁻⁵").replace("10⁻6", "10⁻⁶"), (v) => { K.p = v; draw(); });
  $("#cfNew").addEventListener("click", () => { K.seed++; K.sig = null; draw(); });

  function gen() {
    const rnd = mulberry32(K.seed), s = new Float64Array(NB), floor = (b) => (b >= 130 ? 12 : 0);
    for (let b = 0; b < NB; b++) { let u = 0; while (!u) u = rnd(); s[b] = Math.pow(10, floor(b) / 10) * -Math.log(u); }
    for (const [b, snr] of TARGETS) { const p = Math.pow(10, (snr + floor(b)) / 10); s[b] += p; s[b - 1] += p * 0.2; s[b + 1] += p * 0.2; }
    K.sig = s;
  }
  function osAlpha(N, k, pfa) { let lo = 0, hi = 1e4; for (let it = 0; it < 80; it++) { const a = (lo + hi) / 2; let p = 1; for (let i = 0; i < k; i++) p *= (N - i) / (N - i + a); p > pfa ? (lo = a) : (hi = a); } return (lo + hi) / 2; }

  function draw() {
    if (!K.sig) gen();
    $("#cfExplain").textContent = EXPLAIN[K.type];
    const { x, w, h } = fitCanvas(c), s = K.sig, pfa = Math.pow(10, -K.p), N = 2 * K.n, g = K.g;
    const th = new Float64Array(NB).fill(NaN), det = [];
    const aCA = N * (Math.pow(pfa, -1 / N) - 1), k = Math.max(1, Math.round(0.75 * N)), aOS = osAlpha(N, k, pfa), aGO = K.n * (Math.pow(pfa / 2, -1 / K.n) - 1);
    for (let b = g + K.n; b < NB - g - K.n; b++) {
      const Lw = [], Rw = []; for (let j = 1; j <= K.n; j++) { Lw.push(s[b - g - j]); Rw.push(s[b + g + j]); }
      const sum = (a) => a.reduce((q, v) => q + v, 0);
      let t;
      if (K.type === "CA") t = aCA * (sum(Lw) + sum(Rw)) / N;
      else if (K.type === "GO") t = aGO * Math.max(sum(Lw), sum(Rw)) / K.n;
      else { const all = Lw.concat(Rw).sort((a, v) => a - v); t = aOS * all[k - 1]; }
      th[b] = t; if (s[b] > t) det.push(b);
    }
    const isT = (b) => TARGETS.some(([t]) => Math.abs(t - b) <= 1);
    const hits = TARGETS.filter(([t]) => det.some((b) => Math.abs(b - t) <= 1)).length, fa = det.filter((b) => !isT(b)).length;
    $("#kH").textContent = hits; $("#kM").textContent = TARGETS.length - hits; $("#kF").textContent = fa;

    // chart: one axis, thin lines, direct labels, everything inside the safe area
    const S = Math.max(16, Math.min(w, h) * 0.06), L = S + 34, Rr = w - S, T = S + 8, B = h - S - 24;
    const db = (v) => 10 * Math.log10(v + 1e-9), lo = -10, hi = 45;
    const Y = (v) => B - (Math.max(lo, Math.min(hi, db(v))) - lo) / (hi - lo) * (B - T), X = (b) => L + (b / (NB - 1)) * (Rr - L);
    x.clearRect(0, 0, w, h); x.font = `500 13px ${FONT_TEXT}`; x.textBaseline = "middle";
    for (let d = 0; d <= 40; d += 20) { const y = crisp(B - (d - lo) / (hi - lo) * (B - T)); x.strokeStyle = "rgba(47,66,85,.7)"; x.lineWidth = 1; x.beginPath(); x.moveTo(L, y); x.lineTo(Rr, y); x.stroke(); x.fillStyle = C.ink3; x.textAlign = "right"; x.fillText(`${d} dB`, L - 8, y); }
    x.textAlign = "left"; x.fillStyle = C.ink3; x.fillText("range bin →", L, B + 18);
    x.fillStyle = "rgba(255,138,102,0.07)"; x.fillRect(X(130), T, X(NB - 1) - X(130), B - T);
    x.fillStyle = C.ink3; x.fillText("clutter edge", Math.min(X(132), Rr - 90), T + 10);
    x.strokeStyle = C.n1; x.lineWidth = 1.25; x.beginPath(); for (let b = 0; b < NB; b++) b ? x.lineTo(X(b), Y(s[b])) : x.moveTo(X(b), Y(s[b])); x.stroke();
    x.strokeStyle = C.camera; x.lineWidth = 2; x.beginPath(); let on = false;
    for (let b = 0; b < NB; b++) { if (isNaN(th[b])) { on = false; continue; } on ? x.lineTo(X(b), Y(th[b])) : x.moveTo(X(b), Y(th[b])); on = true; }
    x.stroke();
    // direct label on the threshold line
    const lb = Math.round(NB * 0.33); if (!isNaN(th[lb])) { x.fillStyle = C.camera; x.fillText("threshold", X(lb) + 6, Math.max(T + 10, Y(th[lb]) - 12)); }
    for (const [t] of TARGETS) { x.fillStyle = C.ink1; x.beginPath(); x.moveTo(X(t), B - 1); x.lineTo(X(t) - 5, B + 8); x.lineTo(X(t) + 5, B + 8); x.closePath(); x.fill(); }
    for (const b of det) { const ok = isT(b); x.fillStyle = ok ? C.ok : C.bad; x.beginPath(); x.arc(X(b), Y(s[b]), 4.5, 0, Math.PI * 2); x.fill(); if (!ok) { x.strokeStyle = C.s0; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(b) - 2.5, Y(s[b]) - 2.5); x.lineTo(X(b) + 2.5, Y(s[b]) + 2.5); x.stroke(); } }
  }
  new ResizeObserver(draw).observe(c);
}
