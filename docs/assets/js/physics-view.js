// Physics instrument: a road from 0 to 200 m (wider when the vehicle needs more), sensor bars,
// the stopping distance, and a sentence that rewrites itself. Model: scripts/sensor_weather.py.
import { $, C, FONT_TEXT, segmented, range, fmtM } from "./core.js";
import { linkBudget, fogVis, stopping, VEHICLES } from "./physics.js";

export function initPhysics() {
  const svg = $("#road"), P = { rain: 25, fog: 100, speed: 90, veh: "car" };
  range($("#phRain"), $("#phRainO"), (v) => (v ? `${v} mm/h` : "none"), (v) => { P.rain = v; draw(); });
  range($("#phFog"), $("#phFogO"), (v) => { const V = fogVis(v); return v >= 100 ? "clear" : V >= 1000 ? `${(V / 1000).toFixed(1)} km` : `${Math.round(V)} m`; }, (v) => { P.fog = v; draw(); });
  range($("#phSpeed"), $("#phSpeedO"), (v) => `${v} km/h`, (v) => { P.speed = v; draw(); });
  segmented($("#phVeh"), [["car", "Car"], ["truck", "Truck"], ["train", "Train"]], "car", (k) => { P.veh = k; draw(); });

  function draw() {
    const lb = linkBudget(P.rain, P.fog), w = { rain: P.rain, snow: 0 }, st = stopping(P.veh, P.speed, w).stop;
    const max = st > 200 ? Math.ceil(st / 100) * 100 : 200;
    const W = svg.parentElement.clientWidth || 800, narrow = W < 520, labW = narrow ? 64 : 84, H = narrow ? 210 : 230;
    const x0 = labW + 12, x1 = W - (narrow ? 44 : 56), rowH = 12, rows = [["camera", "Camera", C.camera], ["lidar", "LiDAR", C.lidar], ["radar", "Radar", C.radar]];
    const X = (m) => x0 + Math.min(1, m / max) * (x1 - x0), top = 44;
    let s = `<g font-family='${FONT_TEXT.replace(/"/g, "")}' font-size="${narrow ? 13 : 14}">`;
    // road surface with lane dashes
    s += `<rect x="${x0}" y="${top - 18}" width="${Math.round(x1 - x0)}" height="${3 * 30 + 20}" rx="10" fill="${C.s0}"/>`;
    rows.forEach(([k, n, col], i) => {
      const y = top + i * 30, v = lb[k];
      s += `<text x="0" y="${y + 10}" fill="${C.ink2}">${n}</text>`;
      s += `<rect x="${x0}" y="${y}" width="${Math.round(x1 - x0)}" height="${rowH}" rx="6" fill="${C.s3}"/>`;
      s += `<rect x="${x0}" y="${y}" width="${Math.max(2, Math.round(X(v) - x0))}" height="${rowH}" rx="6" fill="${col}"/>`;
      s += `<text x="${Math.round(X(v)) + 8}" y="${y + 10}" fill="${C.ink1}" font-weight="600" style="font-variant-numeric:tabular-nums">${Math.round(v)} m</text>`;
    });
    // stopping distance
    const sx = Math.round(X(st)) + 0.5, sy0 = top - 26, sy1 = top + 3 * 30 + 6;
    s += `<line x1="${sx}" x2="${sx}" y1="${sy0}" y2="${sy1}" stroke="${C.ink1}" stroke-width="1.5"/>`;
    const lab = `needs ${fmtM(st)} m to stop`, lw = lab.length * (narrow ? 7 : 7.6) + 20;
    const lx = Math.round(Math.min(Math.max(sx - lw / 2, 0), W - lw));
    s += `<rect x="${lx}" y="${sy0 - 30}" width="${Math.round(lw)}" height="26" rx="6" fill="${C.ink1}"/><text x="${lx + lw / 2}" y="${sy0 - 12}" text-anchor="middle" fill="${C.s0}" font-weight="600">${lab}</text>`;
    // ticks
    const step = narrow ? (max > 400 ? 200 : 100) : max > 400 ? 100 : 50;
    for (let m = 0; m <= max; m += step) { const xx = Math.round(X(m)); s += `<text x="${xx}" y="${sy1 + 26}" text-anchor="${m === 0 ? "start" : m === max ? "end" : "middle"}" fill="${C.ink3}">${m}${m === max ? " m" : ""}</text>`; }
    s += `</g>`;
    svg.setAttribute("viewBox", `-2 ${-2} ${W + 4} ${H}`); svg.innerHTML = s.replace(/y="(\d+)"/, (m) => m);
    svg.setAttribute("viewBox", `0 -6 ${W} ${H}`);
    const v = P.speed / 3.6;
    $("#phSentence").innerHTML = `At ${P.rain} mm/h${P.fog < 100 ? ` and ${$("#phFogO").textContent} visibility` : ""}, radar detects at about <b>${Math.round(lb.radar)}</b> m and LiDAR at about <b>${Math.round(lb.lidar)}</b> m. At ${P.speed} km/h that is <b>${(lb.radar / v).toFixed(1)}</b> s versus <b>${(lb.lidar / v).toFixed(1)}</b> s of warning. The ${VEHICLES[P.veh].name.toLowerCase()} needs <b>${fmtM(st)}</b> m to stop.`;
  }
  draw();
  new ResizeObserver(draw).observe(svg.parentElement);
}
