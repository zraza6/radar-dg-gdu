// Procedural builders for the scenes. One unit = one metre; x forward, y up, z to the right.
// Dimensions are typical values (research/sources.json, entries typical-* and assumption-*);
// nothing here is a model of a real product or brand.
import * as THREE from "three";

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** wet-able asphalt: roughness falls as the rain rate rises (wet look), declared illustrative */
export function asphalt(rain) {
  const wet = Math.min(1, rain / 20);
  return new THREE.MeshStandardMaterial({ color: new THREE.Color("#1d2126").lerp(new THREE.Color("#121518"), wet), roughness: 0.88 - 0.6 * wet, metalness: 0 });
}

/**
 * A dual carriageway along +x from x0 to x1. Ego carriageway z ∈ [0, 2·lane], hard shoulder after it,
 * concrete barrier at z = −0.5, opposite carriageway z ∈ [−1 − 2·lane, −1].
 */
export function dualCarriageway({ x0 = -60, x1 = 420, lane = 3.5, rain = 0 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2;
  const road = asphalt(rain), verge = new THREE.MeshStandardMaterial({ color: "#1b241d", roughness: 1 });
  const paint = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.6, emissive: "#2a2d31" });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const W = 2 * lane, shoulder = 2.5;
  add(new THREE.PlaneGeometry(L, W + shoulder).rotateX(-Math.PI / 2), road, cx, 0, (W + shoulder) / 2);
  add(new THREE.PlaneGeometry(L, W + 1).rotateX(-Math.PI / 2), road, cx, 0, -1 - W / 2);
  add(new THREE.PlaneGeometry(L, 60).rotateX(-Math.PI / 2), verge, cx, -0.02, W + shoulder + 30);
  add(new THREE.PlaneGeometry(L, 60).rotateX(-Math.PI / 2), verge, cx, -0.02, -1 - W - 30);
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
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0e1318", roughness: 0.08, metalness: 0.2 });
  const profile = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const ext = (shape, depth, mat, z) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 6 });
    geo.translate(0, 0, -depth / 2 + z); const m = new THREE.Mesh(geo, mat); g.add(m); return m;
  };
  ext(profile([[-4.46, 0.3], [-4.48, 0.92], [-3.9, 1.0], [-1.25, 1.0], [-0.12, 0.8], [-0.03, 0.45], [-0.08, 0.3]]), 1.72, body, 0);
  ext(profile([[-3.95, 0.98], [-3.55, 1.41], [-1.95, 1.43], [-1.28, 0.99]]), 1.5, glass, 0);
  ext(profile([[-3.78, 1.3], [-3.5, 1.44], [-1.98, 1.46], [-1.75, 1.3]]), 1.56, body, 0); // roof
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
