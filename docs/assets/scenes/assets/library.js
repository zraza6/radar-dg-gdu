// Procedural builders for the scenes. One unit = one metre; x forward, y up, z to the right.
// Dimensions are typical values (research/sources.json, entries typical-* and assumption-*);
// nothing here is a model of a real product or brand.
import * as THREE from "three";

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Surface textures: tileable photographs generated with Higgsfield (nano_banana_3, 2026-12-16),
// made seamless in post; appearance only, they carry no data. See THIRD_PARTY.md.
const TEX_URL = new URL("../textures/", import.meta.url);
const texCache = new Map(), pending = [];
function texture(name, repeatX, repeatY) {
  if (!texCache.has(name)) {
    const loader = new THREE.TextureLoader();
    const p = new Promise((res) => { const t = loader.load(new URL(`${name}-512.webp`, TEX_URL).href, () => res(t), undefined, () => res(t)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; texCache.set(name, t); });
    pending.push(p);
  }
  const t = texCache.get(name).clone(); t.repeat.set(repeatX, repeatY); t.needsUpdate = true; return t;
}
/** resolves when every texture requested so far has loaded (deterministic renders wait for it) */
export const texturesReady = () => Promise.all(pending);

/** wet-able asphalt: roughness falls as the rain rate rises (wet look), declared illustrative */
export function asphalt(rain, L = 1, W = 1) {
  const wet = Math.min(1, rain / 20); // the tile is 4 m wide
  return new THREE.MeshStandardMaterial({ map: texture("asphalt", L / 4, W / 4), color: new THREE.Color("#8f949a").lerp(new THREE.Color("#767a7f"), wet), roughness: 0.88 - 0.6 * wet, metalness: 0 });
}
const grassMat = (L, W) => new THREE.MeshStandardMaterial({ map: texture("grass", L / 6, W / 6), color: "#9aa58f", roughness: 1 }); // 6 m tile

/**
 * A dual carriageway along +x from x0 to x1. Ego carriageway z ∈ [0, 2·lane], hard shoulder after it,
 * concrete barrier at z = −0.5, opposite carriageway z ∈ [−1 − 2·lane, −1].
 */
export function dualCarriageway({ x0 = -60, x1 = 420, lane = 3.5, rain = 0 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2;
  const paint = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.6, emissive: "#2a2d31" });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const W = 2 * lane, shoulder = 2.5;
  add(new THREE.PlaneGeometry(L, W + shoulder).rotateX(-Math.PI / 2), asphalt(rain, L, W + shoulder), cx, 0, (W + shoulder) / 2);
  add(new THREE.PlaneGeometry(L, W + 1).rotateX(-Math.PI / 2), asphalt(rain, L, W + 1), cx, 0, -1 - W / 2);
  add(new THREE.PlaneGeometry(L, 60).rotateX(-Math.PI / 2), grassMat(L, 60), cx, -0.02, W + shoulder + 30);
  add(new THREE.PlaneGeometry(L, 60).rotateX(-Math.PI / 2), grassMat(L, 60), cx, -0.02, -1 - W - 30);
  // markings: solid edge lines, broken lane line (3 m dash, 9 m gap: typical, assumed)
  for (const z of [0.2, W - 0.1, -1.2, -1 - W + 0.1]) add(new THREE.PlaneGeometry(L, 0.15).rotateX(-Math.PI / 2), paint, cx, 0.005, z);
  const dash = new THREE.PlaneGeometry(3, 0.15).rotateX(-Math.PI / 2), n = Math.floor(L / 12);
  for (const z of [lane, -1 - lane]) {
    const inst = new THREE.InstancedMesh(dash, paint, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) inst.setMatrixAt(i, m.makeTranslation(x0 + 1.5 + i * 12, 0.005, z));
    g.add(inst);
  }
  // concrete barrier (0.8 m high) and a guard rail on the right with posts every 2 m
  const concrete = new THREE.MeshStandardMaterial({ color: "#5d646b", roughness: 0.9 });
  add(box(L, 0.8, 0.5), concrete, cx, 0.4, -0.5);
  const steel = new THREE.MeshStandardMaterial({ color: "#8d959c", roughness: 0.45, metalness: 0.7 });
  add(box(L, 0.31, 0.05), steel, cx, 0.6, W + shoulder + 0.3);
  const posts = new THREE.InstancedMesh(box(0.1, 0.75, 0.1), steel, Math.floor(L / 2)), m = new THREE.Matrix4();
  for (let i = 0; i < posts.count; i++) posts.setMatrixAt(i, m.makeTranslation(x0 + i * 2, 0.375, W + shoulder + 0.38));
  g.add(posts);
  // distance markers every 100 m on the verge (posts with a blank plate)
  const plate = new THREE.MeshStandardMaterial({ color: "#c9ced3", roughness: 0.5 });
  for (let x = 0; x <= x1; x += 100) { add(box(0.08, 1.2, 0.08), steel, x, 0.6, W + shoulder + 1); add(box(0.04, 0.3, 0.5), plate, x, 1.25, W + shoulder + 1); }
  return g;
}

/** overhead gantry spanning both carriageways (blank sign, no readable text) */
export function gantry(x, { span = 22, height = 6.5, zc = 0 } = {}) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: "#7b838a", roughness: 0.5, metalness: 0.6 });
  for (const z of [zc - span / 2, zc + span / 2]) { const leg = new THREE.Mesh(box(0.4, height, 0.4), mat); leg.position.set(x, height / 2, z); g.add(leg); }
  const beam = new THREE.Mesh(box(0.6, 0.8, span), mat); beam.position.set(x, height, zc); g.add(beam);
  const sign = new THREE.Mesh(box(0.15, 2, 6), new THREE.MeshStandardMaterial({ color: "#2a4a6a", roughness: 0.6 })); sign.position.set(x - 0.4, height - 1.2, zc + 4); g.add(sign);
  return g;
}

/**
 * A generic hatchback built from a side profile (length 4.5 m, width 1.8 m, height 1.45 m; typical).
 * Its origin is the front bumper at road level, centred; it faces +x (or −x with facing = −1).
 * Returns the group plus handles for lights and wheels.
 */
export function car({ color = "#9aa3ab", facing = 1 } = {}) {
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0b1015", roughness: 0.06, metalness: 0.3 });
  const ext = (shape, depth, mat, bevel = 0.05) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m;
  };
  // side profile: rounded bumper and bonnet, raked windscreen, roof, hatch, and two wheel arches
  const body = new THREE.Shape();
  body.moveTo(-0.06, 0.3);
  body.quadraticCurveTo(0.03, 0.5, -0.04, 0.68);
  body.quadraticCurveTo(-0.1, 0.78, -0.35, 0.8);
  body.quadraticCurveTo(-0.9, 0.86, -1.3, 0.97);
  body.lineTo(-1.95, 1.4);
  body.quadraticCurveTo(-2.75, 1.47, -3.55, 1.39);
  body.lineTo(-4.18, 1.02);
  body.quadraticCurveTo(-4.5, 0.97, -4.49, 0.72);
  body.lineTo(-4.46, 0.34);
  body.lineTo(-3.97, 0.3);
  body.absarc(-3.55, 0.3, 0.4, Math.PI, 0, true); // rear wheel arch
  body.lineTo(-1.34, 0.3);
  body.absarc(-0.92, 0.3, 0.4, Math.PI, 0, true); // front wheel arch
  body.lineTo(-0.06, 0.3);
  ext(body, 1.66, paint);
  // glass band: windscreen, side windows and hatch window, a hair outside the body so it reads
  const glassShape = new THREE.Shape();
  // the windscreen and hatch edges sit 1–2 cm outside the body line, so the glass shows from the front and back
  glassShape.moveTo(-1.2917, 0.9825); glassShape.lineTo(-1.9417, 1.4125);
  glassShape.quadraticCurveTo(-2.75, 1.41, -3.5576, 1.4029);
  glassShape.lineTo(-4.1876, 1.0329); glassShape.lineTo(-1.2917, 0.9825);
  ext(glassShape, 1.72, glass, 0.05); // same bevel as the body, so the 1.5 cm offset survives
  // B-pillar and a darker lower trim line
  const trim = new THREE.MeshStandardMaterial({ color: "#1a1e22", roughness: 0.7 });
  const pillar = new THREE.Mesh(box(0.09, 0.36, 1.77), paint); pillar.position.set(-2.55, 1.2, 0); g.add(pillar);
  const sill = new THREE.Mesh(box(2.0, 0.08, 1.78), trim); sill.position.set(-2.25, 0.36, 0); g.add(sill);
  for (const z of [-0.93, 0.93]) { const mirror = new THREE.Mesh(box(0.18, 0.11, 0.1), paint); mirror.position.set(-1.45, 1.02, z); g.add(mirror); }
  const tyre = new THREE.MeshStandardMaterial({ color: "#121416", roughness: 0.9 }), rim = new THREE.MeshStandardMaterial({ color: "#a7afb6", roughness: 0.3, metalness: 0.8 });
  const wheels = [];
  for (const x of [-0.92, -3.55]) for (const z of [-0.8, 0.8]) {
    const w = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 24).rotateX(Math.PI / 2), tyre);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.23, 12).rotateX(Math.PI / 2), rim);
    w.add(t, r); w.position.set(x, 0.32, z); g.add(w); wheels.push(w);
  }
  const lamp = (c, i) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.3 });
  const head = lamp("#f4f1e6", 0.6), tail = lamp("#ff2a2a", 0.25), ind = lamp("#ffa21a", 0);
  for (const z of [-0.6, 0.6]) {
    const h = new THREE.Mesh(box(0.06, 0.1, 0.32), head); h.position.set(-0.06, 0.66, z); g.add(h);
    const t = new THREE.Mesh(box(0.06, 0.12, 0.3), tail); t.position.set(-4.5, 0.82, z); g.add(t);
    const i = new THREE.Mesh(box(0.07, 0.08, 0.12), ind); i.position.set(-4.5, 0.7, z * 1.35); g.add(i);
  }
  if (facing < 0) g.rotation.y = Math.PI;
  return { group: g, wheels, lights: { head, tail, indicator: ind }, length: 4.5 };
}

/**
 * A two-lane country road along +x: lanes z ∈ [−lane, 0] (oncoming) and [0, lane] (ego), reflector
 * posts every `postEvery` m on both sides, and seeded trees beyond the verges. Returns the group and
 * the post positions (for LiDAR boxes). Post spacing of 10 m is closer than on real roads: it is
 * chosen so that visibility can be read off the scene (declared in the scene's sources).
 */
export function countryRoad({ x0 = -60, x1 = 320, lane = 3.5, rain = 0, postEvery = 10, seed = 7 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2;
  const paint = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.6, emissive: "#2a2d31" });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.PlaneGeometry(L, 2 * lane + 1).rotateX(-Math.PI / 2), asphalt(rain, L, 2 * lane + 1), cx, 0, 0);
  add(new THREE.PlaneGeometry(L, 120).rotateX(-Math.PI / 2), grassMat(L, 120), cx, -0.02, 0);
  for (const z of [lane + 0.3, -lane - 0.3]) add(new THREE.PlaneGeometry(L, 0.12).rotateX(-Math.PI / 2), paint, cx, 0.005, z);
  const dash = new THREE.PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2), n = Math.floor(L / 12), mat4 = new THREE.Matrix4();
  const dashes = new THREE.InstancedMesh(dash, paint, n);
  for (let i = 0; i < n; i++) dashes.setMatrixAt(i, mat4.makeTranslation(x0 + 1.5 + i * 12, 0.005, 0));
  g.add(dashes);
  // reflector posts (1 m, white, with a reflective band)
  const postGeo = box(0.12, 1.0, 0.12), postMat = new THREE.MeshStandardMaterial({ color: "#e4e7ea", roughness: 0.5 });
  const bandMat = new THREE.MeshStandardMaterial({ color: "#f0a040", emissive: "#f0a040", emissiveIntensity: 0.25, roughness: 0.3 });
  const posts = [];
  for (let x = 0; x <= x1; x += postEvery) for (const z of [lane + 1.2, -lane - 1.2]) posts.push([x, z]);
  const pm = new THREE.InstancedMesh(postGeo, postMat, posts.length), bm = new THREE.InstancedMesh(box(0.13, 0.18, 0.13), bandMat, posts.length);
  posts.forEach(([x, z], i) => { pm.setMatrixAt(i, mat4.makeTranslation(x, 0.5, z)); bm.setMatrixAt(i, mat4.makeTranslation(x, 0.85, z)); });
  g.add(pm, bm);
  // trees: seeded positions beyond the verges, conical crowns on trunks
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const crown = new THREE.ConeGeometry(1.6, 6, 7), trunk = new THREE.CylinderGeometry(0.18, 0.25, 2, 6);
  const nT = Math.floor(L / 6), cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: "#1f3324", roughness: 1 }), nT);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: texture("bark", 1, 2), color: "#c9c2bb", roughness: 1 }), nT);
  for (let i = 0; i < nT; i++) {
    const side = rnd() < 0.5 ? -1 : 1, x = x0 + rnd() * L, z = side * (lane + 7 + rnd() * 30), k = 0.7 + rnd() * 0.7;
    cm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 2 + 3 * k, z), new THREE.Quaternion(), new THREE.Vector3(k, k, k)));
    tm.setMatrixAt(i, mat4.makeTranslation(x, 1, z));
  }
  g.add(cm, tm);
  return { group: g, posts };
}
