/* radar.js: browser/Node port of radar_dg/sim.py + int8 CNN inference.
   Same signal model and the same network weights as the Python code, so the
   website runs the *actual* trained classifiers live. */
(function (root) {
  "use strict";
  const N = 32, M = 32, CLASSES = ["car", "pedestrian", "cyclist", "static"];
  const TAU = 2 * Math.PI;

  // ---------- RNG ----------
  function RNG(seed) {
    let s = seed >>> 0 || 1;
    const u = () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const r = {
      u, uniform: (a, b) => a + (b - a) * u(),
      int: (a, b) => a + Math.floor(u() * (b - a)),
      normal: (m = 0, sd = 1) => { let x = 0; while (!x) x = u(); return m + sd * Math.sqrt(-2 * Math.log(x)) * Math.cos(TAU * u()); },
      rayleigh: (sc) => { let x = 0; while (!x) x = u(); return sc * Math.sqrt(-2 * Math.log(x)); },
      choice: (arr) => arr[Math.floor(u() * arr.length)],
    };
    return r;
  }

  // ---------- domains ----------
  const DOMAINS = {
    A_clear: { snr: 22, rr: 0.30, vr: 0.40, win: "hann" },
    B_rain: { snr: 22, rr: 0.30, vr: 0.40, win: "hann", rain: 30, att: 5 },
    C_hires: { snr: 18, rr: 0.20, vr: 0.25, win: "blackman" },
    D_interf: { snr: 22, rr: 0.30, vr: 0.40, win: "hann", ip: 0.8, idb: 12 },
    E_urban: { snr: 16, rr: 0.40, vr: 0.50, win: "hamming", mp: 0.6, pn: 0.25 },
  };

  // ---------- object models (velocity profiles as functions of chirp index) ----------
  // each returns [{r, a, v: m => velocity}]
  function car(g) {
    const v0 = g.uniform(-8, 8), L = g.uniform(3.8, 5.0), n = g.int(6, 12), out = [];
    let minI = 0;
    for (let i = 0; i < n; i++) { const r = g.uniform(0, L); out.push({ r, a: g.rayleigh(1) * 3, dv: 0 }); if (r < out[minI].r) minI = i; }
    out[minI].a *= 2;
    for (const o of out) { o.dv = g.normal(0, 0.02); const vv = v0 + o.dv; o.v = () => vv; }
    for (let k = 0; k < 2; k++) {
      const rw = g.uniform(0.6, L - 0.6), ph = g.uniform(0, TAU), f = g.uniform(1, 3);
      out.push({ r: rw, a: 0.5, v: (t) => v0 + 0.6 * Math.abs(v0) * Math.sin(TAU * t / M * f + ph) });
    }
    return out;
  }
  function pedestrian(g) {
    const v0 = g.uniform(-2, 2), f = g.uniform(0.8, 2.2), ph = g.uniform(0, TAU), out = [];
    out.push({ r: 0, a: 1.0, v: (t) => v0 + 0.15 * v0 * Math.sin(TAU * f * t / M * 2 + ph) });
    [[1.2, .35], [1.2, .35], [2.0, .45], [2.0, .45]].forEach(([av, a], k) => {
      const s = k % 2 === 0 ? 1 : -1, sw = (Math.abs(v0) + 0.6) * av * 0.5;
      out.push({ r: g.uniform(-0.2, 0.3), a, v: (t) => v0 + s * sw * Math.sin(TAU * f * t / M + ph) });
    });
    const sc = g.uniform(0.6, 1.2); out.forEach(o => o.a *= sc);
    return out;
  }
  function cyclist(g) {
    const v0 = (g.u() < 0.5 ? -1 : 1) * g.uniform(2.5, 7.0), out = [];
    for (let i = 0; i < 4; i++) { const r = g.uniform(0, 1.7), vv = v0 + g.normal(0, 0.05); out.push({ r, a: 0.9, v: () => vv }); }
    const fp = g.uniform(0.5, 1.5);
    for (const s of [1, -1]) { const r = g.uniform(0.6, 1.0), p = g.uniform(0, 6.28); out.push({ r, a: 0.4, v: (t) => v0 + s * 0.9 * Math.sin(TAU * fp * t / M + p) }); }
    for (const wr of [0.15, 1.55]) for (let i = 0; i < 5; i++) {
      const rho = g.uniform(0.2, 1.0), th = g.uniform(0, TAU), w = g.uniform(0.5, 2.0);
      out.push({ r: wr + g.normal(0, 0.1), a: 0.18, v: (t) => v0 * (1 + rho * Math.cos(th + TAU * w * t / M)) });
    }
    const sc = g.uniform(0.7, 1.3); out.forEach(o => o.a *= sc);
    return out;
  }
  function stat(g) {
    const ve = -g.uniform(0, 8), kind = g.int(0, 2), out = [];
    if (kind === 0) {
      const n = g.int(10, 20), ext = g.uniform(4, 8);
      for (let i = 0; i < n; i++) out.push({ r: g.uniform(0, ext), a: 0, v: null });
      for (const o of out) { const vv = ve * Math.cos(g.uniform(0, 25) * Math.PI / 180); o.v = () => vv; }
      for (const o of out) o.a = g.rayleigh(0.4);
    } else {
      const n = g.int(1, 4);
      for (let i = 0; i < n; i++) out.push({ r: g.uniform(0, 0.4), a: 0, v: () => ve });
      for (const o of out) o.a = g.rayleigh(1.5);
    }
    return out;
  }
  const OBJECTS = { car, pedestrian, cyclist, static: stat };

  // ---------- windows / FFT ----------
  const WIN = {
    hann: (n, L) => 0.5 - 0.5 * Math.cos(TAU * n / (L - 1)),
    hamming: (n, L) => 0.54 - 0.46 * Math.cos(TAU * n / (L - 1)),
    blackman: (n, L) => 0.42 - 0.5 * Math.cos(TAU * n / (L - 1)) + 0.08 * Math.cos(2 * TAU * n / (L - 1)),
  };
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const ang = -TAU / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k), s = Math.sin(ang * k), a = i + k, b = a + len / 2;
        const vr = re[b] * c - im[b] * s, vi = re[b] * s + im[b] * c;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi; } }
  }

  /** Make an object instance (fixed geometry) that can be rendered at any time offset. */
  function makeObject(cls, dom, seed) {
    const g = RNG(seed);
    const sc = OBJECTS[cls](g);
    // bulk Doppler of the ROI: median of initial velocities
    const v0s = sc.map(o => o.v(0)).sort((a, b) => a - b);
    const vb = v0s.length % 2 ? v0s[(v0s.length - 1) / 2] : 0.5 * (v0s[v0s.length / 2 - 1] + v0s[v0s.length / 2]);
    const jit = g.uniform(-1, 1) * dom.vr;
    let rmin = Infinity, rmax = -Infinity; sc.forEach(o => { rmin = Math.min(rmin, o.r); rmax = Math.max(rmax, o.r); });
    const ext = (rmax - rmin) / dom.rr, off = dom.rr * g.uniform(2, Math.max(2.5, N - ext - 3));
    sc.forEach(o => { o.r = o.r - rmin + off; o.phi = g.uniform(0, TAU); });
    return { cls, sc, vb, jit };
  }

  /** Render one frame: complex cube -> log-magnitude range-Doppler map (Float32Array N*M, row = range). */
  function render(obj, dom, g, tOff = 0) {
    const re = Array.from({ length: N }, () => new Float64Array(M)), im = Array.from({ length: N }, () => new Float64Array(M));
    const att = Math.pow(10, -(dom.att || 0) / 20);
    for (const o of obj.sc) {
      let ph = o.phi; const a = o.a * att, fr = (o.r / dom.rr) / N;
      for (let m = 0; m < M; m++) {
        const v = o.v(m + tOff) - obj.vb + obj.jit;
        ph += TAU * (v / dom.vr) / M;
        for (let n = 0; n < N; n++) { const p = TAU * fr * n + ph; re[n][m] += a * Math.cos(p); im[n][m] += a * Math.sin(p); }
      }
    }
    if (dom.rain) for (let k = 0; k < dom.rain; k++) {
      const rr = g.uniform(0, N * dom.rr), vv = g.normal(0, 1.5), aa = g.rayleigh(0.09);
      const fr = rr / dom.rr / N, fd = vv / dom.vr / M;
      for (let n = 0; n < N; n++) for (let m = 0; m < M; m++) { const p = TAU * (fr * n + fd * m); re[n][m] += aa * Math.cos(p); im[n][m] += aa * Math.sin(p); }
    }
    if (dom.mp) {
      const extra = g.uniform(1, 3), amp = dom.mp * g.uniform(0.5, 1), p0 = g.uniform(0, 6.28);
      for (let n = 0; n < N; n++) { const p = TAU * (extra / dom.rr / N) * n + p0, c = amp * Math.cos(p), s = amp * Math.sin(p);
        for (let m = 0; m < M; m++) { const r = re[n][m], i = im[n][m]; re[n][m] = r + r * c - i * s; im[n][m] = i + r * s + i * c; } }
    }
    if (dom.pn) for (let m = 0; m < M; m++) { const p = g.normal(0, dom.pn), c = Math.cos(p), s = Math.sin(p);
      for (let n = 0; n < N; n++) { const r = re[n][m], i = im[n][m]; re[n][m] = r * c - i * s; im[n][m] = r * s + i * c; } }
    const np = Math.pow(10, -dom.snr / 10) * N, ns = Math.sqrt(np / 2);
    for (let n = 0; n < N; n++) for (let m = 0; m < M; m++) { re[n][m] += ns * g.normal(); im[n][m] += ns * g.normal(); }
    if (dom.ip && g.u() < dom.ip) {
      const ph = g.uniform(0.1, 0.35), bs = Math.sqrt(np * Math.pow(10, dom.idb / 10) / 2);
      for (let m = 0; m < M; m++) if (g.u() < ph) { const sc = g.uniform(0.5, 1.5);
        for (let n = 0; n < N; n++) { const w = WIN.hann(n, N) * sc; re[n][m] += bs * g.normal() * w; im[n][m] += bs * g.normal() * w; } }
    }
    // window + 2D FFT
    const w = WIN[dom.win];
    for (let n = 0; n < N; n++) for (let m = 0; m < M; m++) { const k = w(n, N) * w(m, M); re[n][m] *= k; im[n][m] *= k; }
    for (let n = 0; n < N; n++) fft(re[n], im[n]);
    const out = new Float32Array(N * M), cr = new Float64Array(N), ci = new Float64Array(N);
    for (let m = 0; m < M; m++) {
      for (let n = 0; n < N; n++) { cr[n] = re[n][m]; ci[n] = im[n][m]; }
      fft(cr, ci);
      const ms = (m + M / 2) % M;
      for (let n = 0; n < N; n++) out[n * M + ms] = 20 * Math.log10(Math.hypot(cr[n], ci[n]) + 1e-6);
    }
    return out;
  }

  function normalize(x) {
    const s = Float32Array.from(x).sort(), L = s.length, med = L % 2 ? s[(L - 1) / 2] : 0.5 * (s[L / 2 - 1] + s[L / 2]);
    const o = new Float32Array(L);
    for (let i = 0; i < L; i++) o[i] = Math.min(4, Math.max(-1, (x[i] - med) / 20));
    return o;
  }

  // ---------- int8 CNN ----------
  function dec(b64, T) {
    const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
    const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new T(u8.buffer);
  }
  function loadModel(layers) {
    return layers.map(L => {
      if (L.type === "maxpool2") return L;
      const q = dec(L.w, Int8Array), sc = dec(L.scale, Float32Array), b = dec(L.b, Float32Array);
      const per = q.length / sc.length, w = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) w[i] = q[i] * sc[Math.floor(i / per)];
      return Object.assign({}, L, { W: w, B: b });
    });
  }
  function infer(model, x) { // x: Float32Array 1*32*32
    let C = 1, H = 32, Wd = 32, a = x;
    for (const L of model) {
      if (L.type === "conv3x3_relu") {
        const o = new Float32Array(L.cout * H * Wd);
        for (let co = 0; co < L.cout; co++) {
          const ob = co * H * Wd, bias = L.B[co];
          for (let i = 0; i < H * Wd; i++) o[ob + i] = bias;
          for (let ci = 0; ci < C; ci++) {
            const ib = ci * H * Wd, wb = (co * C + ci) * 9;
            for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
              const wv = L.W[wb + ky * 3 + kx]; if (wv === 0) continue;
              const dy = ky - 1, dx = kx - 1;
              const y0 = Math.max(0, -dy), y1 = Math.min(H, H - dy), x0 = Math.max(0, -dx), x1 = Math.min(Wd, Wd - dx);
              for (let y = y0; y < y1; y++) { const orow = ob + y * Wd, irow = ib + (y + dy) * Wd + dx;
                for (let xx = x0; xx < x1; xx++) o[orow + xx] += wv * a[irow + xx]; }
            }
          }
          for (let i = 0; i < H * Wd; i++) if (o[ob + i] < 0) o[ob + i] = 0;
        }
        a = o; C = L.cout;
      } else if (L.type === "maxpool2") {
        const h2 = H >> 1, w2 = Wd >> 1, o = new Float32Array(C * h2 * w2);
        for (let c = 0; c < C; c++) for (let y = 0; y < h2; y++) for (let xx = 0; xx < w2; xx++) {
          const b = c * H * Wd + 2 * y * Wd + 2 * xx;
          o[c * h2 * w2 + y * w2 + xx] = Math.max(a[b], a[b + 1], a[b + Wd], a[b + Wd + 1]);
        }
        a = o; H = h2; Wd = w2;
      } else {
        const o = new Float32Array(L.out);
        for (let j = 0; j < L.out; j++) { let s = L.B[j]; const wb = j * L.in; for (let i = 0; i < L.in; i++) s += L.W[wb + i] * a[i]; o[j] = (L.type === "dense_relu" && s < 0) ? 0 : s; }
        a = o;
      }
    }
    return a;
  }
  function softmax(z) { const m = Math.max(...z), e = Array.from(z, v => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0); return e.map(v => v / s); }

  const API = { N, M, CLASSES, DOMAINS, RNG, makeObject, render, normalize, loadModel, infer, softmax, fft, WIN };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.RadarLab = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
