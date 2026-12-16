// LiDAR returns for the scenes. A spinning LiDAR casts a fixed pattern of rays; each ray hits the
// nearest surface (ground plane or an axis-aligned box). A hit is kept only if the echo clears the
// same first-order link budget as the site (physics.js):
//   margin(d) = 20·log10(Z0_s / d) − 2·γ·d/1000 − L_window ≥ 0
// with γ the rain + fog extinction at 905 nm (dB/km) and Z0_s the clear-air range for that surface.
// Z0_s scales from the target's clear range with √(relative reflectivity × cos(incidence)), the
// R⁻² law of an extended target. Surface reflectivities and the rain backscatter rate are assumed
// and declared on screen. Pure and deterministic.
import { gLidarRain, kimDbPerKm, fogVis, TARGETS } from "../../js/physics.js";

/** a typical 32-channel pattern: vertical angles −16°…+15° in 1° steps; columns over a forward sector */
export function pattern({ channels = 32, vMin = -16, vMax = 15, hFov = 120, hStep = 0.2 } = {}) {
  const rays = [], cols = Math.round(hFov / hStep);
  for (let c = 0; c < channels; c++) {
    const el = ((vMin + ((vMax - vMin) * c) / (channels - 1)) * Math.PI) / 180, ce = Math.cos(el), se = Math.sin(el);
    for (let k = 0; k < cols; k++) {
      const az = ((-hFov / 2 + k * hStep) * Math.PI) / 180;
      rays.push(ce * Math.cos(az), se, ce * Math.sin(az)); // x forward, y up, z right
    }
  }
  return { dirs: new Float32Array(rays), count: rays.length / 3, channels, cols, hStep };
}

/** two-way extinction terms for the weather (same model as physics.js ranges(); snow is its illustrative stand-in) */
export function lidarWeather(rain, fogSlider = 100, snow = 0) {
  const V = fogVis(fogSlider);
  return { gamma: gLidarRain(rain) + 3 * gLidarRain(snow) + (V < 10000 ? kimDbPerKm(V) : 0), window: 3 * (1 - Math.exp(-(rain + 3 * snow) / 10)) };
}

// slab test: distance along the ray to an axis-aligned box and the axis of the face entered
function hitBox(ox, oy, oz, dx, dy, dz, b) {
  let t0 = 0, t1 = 1e9, axis = -1;
  const O = [ox, oy, oz], D = [dx, dy, dz];
  for (let k = 0; k < 3; k++) {
    const o = O[k], d = D[k], lo = b.min[k], hi = b.max[k];
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return [Infinity, -1]; continue; }
    let a = (lo - o) / d, c = (hi - o) / d;
    if (a > c) [a, c] = [c, a];
    if (a > t0) { t0 = a; axis = k; }
    t1 = Math.min(t1, c);
    if (t0 > t1) return [Infinity, -1];
  }
  return [t0, axis];
}

// deterministic hash → [0, 1)
const hash = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };

/**
 * @param origin [x, y, z] sensor position (m)
 * @param boxes  [{ min:[..], max:[..], rho, id, self }] surfaces; rho is reflectivity relative to the target.
 *               A box with self: true (the sensor's own car) blocks rays but gives no return.
 * @param opt    { target: TARGETS key (sets Z0), weather: lidarWeather(), groundRho, maxRange, rain, frame, backscatter,
 *                 lines: [{ id, rho, x, r, yAt(z) }] thin wires across the path (vertical plane at x, radius r) }
 * @returns { points: Float32Array xyz, kind: Uint8Array (0 ground, 1 object, 2 rain), n, hits: {id: count} }
 */
export function scan(pat, origin, boxes, opt) {
  const Z0 = TARGETS[opt.target].lidar, { gamma, window } = opt.weather, maxR = opt.maxRange ?? 250;
  const out = new Float32Array(pat.count * 3), kind = new Uint8Array(pat.count), hits = {};
  let n = 0;
  const [ox, oy, oz] = origin, groundRho = opt.groundRho ?? 0.15;
  const keep = (d, rho, cosI) => { const z0 = Z0 * Math.sqrt(Math.max(1e-6, rho * cosI)); return 20 * Math.log10(z0 / d) - (2 * gamma * d) / 1000 - window >= 0; };
  // near-range returns from drops (illustrative): probability per ray grows with rain rate
  const pRain = opt.rain > 0 ? 1 - Math.exp(-(opt.backscatter ?? 0.0006) * opt.rain) : 0;
  for (let i = 0; i < pat.count; i++) {
    const dx = pat.dirs[i * 3], dy = pat.dirs[i * 3 + 1], dz = pat.dirs[i * 3 + 2];
    let best = Infinity, rho = 0, cosI = 1, id = null, k = 0, self = false;
    if (dy < 0) { const t = -oy / dy; if (t < best) { best = t; rho = groundRho; cosI = -dy; k = 0; id = "ground"; self = false; } }
    for (const b of boxes) {
      const [t, axis] = hitBox(ox, oy, oz, dx, dy, dz, b);
      // incidence on the face actually entered (its normal is along `axis`)
      if (t < best) { best = t; rho = b.rho; cosI = axis < 0 ? 1 : Math.abs([dx, dy, dz][axis]); k = 1; id = b.id; self = !!b.self; }
    }
    // thin lines across the path (wires): the ray meets the line's vertical plane x = L.x, and hits
    // if it passes within the wire radius of the wire's height there (a thin-line test, no boxes)
    if (opt.lines && dx > 1e-9) for (const L of opt.lines) {
      const t = (L.x - ox) / dx;
      if (t <= 0 || t >= best) continue;
      if (Math.abs(oy + dy * t - L.yAt(oz + dz * t)) <= L.r) { best = t; rho = L.rho; cosI = dx; k = 1; id = L.id; self = false; }
    }
    if (pRain > 0 && hash(i, opt.frame | 0) < pRain) {
      const d = 0.8 + 4 * hash(i + 7919, opt.frame | 0); // within 5 m of the sensor
      if (d < best) { out.set([ox + dx * d, oy + dy * d, oz + dz * d], n * 3); kind[n] = 2; n++; continue; }
    }
    if (self || best > maxR || !keep(best, rho, cosI)) continue;
    out.set([ox + dx * best, oy + dy * best, oz + dz * best], n * 3); kind[n] = k; n++;
    if (id) hits[id] = (hits[id] || 0) + 1;
  }
  return { points: out, kind, n, hits };
}
