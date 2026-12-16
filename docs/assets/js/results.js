// Results: the 66 -> 93 roll, grouped bars per held-out domain (small multiples on phones),
// a data table, confusion matrices and GDU gate usage. All numbers from docs/assets/results.js.
import { $, C, FONT_TEXT, reduced, once, odometer, sweep, animate } from "./core.js";

const MODELS = [["erm", "Standard (ERM)"], ["gdu", "Gated Domain Units"], ["erm+rand", "Standard + weather physics"], ["gdu+rand", "GDU + weather physics"]];
const DNAME = { A_clear: "Clear", B_rain: "Rain", C_hires: "High resolution", D_interf: "Interference", E_urban: "Urban" };
const colour = () => ({ erm: C.n1, gdu: C.n2, "erm+rand": C.ours, "gdu+rand": C.n3 });

export function initResults() {
  const Rz = window.RADAR_RESULTS; if (!Rz) return;
  const col = colour();
  // ---- big number
  const odoEl = $("#odo"), odo = odometer(odoEl, 2), from = Math.round(Rz.models.erm.B_rain.mean), to = Math.round(Rz.models["erm+rand"].B_rain.mean);
  odo.show(from);
  once(odoEl, () => odo.roll(from, to, 1400), 0.6);

  // ---- legend
  $("#resLegend").innerHTML = MODELS.map(([k, n]) => `<span><span class="legend-dot" style="background:${col[k]}"></span>${n}</span>`).join("");

  // ---- desktop grouped bars (SVG, drawn in code)
  const svg = $("#resBars"), doms = Rz.domains.map((d) => d.name);
  function drawBars() {
    const W = svg.parentElement.clientWidth || 1000, H = 360, padL = 44, padR = 8, padT = 28, padB = 44;
    const gw = (W - padL - padR) / doms.length, bw = Math.min(28, (gw - 28) / 4), Y = (v) => padT + (1 - v / 100) * (H - padT - padB);
    let s = `<g font-family='${FONT_TEXT.replace(/"/g, "")}' font-size="13">`;
    for (const v of [25, 50, 75, 100]) s += `<line x1="${padL}" x2="${W - padR}" y1="${Math.round(Y(v)) + 0.5}" y2="${Math.round(Y(v)) + 0.5}" stroke="${C.line}" stroke-opacity="${v === 25 ? 1 : 0.5}"/><text x="${padL - 10}" y="${Math.round(Y(v)) + 4}" text-anchor="end" fill="${C.ink3}">${v}%</text>`;
    s += `<text x="${W - padR}" y="${Math.round(Y(25)) - 8}" text-anchor="end" fill="${C.ink3}">chance</text>`;
    doms.forEach((d, i) => {
      const gx = padL + i * gw + (gw - 4 * bw - 3 * 6) / 2;
      MODELS.forEach(([k], j) => {
        const v = Rz.models[k][d].mean, x = Math.round(gx + j * (bw + 6)), y = Math.round(Y(v)), hh = Math.round(Y(0) - Y(v));
        s += `<rect class="bar ${k === "erm+rand" ? "ours" : ""}" x="${x}" y="${y}" width="${Math.round(bw)}" height="${hh}" rx="3" fill="${col[k]}" style="transform-origin:${x}px ${Math.round(Y(0))}px"><title>${MODELS[j][1]}, ${DNAME[d]}: ${v.toFixed(1)}%</title></rect>`;
        if (k === "erm+rand" || k === "erm") s += `<text x="${x + bw / 2}" y="${y - 8}" text-anchor="middle" fill="${k === "erm+rand" ? C.ours : C.ink2}" font-weight="600" style="font-variant-numeric:tabular-nums">${Math.round(v)}</text>`;
      });
      s += `<text x="${Math.round(padL + i * gw + gw / 2)}" y="${H - padB + 24}" text-anchor="middle" fill="${C.ink1}" font-weight="550">${DNAME[d]}</text>`;
    });
    s += `</g><rect id="resSweep" x="0" y="0" width="${W * 0.18}" height="${H - padB}" fill="url(#sweepGrad)" opacity="0"/><defs><linearGradient id="sweepGrad"><stop offset="0" stop-color="${C.radar}" stop-opacity="0"/><stop offset=".9" stop-color="${C.radar}" stop-opacity=".22"/><stop offset="1" stop-color="${C.radar}" stop-opacity="0"/></linearGradient></defs>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = s;
    if (!built) svg.querySelectorAll(".bar").forEach((b) => b.style.transform = "scaleY(0)");
  }
  let built = false;
  drawBars(); new ResizeObserver(() => drawBars()).observe(svg.parentElement);
  // the chart builds domain by domain; the physics-trained bars grow behind a sweep
  once(svg, () => {
    built = true;
    const bars = [...svg.querySelectorAll(".bar")];
    if (reduced.matches) { bars.forEach((b) => (b.style.transform = "")); return; }
    bars.forEach((b, i) => {
      const dom = Math.floor(i / 4), ours = b.classList.contains("ours");
      b.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: ours ? 900 : 520, delay: dom * 140 + (ours ? 300 : (i % 4) * 40), easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" })
        .finished.then((a) => { b.style.transform = ""; a.cancel(); });
    });
    const band = svg.querySelector("#resSweep"), W = +svg.getAttribute("viewBox").split(" ")[2];
    band.animate([{ opacity: 1, transform: `translateX(${-W * 0.18}px)` }, { opacity: 1, transform: `translateX(${W}px)` }], { duration: 1400, delay: 200, easing: "cubic-bezier(0.45, 0.05, 0.25, 1)" });
  }, 0.4);

  // ---- phone small multiples
  $("#resMult").innerHTML = doms.map((d) => `<div class="mult"><h3>${DNAME[d]}<small>${Rz.domains.find((q) => q.name === d).desc}</small></h3>${MODELS.map(([k, n]) => {
    const v = Rz.models[k][d].mean;
    return `<div class="mrow"><span>${n}</span><em>${v.toFixed(1)}%</em><span class="track"><i style="background:${col[k]};transform:scaleX(${(v / 100).toFixed(3)})"></i></span></div>`;
  }).join("")}</div>`).join("");

  // ---- data table
  $("#resTable").innerHTML = `<caption class="sr-only">Accuracy on the held-out domain, mean ± standard deviation over ${Rz.seeds} seeds</caption><thead><tr><th scope="col">Held-out domain</th>${MODELS.map(([, n]) => `<th scope="col">${n}</th>`).join("")}</tr></thead><tbody>${doms.map((d) => `<tr><th scope="row">${DNAME[d]}</th>${MODELS.map(([k]) => `<td>${Rz.models[k][d].mean.toFixed(1)} ± ${Rz.models[k][d].std.toFixed(1)}</td>`).join("")}</tr>`).join("")}
    <tr><th scope="row">Mean</th>${MODELS.map(([k]) => `<td>${Rz.summary[k].mean.toFixed(1)}</td>`).join("")}</tr><tr><th scope="row">Worst domain</th>${MODELS.map(([k]) => `<td>${Rz.summary[k].worst.toFixed(1)}</td>`).join("")}</tr></tbody>`;

  // ---- confusion matrices on unseen rain
  const cm = (k) => {
    const M = Rz.models[k].B_rain.confusion;
    let h = `<div><h3 class="t-h3" style="font-size:17px;margin-bottom:10px">${MODELS.find((m) => m[0] === k)[1]}: ${Rz.models[k].B_rain.mean.toFixed(1)}%</h3><div class="cm" role="table" aria-label="Confusion matrix"><div class="h"></div>${Rz.classes.map((c) => `<div class="h">${c}</div>`).join("")}`;
    M.forEach((row, i) => { const s = row.reduce((a, v) => a + v, 0); h += `<div class="h" style="text-align:left">${Rz.classes[i]}</div>` + row.map((v, j) => { const p = v / s, bg = i === j ? `rgba(74,211,158,${0.12 + 0.7 * p})` : `rgba(255,100,116,${p * 0.85})`; return `<div style="background:${bg};color:${p > 0.5 ? "#0F1720" : "#F1F4F7"}">${Math.round(p * 100)}</div>`; }).join(""); });
    return h + "</div></div>";
  };
  $("#cmPair").innerHTML = cm("erm") + cm("erm+rand");

  // ---- gate usage
  if (Rz.gates) $("#gateTable").innerHTML = `<caption class="sr-only">Mean gate weight per unit on the held-out domain</caption><thead><tr><th scope="col">Held-out domain</th>${[1, 2, 3, 4, 5].map((u) => `<th scope="col">Unit ${u}</th>`).join("")}</tr></thead><tbody>${Object.entries(Rz.gates).map(([d, g]) => `<tr><th scope="row">${DNAME[d]}</th>${g.map((v) => `<td><span style="display:inline-block;width:${Math.round(v * 120)}px;height:6px;border-radius:3px;background:${C.n2};margin-right:8px;vertical-align:middle"></span>${v.toFixed(2)}</td>`).join("")}</tr>`).join("")}</tbody>`;
}
