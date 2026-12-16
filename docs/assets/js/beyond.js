// Vital signs from radar phase: chest motion and the phase it produces at 24, 60 or 77 GHz.
import { $, C, FONT_TEXT, segmented, range, fitCanvas, loop, reduced, crisp } from "./core.js";

export function initBeyond() {
  const c = $("#vit"), V = { b: 14, h: 72, f: 60 };
  range($("#vB"), $("#vBO"), (v) => `${v} breaths/min`, (v) => (V.b = v));
  range($("#vH"), $("#vHO"), (v) => `${v} beats/min`, (v) => (V.h = v));
  segmented($("#vF"), [["24", "24 GHz"], ["60", "60 GHz"], ["77", "77 GHz"]], "60", (k) => (V.f = +k));
  const disp = (t) => 1.0 * Math.sin((2 * Math.PI * V.b / 60) * t) + 0.1 * Math.sin((2 * Math.PI * V.h / 60) * t); // mm
  let t = 0;
  loop(c, (dt) => {
    if (!reduced.matches) t += dt;
    const { x, w, h } = fitCanvas(c), S = Math.max(16, Math.min(w, h) * 0.06), lam = 300 / V.f, span = 10;
    x.clearRect(0, 0, w, h); x.font = `500 13px ${FONT_TEXT}`; x.textBaseline = "alphabetic";
    const rows = [["Chest motion", "mm", disp, 1.15, C.ink1], [`Radar phase at ${V.f} GHz`, "rad", (q) => (4 * Math.PI * disp(q)) / lam, (4 * Math.PI * 1.15) / lam, C.radar]];
    rows.forEach(([lab, unit, f, amp, col], i) => {
      const block = (h - 2 * S) / 2, hh = (block - 34) / 2 * 0.9, y0 = Math.round(S + i * block + 30 + hh);
      x.strokeStyle = C.line; x.lineWidth = 1; x.beginPath(); x.moveTo(S, crisp(y0)); x.lineTo(w - S, crisp(y0)); x.stroke();
      x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
      for (let px = 0; px <= w - 2 * S; px += 2) { const q = t - span + (px / (w - 2 * S)) * span, v = f(q) / amp; px ? x.lineTo(S + px, y0 - v * hh) : x.moveTo(S, y0 - v * hh); }
      x.stroke();
      x.fillStyle = C.ink2; x.fillText(`${lab}, peak about ${amp.toFixed(1)} ${unit}`, S, Math.round(y0 - hh - 14));
    });
    x.fillStyle = C.ink3; x.textAlign = "right"; x.fillText("last 10 s", w - S, Math.round(S + 16)); x.textAlign = "left";
  }, { fps: 30 });
}
