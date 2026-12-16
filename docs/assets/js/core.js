// Shared helpers: DOM, canvas, visibility, seeded randomness, motion primitives.
// Motion rules (master prompt 6.2): only transform/opacity on live text, snap to the
// device pixel grid when motion ends, no Math.random() inside frames, pause off-screen.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const TAU = Math.PI * 2;
export const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const fine = matchMedia("(hover: hover) and (pointer: fine)");
export const isDesktop = () => matchMedia("(min-width: 900px)").matches;

// token values read once from CSS (tokens.css is generated from brand/tokens.json)
const cs = getComputedStyle(document.documentElement);
export const tok = (name) => cs.getPropertyValue(name).trim();
const bez = (name) => tok(name);
export const EASE = { out: bez("--ease-out"), inOut: bez("--ease-in-out"), sweep: bez("--ease-sweep") };
export const DUR = { micro: parseFloat(tok("--d-micro")), short: parseFloat(tok("--d-short")), base: parseFloat(tok("--d-base")), long: parseFloat(tok("--d-long")), sweep: parseFloat(tok("--d-sweep")) };
export const C = {
  radar: tok("--sig-radar"), lidar: tok("--sig-lidar"), camera: tok("--sig-camera"), ours: tok("--sig-ours"),
  ok: tok("--state-ok"), bad: tok("--state-bad"), ink1: tok("--ink-1"), ink2: tok("--ink-2"), ink3: tok("--ink-3"),
  line: tok("--line"), s0: tok("--surface-0"), s1: tok("--surface-1"), s2: tok("--surface-2"), s3: tok("--surface-3"),
  n1: tok("--neutral-1"), n2: tok("--neutral-2"), n3: tok("--neutral-3"),
};
export const FONT_TEXT = tok("--font-text");
export const FONT_DISPLAY = tok("--font-display");

// cubic-bezier evaluation for JS-driven motion (same curves as CSS)
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t, dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x; for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d; }
    return Y(Math.min(1, Math.max(0, t)));
  };
}
const parseBez = (s) => bezier(...s.match(/[-\d.]+/g).map(Number));
export const ease = { out: parseBez(EASE.out), inOut: parseBez(EASE.inOut), sweep: parseBez(EASE.sweep) };

// seeded generator so every frame is reproducible (video captures step a fixed clock)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const dpr = () => Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 2 : 3);
export const snap = (v) => { const d = window.devicePixelRatio || 1; return Math.round(v * d) / d; };

// size a canvas to its CSS box at device pixel ratio; returns context in CSS pixels
export function fitCanvas(c) {
  const r = c.getBoundingClientRect(), d = dpr();
  const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0);
  return { x, w: r.width, h: r.height, d };
}
// crisp 1 px lines: offset odd widths by half a device pixel
export const crisp = (v, lw = 1) => { const d = dpr(); return (Math.round(v * d) + ((lw * d) % 2 ? 0.5 : 0)) / d; };

// run cb(true/false) as the element enters/leaves the viewport; also false when the tab hides
export function whenVisible(el, cb, rootMargin = "80px") {
  let inView = false;
  const emit = () => cb(inView && !document.hidden);
  new IntersectionObserver((es) => es.forEach((e) => { inView = e.isIntersecting; emit(); }), { rootMargin }).observe(el);
  document.addEventListener("visibilitychange", emit);
}
// fire once when `ratio` of the element is visible
export function once(el, cb, ratio = 0.6) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); cb(); } }), { threshold: ratio });
  io.observe(el);
}

// an rAF loop that only runs while its element is visible; fps caps the update rate
export function loop(el, draw, { fps = 60 } = {}) {
  let on = false, raf = 0, last = 0, t0 = 0, acc = 0;
  const step = (ts) => {
    if (!on) return;
    raf = requestAnimationFrame(step);
    if (!last) { last = ts; return; }
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts; acc += dt;
    if (acc < 1 / fps - 0.002) return;
    t0 += acc; draw(acc, t0); acc = 0;
  };
  whenVisible(el, (v) => { if (v && !on) { on = true; last = 0; raf = requestAnimationFrame(step); } else if (!v && on) { on = false; cancelAnimationFrame(raf); } });
  return { get running() { return on; } };
}

// WAAPI helper that respects reduced motion and settles to a clean final state
export function animate(el, keyframes, opts) {
  if (reduced.matches) opts = { ...opts, duration: Math.min(opts.duration || 0, 120), delay: 0 };
  el.style.willChange = "transform, opacity";
  const a = el.animate(keyframes, { fill: "forwards", easing: EASE.out, ...opts });
  a.finished.then(() => { el.style.willChange = ""; try { a.commitStyles(); } catch (e) {} a.cancel(); }).catch(() => {});
  return a;
}

// critically-damped-ish spring for dragged things and toggles (stiffness 220, damping 26, mass 1)
export function spring(from, to, onUpdate, { stiffness = 220, damping = 26, mass = 1, velocity = 0 } = {}) {
  let x = from, v = velocity, raf = 0, last = 0, done = false;
  const tick = (ts) => {
    const dt = Math.min(1 / 30, last ? (ts - last) / 1000 : 1 / 60); last = ts;
    const steps = 4, h = dt / steps;
    for (let i = 0; i < steps; i++) { const a = (-stiffness * (x - to) - damping * v) / mass; v += a * h; x += v * h; }
    if (Math.abs(x - to) < 0.3 && Math.abs(v) < 2) { x = to; done = true; }
    onUpdate(done ? Math.round(x) : x);
    if (!done) raf = requestAnimationFrame(tick);
  };
  if (reduced.matches) { onUpdate(to); return { stop() {} }; }
  raf = requestAnimationFrame(tick);
  return { stop() { cancelAnimationFrame(raf); } };
}

// segmented control with a sliding pill. items: [[value,label],...]
export function segmented(host, items, value, onChange, { role = "pressed" } = {}) {
  host.innerHTML = `<span class="pill" aria-hidden="true"></span>` + items.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === value}">${l}</button>`).join("");
  const pill = host.querySelector(".pill");
  let cur = value, anim = null, px = null;
  const place = (instant) => {
    const b = host.querySelector(`button[data-k="${cur}"]`);
    pill.style.opacity = b ? 1 : 0; if (!b) return;
    const x = b.offsetLeft, w = b.offsetWidth;
    pill.style.width = w + "px";
    if (instant || px === null) { px = x; pill.style.transform = `translateX(${x}px)`; return; }
    anim && anim.stop();
    anim = spring(px, x, (v) => { px = v; pill.style.transform = `translateX(${v}px)`; });
  };
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.dataset.k === cur) return;
    set(b.dataset.k); onChange(cur);
  });
  host.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const bs = [...host.querySelectorAll("button")], i = bs.findIndex((b) => b.dataset.k === cur);
    const n = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length];
    n.focus(); set(n.dataset.k); onChange(cur); e.preventDefault();
  });
  function set(k) {
    cur = k; host.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
    place(false);
  }
  new ResizeObserver(() => place(true)).observe(host);
  requestAnimationFrame(() => place(true));
  document.fonts && document.fonts.ready.then(() => place(true));
  return { set: (k) => { if (k !== cur) set(k); }, get value() { return cur; } };
}

// range input: live fill + output text + aria-valuetext with units
export function range(input, out, fmt, onInput) {
  const upd = () => {
    const v = +input.value, p = (v - input.min) / (input.max - input.min) * 100;
    input.style.setProperty("--fill", p + "%");
    const t = fmt(v); out.textContent = t; input.setAttribute("aria-valuetext", t);
  };
  input.addEventListener("input", () => { upd(); onInput && onInput(+input.value); });
  upd();
  return { set(v) { input.value = v; upd(); }, get value() { return +input.value; } };
}

// the signature radar sweep: reveals `target` (clip --p 0→100%) while `band` crosses
export function sweep(target, band, { duration = DUR.sweep, delay = 0 } = {}) {
  return new Promise((resolve) => {
    if (reduced.matches) { target && target.style.setProperty("--p", "100%"); if (band) band.style.opacity = 0; resolve(); return; }
    const host = band ? band.parentElement : target;
    const W = host.getBoundingClientRect().width, bw = band ? band.getBoundingClientRect().width : 0;
    const e = ease.sweep;
    let t0 = 0;
    if (band) { band.style.opacity = 1; band.style.willChange = "transform"; }
    const tick = (ts) => {
      if (!t0) t0 = ts + delay;
      const u = Math.max(0, Math.min(1, (ts - t0) / duration)), p = e(u);
      target && target.style.setProperty("--p", (p * 100).toFixed(3) + "%");
      if (band) band.style.transform = `translate3d(${snap(-bw + p * (W + bw))}px,0,0)`;
      if (u < 1) requestAnimationFrame(tick);
      else {
        if (band) { band.style.opacity = 0; band.style.willChange = ""; band.style.transform = ""; }
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });
}

// count a number up once (tabular figures, fixed-width box set by caller)
export function countUp(el, to, { duration = 1200, decimals = 2, from = 0 } = {}) {
  const fmt = (v) => v.toFixed(decimals);
  if (reduced.matches) { el.textContent = fmt(to); return; }
  let t0 = 0; const e = ease.out;
  const tick = (ts) => { if (!t0) t0 = ts; const u = Math.min(1, (ts - t0) / duration); el.textContent = fmt(from + (to - from) * e(u)); if (u < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

// odometer: digit columns roll with carry; each column is clipped by its own box
export function odometer(host, digits) {
  host.innerHTML = Array.from({ length: digits }, () => `<span class="col"><span class="reel">${Array.from({ length: 11 }, (_, i) => `<span>${i % 10}</span>`).join("")}</span></span>`).join("") + `<span class="pct">%</span>`;
  const reels = [...host.querySelectorAll(".reel")];
  const show = (v) => {
    reels.forEach((r, i) => {
      const place = Math.pow(10, digits - 1 - i), d = Math.floor(v / place) % 10;
      // last column rolls continuously; higher columns step with a carry while the one below passes 9 -> 0
      const pos = i === digits - 1 ? v % 10 : d + Math.max(0, (v % place) - (place - 1));
      r.style.transform = `translate3d(0, ${(-pos * 100) / 11}%, 0)`;
    });
  };
  return {
    show,
    roll(from, to, duration = 1400) {
      if (reduced.matches) { show(to); return Promise.resolve(); }
      return new Promise((res) => {
        let t0 = 0; const e = ease.out;
        const tick = (ts) => { if (!t0) t0 = ts; const u = Math.min(1, (ts - t0) / duration); show(from + (to - from) * e(u)); if (u < 1) requestAnimationFrame(tick); else { show(to); res(); } };
        requestAnimationFrame(tick);
      });
    },
  };
}

export const fmtM = (z) => (z < 10 ? z.toFixed(1) : String(Math.round(z)));
export const icon = (id) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
