// Rain drops for the scenes. Sizes follow the Marshall–Palmer distribution and fall speeds the
// Atlas, Srivastava and Sekhon (1973) fit. Pure functions; positions are closed-form in time so
// any frame can be evaluated exactly. Sources: research/sources.json (marshall-palmer-1948, atlas-1973;
// bibliographic details verified via Crossref, coefficients still to be read in the original articles).
//   N(D) = N0 · exp(−Λ·D),  N0 = 8000 m⁻³·mm⁻¹,  Λ = 4.1 · R^(−0.21) mm⁻¹  (R in mm/h, D in mm)
//   v(D) = 9.65 − 10.3 · exp(−0.6·D)  m/s   (D in mm, valid for about 0.1–6 mm)

export const N0 = 8000; // m⁻³ mm⁻¹
export const D_MIN = 0.5; // mm, smallest drop drawn (smaller ones are invisible at scene scale)
export const D_MAX = 6; // mm, drops break up above this size

export const mpLambda = (R) => 4.1 * Math.pow(R, -0.21); // mm⁻¹
/** drops per m³ with diameter ≥ dMin (mm) */
export const dropsPerM3 = (R, dMin = D_MIN) => (R > 0 ? (N0 / mpLambda(R)) * Math.exp(-mpLambda(R) * dMin) : 0);
/** inverse-transform sample of D (mm) from the truncated exponential, u in [0, 1) */
export const sampleDiameter = (u, R, dMin = D_MIN) => Math.min(D_MAX, dMin - Math.log(1 - u) / mpLambda(R));
/** terminal fall speed (m/s) */
export const fallSpeed = (D) => Math.max(0, 9.65 - 10.3 * Math.exp(-0.6 * D));

/**
 * Plan what is drawn for a volume of `volume` m³ with at most `budget` streaks.
 * Returns the true count, the drawn fraction and the declared exaggerations, so the scene can say
 * honestly what it shows.
 */
export function rainPlan(R, volume, budget, { sizeScale = 20, shutter = 1 / 60 } = {}) {
  const real = dropsPerM3(R) * volume;
  const drawn = Math.min(budget, Math.round(real));
  return { real, drawn, oneIn: drawn > 0 ? real / drawn : Infinity, sizeScale, shutter, lambda: R > 0 ? mpLambda(R) : null };
}

// mulberry32: small, fast, seeded; the same seed always gives the same drops
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** per-drop attributes: start position in a unit box, diameter, fall speed */
export function sampleDrops(n, R, seed = 1) {
  const r = rng(seed), pos = new Float32Array(n * 3), dia = new Float32Array(n), spd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r(); pos[i * 3 + 1] = r(); pos[i * 3 + 2] = r();
    dia[i] = sampleDiameter(r(), Math.max(R, 0.1));
    spd[i] = fallSpeed(dia[i]);
  }
  return { pos, dia, spd };
}
