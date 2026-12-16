// Continuous (squircle) corners: the same figma-squircle path as docs/assets/js/squircle.js.
import { T } from "./tokens";
const SMOOTH = T.radius.smoothing;
const rad = (d: number) => (d * Math.PI) / 180;

function corner(R: number, s: number, budget: number) {
  let p = (1 + s) * R;
  const maxS = budget / R - 1; s = Math.max(0, Math.min(s, maxS)); p = Math.min(p, budget);
  const arc = 90 * (1 - s), arcLen = Math.sin(rad(arc / 2)) * R * Math.SQRT2;
  const alpha = (90 - arc) / 2, p3p4 = R * Math.tan(rad(alpha / 2)), beta = 45 * s;
  const c = p3p4 * Math.cos(rad(beta)), d = c * Math.tan(rad(beta));
  const b = (p - arcLen - c - d) / 3, a = 2 * b;
  return { a, b, c, d, p, arcLen, R };
}
const f = (n: number) => +n.toFixed(3);

export function squirclePath(w: number, h: number, r: number, s = SMOOTH): string {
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

