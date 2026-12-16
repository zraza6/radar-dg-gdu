// The lab: the repo's FMCW simulator (radar.js) and the two trained CNNs, int8, in the browser.
// The map updates at 12 fps; Run sweeps across it, then both verdicts appear 120 ms apart.
import { $, C, reduced, segmented, range, loop, sweep, animate, icon, once } from "./core.js";

const DOMS = [["A_clear", "Clear"], ["B_rain", "Rain"], ["C_hires", "High resolution"], ["D_interf", "Interference"], ["E_urban", "Urban"]];
const NAMES = { car: "Car", pedestrian: "Pedestrian", cyclist: "Cyclist", static: "Static" };

// colour ramp on brand colours: night -> deep blue -> radar -> white
const RAMP = [[15, 23, 32], [20, 52, 92], [36, 110, 170], [92, 200, 255], [200, 236, 255], [255, 255, 255]];
function ramp(v) { const p = Math.max(0, Math.min(1, v)) * (RAMP.length - 1), i = Math.floor(p), f = p - i, a = RAMP[i], b = RAMP[Math.min(RAMP.length - 1, i + 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }

export function initLab() {
  const R = window.RadarLab; if (!R) return;
  const L = { cls: "pedestrian", dom: "B_rain", rain: 25, seed: 1234, t: 0, g: R.RNG(5), models: null, runs: 0, okStd: 0, okRob: 0, busy: false, raw: null };
  const status = $("#lStatus"), runBtn = $("#lRun");

  segmented($("#lTarget"), R.CLASSES.map((c) => [c, NAMES[c]]), L.cls, (k) => { L.cls = k; newSample(); });
  segmented($("#lDomain"), DOMS, L.dom, (k) => { L.dom = k; rainCtl.input.disabled = k !== "B_rain"; newSample(); });
  const rainIn = $("#lRain");
  const rainCtl = { input: rainIn, ...range(rainIn, $("#lRainO"), (v) => `${v} mm/h`, (v) => { L.rain = v; L.obj = R.makeObject(L.cls, dom(), L.seed); }) };

  function dom() {
    const d = { ...R.DOMAINS[L.dom] };
    if (L.dom === "B_rain") { const k = L.rain / 25; d.rain = Math.max(1, Math.round(30 * Math.pow(k, 0.6))); d.att = 5 * Math.pow(k, 0.72); }
    return d;
  }
  function newSample() { L.seed = (L.seed * 9301 + 49297) % 233280; L.obj = R.makeObject(L.cls, dom(), L.seed); L.g = R.RNG(L.seed); }
  newSample();
  $("#lNew").addEventListener("click", newSample);

  // ---- map
  const cv = $("#labMap"), small = document.createElement("canvas"); small.width = small.height = 32;
  const sx = small.getContext("2d"), img = sx.createImageData(32, 32);
  function drawMap() {
    const raw = R.render(L.obj, dom(), L.g, L.t); L.raw = raw;
    let hi = -Infinity; for (const v of raw) hi = Math.max(hi, v);
    const sorted = Float32Array.from(raw).sort(), med = sorted[512];
    for (let n = 0; n < 32; n++) for (let m = 0; m < 32; m++) {
      const [r, g, b] = ramp(Math.pow(Math.max(0, (raw[n * 32 + m] - med) / (hi - med)), 0.8)), o = ((31 - n) * 32 + m) * 4;
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
    sx.putImageData(img, 0, 0);
    const rect = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), W = Math.round(rect.width * d);
    if (cv.width !== W) { cv.width = W; cv.height = W; }
    const x = cv.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(small, 0, 0, W, W);
    // faint grid every 8 cells, aligned to device pixels
    x.strokeStyle = "rgba(241,244,247,0.06)"; x.lineWidth = 1;
    for (let i = 8; i < 32; i += 8) { const p = Math.round(i / 32 * W) + 0.5; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, W); x.moveTo(0, p); x.lineTo(W, p); x.stroke(); }
  }
  loop($("#mapWrap"), () => { if (!L.busy && !reduced.matches) L.t += 3; drawMap(); }, { fps: 12 });
  drawMap();

  // ---- models: loaded only when the lab comes near the viewport
  function loadModels() {
    if (L.models || L.loading) return; L.loading = true;
    const s = document.createElement("script"); s.src = "assets/models.js"; s.async = true;
    s.onload = () => {
      const D = window.RADAR_MODELS;
      L.models = { std: R.loadModel(D.models.standard), rob: R.loadModel(D.models.robust) };
      runBtn.disabled = false; status.textContent = "Model loaded. Pick a target and a domain, then press Run.";
    };
    s.onerror = () => { status.textContent = "The model could not load. Check your connection and reload the page."; L.loading = false; };
    document.head.appendChild(s);
  }
  new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && loadModels()), { rootMargin: "100% 0px" }).observe($("#lab"));

  // ---- verdicts
  function verdict(el, p, truth) {
    const i = p.indexOf(Math.max(...p)), cls = R.CLASSES[i], ok = cls === truth;
    const box = el.querySelector(".cls"), old = box.querySelector("span"), name = NAMES[cls];
    el.classList.remove("empty", "ok", "bad"); el.classList.add(ok ? "ok" : "bad");
    if (old.textContent !== name) {
      const nu = document.createElement("span"); nu.textContent = name; box.appendChild(nu);
      if (!reduced.matches && old.textContent !== "–") {
        animate(old, [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-100%)", opacity: 0 }], { duration: 240 }).finished.then(() => old.remove());
        animate(nu, [{ transform: "translateY(100%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 240 });
      } else old.remove();
    }
    el.querySelector(".conf i").style.transform = `scaleX(${p[i].toFixed(3)})`;
    el.querySelector(".st").innerHTML = `<span class="state ${ok ? "ok" : "bad"}">${icon(ok ? "i-ok" : "i-bad")}${ok ? "Correct" : "Wrong"}</span>`;
    el.querySelector(".pc").textContent = `${Math.round(p[i] * 100)}% confident`;
    if (!reduced.matches) {
      if (ok) el.animate([{ transform: "scale(.9)" }, { transform: "scale(1.02)", offset: 0.6 }, { transform: "none" }], { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      else el.animate([{ transform: "none" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 360, easing: "ease-in-out" });
    }
    return { cls, ok, conf: p[i] };
  }

  runBtn.addEventListener("click", async () => {
    if (!L.models || L.busy) return;
    L.busy = true; runBtn.disabled = true;
    await sweep(null, $("#labBand"), { duration: 900 });
    const x = R.normalize(L.raw);
    const ps = R.softmax(R.infer(L.models.std, x)), pr = R.softmax(R.infer(L.models.rob, x));
    const a = verdict($("#vStd"), ps, L.cls);
    await new Promise((r) => setTimeout(r, reduced.matches ? 0 : 120));
    const b = verdict($("#vRob"), pr, L.cls);
    L.runs++; L.okStd += a.ok; L.okRob += b.ok;
    $("#lTally").textContent = `This session: standard ${L.okStd} of ${L.runs} correct, physics-trained ${L.okRob} of ${L.runs} correct.`;
    $("#lLive").textContent = `Standard model: ${NAMES[a.cls].toLowerCase()}, ${a.ok ? "correct" : "wrong"}. Physics-trained model: ${NAMES[b.cls].toLowerCase()}, ${b.ok ? "correct" : "wrong"}.`;
    L.busy = false; runBtn.disabled = false;
  });
  // keyboard: Enter anywhere in the controls runs
  $("#lab").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input[type=range]")) runBtn.click(); });
}
