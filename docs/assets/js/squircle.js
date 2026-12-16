// Continuous (squircle) corners, Apple style.
// Path algorithm after figma-squircle (MIT, github.com/phamfoo/figma-squircle), smoothing 0.6.
// Level 1: CSS `corner-shape: squircle` where supported (site.css). Level 2: this clip-path.
// Elements with data-sq-lux always get the figma path, the closest to Apple's shape.
import { tok } from "./core.js";

const SMOOTH = parseFloat(tok("--r-smoothing")) || 0.6;
const rad = (d) => (d * Math.PI) / 180;

function corner(R, s, budget) {
  let p = (1 + s) * R;
  const maxS = budget / R - 1; s = Math.max(0, Math.min(s, maxS)); p = Math.min(p, budget);
  const arc = 90 * (1 - s), arcLen = Math.sin(rad(arc / 2)) * R * Math.SQRT2;
  const alpha = (90 - arc) / 2, p3p4 = R * Math.tan(rad(alpha / 2)), beta = 45 * s;
  const c = p3p4 * Math.cos(rad(beta)), d = c * Math.tan(rad(beta));
  const b = (p - arcLen - c - d) / 3, a = 2 * b;
  return { a, b, c, d, p, arcLen, R };
}
const f = (n) => +n.toFixed(3);

export function squirclePath(w, h, r, s = SMOOTH) {
  const budget = Math.min(w, h) / 2, R = Math.min(r, budget);
  if (R <= 0) return `M0 0H${w}V${h}H0Z`;
  const { a, b, c, d, p, arcLen } = corner(R, s, budget);
  return [
    `M${f(w - p)} 0`,
    `c${f(a)} 0 ${f(a + b)} 0 ${f(a + b + c)} ${f(d)}`, `a${f(R)} ${f(R)} 0 0 1 ${f(arcLen)} ${f(arcLen)}`, `c${f(d)} ${f(c)} ${f(d)} ${f(b + c)} ${f(d)} ${f(a + b + c)}`,
    `L${w} ${f(h - p)}`,
    `c0 ${f(a)} 0 ${f(a + b)} ${f(-d)} ${f(a + b + c)}`, `a${f(R)} ${f(R)} 0 0 1 ${f(-arcLen)} ${f(arcLen)}`, `c${f(-c)} ${f(d)} ${f(-(b + c))} ${f(d)} ${f(-(a + b + c))} ${f(d)}`,
    `L${f(p)} ${h}`,
    `c${f(-a)} 0 ${f(-(a + b))} 0 ${f(-(a + b + c))} ${f(-d)}`, `a${f(R)} ${f(R)} 0 0 1 ${f(-arcLen)} ${f(-arcLen)}`, `c${f(-d)} ${f(-c)} ${f(-d)} ${f(-(b + c))} ${f(-d)} ${f(-(a + b + c))}`,
    `L0 ${f(p)}`,
    `c0 ${f(-a)} 0 ${f(-(a + b))} ${f(d)} ${f(-(a + b + c))}`, `a${f(R)} ${f(R)} 0 0 1 ${f(arcLen)} ${f(-arcLen)}`, `c${f(c)} ${f(-d)} ${f(b + c)} ${f(-d)} ${f(a + b + c)} ${f(-d)}`,
    "Z",
  ].join(" ");
}

const native = typeof CSS !== "undefined" && CSS.supports && CSS.supports("corner-shape", "squircle");
const MAX = 40; // performance cap per page (master prompt 4.5)

export function initSquircles(root = document) {
  if (!("ResizeObserver" in window)) return;
  // only top-left/top-right or all-corner radii are supported; elements with mixed radii keep border-radius
  const els = [...root.querySelectorAll(".sq")].filter((el) => {
    if (el.hasAttribute("data-sq-lux")) return true;
    if (native) return false;
    return el.matches(".hero-frame, .glass, .card, .btn.primary, .ref, dialog.panel");
  }).slice(0, MAX);
  const ro = new ResizeObserver((entries) => entries.forEach((e) => apply(e.target)));
  els.forEach((el) => ro.observe(el));
}

function apply(el) {
  const r = parseFloat(getComputedStyle(el).getPropertyValue("--r")) || 24;
  const rect = el.getBoundingClientRect();
  const w = Math.round(el.offsetWidth || rect.width), h = Math.round(el.offsetHeight || rect.height);
  if (!w || !h) return;
  const cs = getComputedStyle(el);
  // corners that are square in CSS (e.g. the phone hero's top edge) stay square
  const tl = parseFloat(cs.borderTopLeftRadius), br = parseFloat(cs.borderBottomRightRadius);
  if (tl === 0 && br > 0) { el.style.clipPath = `path('${bottomOnly(w, h, r)}')`; }
  else el.style.clipPath = `path('${squirclePath(w, h, r)}')`;
  el.setAttribute("data-sq-path", "");
}

// bottom corners only (phone hero image)
function bottomOnly(w, h, r) {
  const full = squirclePath(w, h * 2, r);
  // draw a squircle twice as tall and shift it up: only the bottom corners remain visible
  return full.replace(/^M([\d.-]+) 0/, "M$1 0").replace(/([\d.-]+)/g, (m) => m) && shiftPath(full, -h);
}
function shiftPath(d, dy) {
  // absolute commands in our path are M and L only; shift their y
  return d.replace(/([ML])([\d.-]+) ([\d.-]+)/g, (_, c, x, y) => `${c}${x} ${+(+y + dy).toFixed(3)}`);
}
