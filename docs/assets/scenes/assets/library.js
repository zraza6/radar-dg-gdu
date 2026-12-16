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
export function countryRoad({ x0 = -60, x1 = 320, lane = 3.5, rain = 0, postEvery = 10, seed = 7, snow = false } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2;
  const paint = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.6, emissive: "#2a2d31" });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const roadMat = asphalt(rain, L, 2 * lane + 1); if (snow) roadMat.color.set("#c9ced3"); // slush-covered surface
  add(new THREE.PlaneGeometry(L, 2 * lane + 1).rotateX(-Math.PI / 2), roadMat, cx, 0, 0);
  const vergeMat = grassMat(L, 120); if (snow) { vergeMat.color.set("#ffffff"); vergeMat.emissive = new THREE.Color("#5d636b"); } // snow cover, texture faintly visible
  add(new THREE.PlaneGeometry(L, 120).rotateX(-Math.PI / 2), vergeMat, cx, -0.02, 0);
  if (snow) { // darker tyre tracks along the wheel paths of both lanes
    const track = new THREE.MeshStandardMaterial({ color: "#2f3438", roughness: 0.5 });
    for (const z of [lane / 2 - 0.8, lane / 2 + 0.8, -lane / 2 - 0.8, -lane / 2 + 0.8]) add(new THREE.PlaneGeometry(L, 0.35).rotateX(-Math.PI / 2), track, cx, 0.006, z);
  }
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
  const nT = Math.floor(L / (snow ? 3 : 6)), cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: snow ? "#5b6b62" : "#1f3324", roughness: 1 }), nT);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: texture("bark", 1, 2), color: "#c9c2bb", roughness: 1 }), nT);
  for (let i = 0; i < nT; i++) {
    const side = rnd() < 0.5 ? -1 : 1, x = x0 + rnd() * L, z = side * (lane + 7 + rnd() * 30), k = 0.7 + rnd() * 0.7;
    cm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 2 + 3 * k, z), new THREE.Quaternion(), new THREE.Vector3(k, k, k)));
    tm.setMatrixAt(i, mat4.makeTranslation(x, 1, z));
  }
  g.add(cm, tm);
  return { group: g, posts };
}

/** facade texture drawn in code: a grid of windows, some lit (seeded); appearance only */
function facadeTexture(seed, lit = 0.35, day = false) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d");
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const walls = ["#b9ad9c", "#a99f94", "#c4b7a2", "#9e9a92"];
  g.fillStyle = day ? walls[Math.floor(rnd() * walls.length)] : "#1a1d22"; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const on = rnd() < lit; g.fillStyle = day ? (rnd() < 0.15 ? "#5d6670" : "#2f363d") : on ? (rnd() < 0.5 ? "#f3d9a0" : "#e8e1c8") : "#0c0e11";
    g.fillRect(x * 32 + 7, y * 32 + 6, 18, 20);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/**
 * A city street at night along +x: two lanes (z ∈ [−lane, lane]), a parking lane and a kerbed
 * pavement on each side, terraced buildings with lit windows, and street lamps every `lampEvery` m
 * (typical spacing, assumed) whose light pools are drawn as soft discs on the ground.
 * Returns the group and LiDAR boxes for the buildings and lamp posts.
 */
export function cityStreet({ x0 = -60, x1 = 260, lane = 3.5, parking = 2.2, pavement = 3, lampEvery = 30, seed = 11, day = false, heights = [7, 15] } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2, boxes = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const kerbZ = lane + parking;
  add(new THREE.PlaneGeometry(L, 2 * kerbZ).rotateX(-Math.PI / 2), asphalt(0, L, 2 * kerbZ), cx, 0, 0);
  const paveMat = new THREE.MeshStandardMaterial({ color: "#4a4e53", roughness: 0.9 });
  const paint = new THREE.MeshStandardMaterial({ color: "#c9cdd2", roughness: 0.6 });
  for (const sgn of [-1, 1]) {
    add(box(L, 0.15, pavement), paveMat, cx, 0.075, sgn * (kerbZ + pavement / 2));
    add(new THREE.PlaneGeometry(L, 0.12).rotateX(-Math.PI / 2), paint, cx, 0.005, sgn * lane); // parking line
  }
  const dash = new THREE.PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2), n = Math.floor(L / 9), m4 = new THREE.Matrix4();
  const dashes = new THREE.InstancedMesh(dash, paint, n);
  for (let i = 0; i < n; i++) dashes.setMatrixAt(i, m4.makeTranslation(x0 + 1.5 + i * 9, 0.005, 0));
  g.add(dashes);
  // terraced buildings: 8–16 m wide, 7–15 m high, lit windows
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const sgn of [-1, 1]) {
    let x = x0;
    while (x < x1) {
      const w = 8 + rnd() * 8, h = heights[0] + rnd() * (heights[1] - heights[0]), d = 10, zc = sgn * (kerbZ + pavement + d / 2);
      const tex = facadeTexture(Math.floor(rnd() * 1e6), 0.35, day); tex.repeat.set(w / 8, h / 8);
      const side = day ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }) : new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.28, roughness: 0.8 });
      const plain = new THREE.MeshStandardMaterial({ color: day ? "#8d857b" : "#16191d", roughness: 0.9 });
      const mats = [plain, plain, plain, plain, plain, plain]; mats[sgn > 0 ? 5 : 4] = side; // street-facing face
      const b = new THREE.Mesh(box(w - 0.3, h, d), mats); b.position.set(x + w / 2, h / 2, zc); g.add(b);
      boxes.push({ id: "building", rho: 0.5, min: [x + 0.15, 0, zc - d / 2], max: [x + w - 0.15, h, zc + d / 2] });
      x += w;
    }
  }
  // street lamps: pole, head, and a soft light pool on the ground (additive disc, illustrative)
  const poleMat = new THREE.MeshStandardMaterial({ color: "#3b4045", roughness: 0.6, metalness: 0.5 });
  const headMat = new THREE.MeshStandardMaterial({ color: "#fff1d0", emissive: "#ffd9a0", emissiveIntensity: day ? 0 : 3 });
  const pc = document.createElement("canvas"); pc.width = pc.height = 128; const pg = pc.getContext("2d");
  const grad = pg.createRadialGradient(64, 64, 0, 64, 64, 64); grad.addColorStop(0, "rgba(255,214,160,0.55)"); grad.addColorStop(1, "rgba(255,214,160,0)");
  pg.fillStyle = grad; pg.fillRect(0, 0, 128, 128);
  const poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const lamps = [];
  for (let x = 0; x <= x1; x += lampEvery) for (const sgn of [-1, 1]) {
    const z = sgn * (kerbZ + 0.5), xx = x + (sgn > 0 ? lampEvery / 2 : 0);
    add(new THREE.CylinderGeometry(0.08, 0.1, 8, 8), poleMat, xx, 4, z);
    add(box(0.5, 0.12, 0.25), headMat, xx, 8, z - sgn * 0.6);
    if (!day) add(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), poolMat, xx, 0.02, z - sgn * 2.5);
    boxes.push({ id: "lamp", rho: 0.6, min: [xx - 0.1, 0, z - 0.1], max: [xx + 0.1, 8, z + 0.1] });
    lamps.push([xx, z]);
  }
  return { group: g, boxes, kerbZ, lamps };
}

/**
 * A pedestrian, 1.75 m tall (typical), built from capsules. setPose(phase) sets a simple walk
 * cycle: hips ±25°, knees bend in the swing phase, arms swing in counter-phase (a sinusoidal
 * approximation of measured gait curves; illustrative). Origin at the feet, facing +x.
 */
export function pedestrian({ cloth = "#23272c", skin = "#8a6b5a" } = {}) {
  const g = new THREE.Group(), clothM = new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.95 });
  const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8 });
  const cap = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
  const torso = cap(0.17, 0.42, clothM); torso.position.y = 1.22; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), skinM); head.position.y = 1.64; g.add(head);
  const limb = (x, y, z, r, upper, lower, mat) => {
    const hip = new THREE.Group(); hip.position.set(x, y, z); g.add(hip);
    const a = cap(r, upper, mat); a.position.y = -upper / 2 - r; hip.add(a);
    const knee = new THREE.Group(); knee.position.y = -upper - 2 * r; hip.add(knee);
    const b = cap(r * 0.9, lower, mat); b.position.y = -lower / 2 - r; knee.add(b);
    const end = new THREE.Object3D(); end.position.y = -lower - 2 * r; knee.add(end); // foot or hand
    return { hip, knee, end };
  };
  const legs = [limb(0, 0.92, -0.1, 0.07, 0.3, 0.3, clothM), limb(0, 0.92, 0.1, 0.07, 0.3, 0.3, clothM)];
  const arms = [limb(0, 1.45, -0.23, 0.05, 0.22, 0.2, clothM), limb(0, 1.45, 0.23, 0.05, 0.22, 0.2, clothM)];
  const D = Math.PI / 180;
  function setPose(phase) {
    for (let i = 0; i < 2; i++) {
      const p = phase * 2 * Math.PI + i * Math.PI;
      legs[i].hip.rotation.z = 25 * D * Math.sin(p);
      legs[i].knee.rotation.z = -35 * D * Math.max(0, Math.sin(p + Math.PI / 2));
      arms[i].hip.rotation.z = -20 * D * Math.sin(p);
      arms[i].knee.rotation.z = 15 * D;
    }
    torso.position.y = 1.22 + 0.02 * Math.cos(2 * phase * 2 * Math.PI); // vertical bob twice per cycle
  }
  setPose(0);
  // world positions of the feet and hands (left foot, right foot, left hand, right hand)
  const ends = () => [legs[0], legs[1], arms[0], arms[1]].map((l) => l.end.getWorldPosition(new THREE.Vector3()));
  return { group: g, setPose, ends };
}

/** A generic panel van (5.2 × 2.0 × 2.2 m; typical). Origin at the front bumper, facing +x. */
export function van({ color = "#d7dadd" } = {}) {
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0b1015", roughness: 0.06, metalness: 0.3 });
  const sh = new THREE.Shape();
  sh.moveTo(-0.05, 0.32); sh.quadraticCurveTo(0.02, 0.6, -0.08, 0.95); sh.lineTo(-0.9, 1.25); sh.lineTo(-1.25, 2.15);
  sh.lineTo(-5.15, 2.2); sh.lineTo(-5.2, 0.34); sh.lineTo(-4.55, 0.32); sh.absarc(-4.1, 0.32, 0.42, Math.PI, 0, true);
  sh.lineTo(-1.32, 0.32); sh.absarc(-0.9, 0.32, 0.42, Math.PI, 0, true); sh.lineTo(-0.05, 0.32);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.9, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -0.95); g.add(new THREE.Mesh(geo, paint));
  const ws = new THREE.Shape(); ws.moveTo(-0.84, 1.3); ws.lineTo(-1.2, 2.1); ws.lineTo(-1.95, 2.1); ws.lineTo(-1.95, 1.3); ws.lineTo(-0.84, 1.3);
  const wg = new THREE.ExtrudeGeometry(ws, { depth: 1.96, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }); wg.translate(0, 0, -0.98); g.add(new THREE.Mesh(wg, glass));
  const tyre = new THREE.MeshStandardMaterial({ color: "#121416", roughness: 0.9 });
  for (const x of [-0.9, -4.1]) for (const z of [-0.85, 0.85]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 24).rotateX(Math.PI / 2), tyre); w.position.set(x, 0.35, z); g.add(w); }
  return { group: g, length: 5.2, width: 2.0, height: 2.2 };
}

/**
 * A cyclist on a bicycle (1.8 m long, wheels 0.7 m; typical). setPose(phase) turns the wheels and
 * cranks; the legs follow the pedals. Origin at the rear wheel's contact point, facing +x.
 * The rear light is emissive (illustrative).
 */
export function cyclist({ jacket = "#2e5b8a" } = {}) {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: "#2b2f33", roughness: 0.4, metalness: 0.7 });
  const tyre = new THREE.MeshStandardMaterial({ color: "#111315", roughness: 0.9 });
  const cloth = new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: "#1d2024", roughness: 0.95 });
  const wheel = (x) => { const w = new THREE.Group(); w.add(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 32), tyre));
    for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.64, 4), steel); sp.rotation.z = (i * Math.PI) / 8; w.add(sp); }
    w.position.set(x, 0.35, 0); g.add(w); return w; };
  const rear = wheel(0.35), front = wheel(1.45);
  const tube = (a, b, r = 0.018) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), steel);
    m.userData.len = A.distanceTo(B); m.position.copy(A).lerp(B, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(m); return m; };
  tube([0.35, 0.35, 0], [0.8, 0.38, 0]); tube([0.8, 0.38, 0], [0.62, 0.9, 0]); tube([0.62, 0.9, 0], [1.25, 0.88, 0]); tube([1.25, 0.88, 0], [0.8, 0.38, 0]);
  tube([0.35, 0.35, 0], [0.62, 0.9, 0]); tube([1.25, 0.88, 0], [1.45, 0.35, 0]); tube([1.25, 0.88, 0], [1.2, 1.05, 0]); tube([1.2, 1.05, -0.25], [1.2, 1.05, 0.25]);
  const crank = new THREE.Group(); crank.position.set(0.8, 0.38, 0); g.add(crank);
  // rider: torso leaning forward, head, arms to the bars
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.45, 4, 10), cloth); torso.position.set(0.85, 1.28, 0); torso.rotation.z = -0.75; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), dark); head.position.set(1.1, 1.62, 0); g.add(head);
  for (const z of [-0.2, 0.2]) tube([0.95, 1.45, z], [1.2, 1.05, z * 1.1], 0.04).material = cloth;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: "#ff2a2a", emissive: "#ff2a2a", emissiveIntensity: 3 })); lamp.position.set(0.12, 0.85, 0); g.add(lamp);
  const legs = [-0.12, 0.12].map((z) => ({ thigh: tube([0.62, 0.95, z], [0.75, 0.6, z], 0.06), shin: tube([0.75, 0.6, z], [0.8, 0.25, z], 0.05), z }));
  legs.forEach((l) => { l.thigh.material = dark; l.shin.material = dark; });
  const hip = new THREE.Vector3(0.62, 0.95, 0), Lt = 0.45, Ls = 0.45;
  function setPose(phase) {
    const a = phase * 2 * Math.PI; rear.rotation.z = front.rotation.z = -a * 2.8; // wheel turns 2.8 times per crank turn (gear ratio, assumed)
    crank.rotation.z = -a;
    legs.forEach((l, i) => {
      const ang = -a + i * Math.PI, foot = new THREE.Vector3(0.8 + 0.17 * Math.cos(ang), 0.38 + 0.17 * Math.sin(ang), l.z);
      const h = hip.clone().setZ(l.z), d = Math.min(h.distanceTo(foot), Lt + Ls - 1e-3);
      const mid = h.clone().lerp(foot, 0.5), dir = foot.clone().sub(h).normalize(), off = Math.sqrt(Math.max(0, Lt * Lt - (d / 2) ** 2));
      const knee = mid.add(new THREE.Vector3(dir.y, -dir.x, 0).multiplyScalar(-off)); // knee bends forward (two-bone solve)
      for (const [m, A, B] of [[l.thigh, h, knee], [l.shin, knee, foot]]) { m.position.copy(A).lerp(B, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); m.scale.y = A.distanceTo(B) / m.userData.len; }
    });
  }
  setPose(0);
  return { group: g, setPose, length: 1.8 };
}

/**
 * A one-direction road tunnel along +x: two lanes (z ∈ [−lane, lane]), raised walkways, vertical
 * walls rising into a vaulted ceiling, LED light strips every `lightEvery` m and green emergency
 * signs every 150 m (typical, assumed). Returns the group, LiDAR boxes and the light positions.
 */
export function tunnel({ x0 = -60, x1 = 420, lane = 3.5, lightEvery = 10 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2, W = lane + 1.2, H = 4.6, R = W; // half-width, wall height, vault radius
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.PlaneGeometry(L, 2 * lane).rotateX(-Math.PI / 2), asphalt(0, L, 2 * lane), cx, 0, 0);
  const concrete = new THREE.MeshStandardMaterial({ color: "#8c9196", roughness: 0.85 }), tile = new THREE.MeshStandardMaterial({ color: "#c7ccd0", roughness: 0.6 });
  const paint = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.6 });
  for (const sgn of [-1, 1]) {
    add(box(L, 0.25, 1.2), concrete, cx, 0.125, sgn * (lane + 0.6)); // walkway
    add(box(L, H, 0.3), tile, cx, H / 2, sgn * (W + 0.15)); // wall with light tiles
    add(new THREE.PlaneGeometry(L, 0.15).rotateX(-Math.PI / 2), paint, cx, 0.005, sgn * (lane - 0.15));
  }
  // half cylinder, axis along x, arch above the walls: a cylinder vertex (r·sinθ, h, r·cosθ) rotated by
  // −90° about z becomes (h, −r·sinθ, r·cosθ), so θ ∈ [π, 2π] gives the upper half
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 32, 1, true, Math.PI, Math.PI).rotateZ(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#3b4046", roughness: 0.9, side: THREE.BackSide }));
  vault.position.set(cx, H, 0); g.add(vault);
  const dash = new THREE.PlaneGeometry(3, 0.12).rotateX(-Math.PI / 2), n = Math.floor(L / 9), m4 = new THREE.Matrix4();
  const dashes = new THREE.InstancedMesh(dash, paint, n); for (let i = 0; i < n; i++) dashes.setMatrixAt(i, m4.makeTranslation(x0 + 1.5 + i * 9, 0.005, 0)); g.add(dashes);
  const ledMat = new THREE.MeshStandardMaterial({ color: "#f4f7fa", emissive: "#e7eef6", emissiveIntensity: 2.4 });
  const nl = Math.floor(L / lightEvery), leds = new THREE.InstancedMesh(box(1.6, 0.08, 0.25), ledMat, nl * 2), lights = [];
  for (let i = 0; i < nl; i++) for (const sgn of [-1, 1]) { const x = x0 + i * lightEvery, z = sgn * 2.2; leds.setMatrixAt(i * 2 + (sgn > 0), m4.makeTranslation(x, H + Math.sqrt(R * R - z * z) - 0.12, z)); /* on the vault */ if (sgn > 0) lights.push(x); }
  g.add(leds);
  const sign = new THREE.MeshStandardMaterial({ color: "#2fae6a", emissive: "#2fae6a", emissiveIntensity: 1.5 });
  for (let x = 75; x < x1; x += 150) add(box(0.6, 0.35, 0.05), sign, x, 2.6, W - 0.02);
  const boxes = [
    { id: "wall", rho: 0.7, min: [x0, 0, W], max: [x1, H + R, W + 0.3] }, { id: "wall", rho: 0.7, min: [x0, 0, -W - 0.3], max: [x1, H + R, -W] },
    { id: "ceiling", rho: 0.3, min: [x0, H + R * 0.7, -W], max: [x1, H + R, W] }, // the vault, approximated by a slab for LiDAR
  ];
  return { group: g, boxes, lights, halfWidth: W, height: H + R };
}

/**
 * A roe deer built in code: about 0.7 m at the shoulder, 1.1 m long (typical, assumed). Origin on
 * the ground under the middle of the body, facing +x. setPose(phase, { walk, head, look }) moves
 * the legs in a walk (0 = standing), lowers the head (0 = up, 1 = grazing) and turns it (radians).
 * The eyes have an emissive material (`eyes`) and screen-sized glints (`glint`, set its opacity) for
 * eyeshine; the scene sets both (illustrative).
 */
export function deer({ coat = "#5e4532" } = {}) {
  const g = new THREE.Group(), D = Math.PI / 180;
  const coatM = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.95 });
  const pale = new THREE.MeshStandardMaterial({ color: "#d8d0c2", roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1b1714", roughness: 0.7 });
  const eyeM = new THREE.MeshStandardMaterial({ color: "#0d0d0d", emissive: "#d8f0c0", emissiveIntensity: 0 });
  const ell = (rx, ry, rz, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.scale.set(rx, ry, rz); return m; };
  const cap = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat);
  // trunk: a slim barrel with a deeper chest in front and rounded haunches behind
  const body = ell(0.4, 0.14, 0.12, coatM); body.position.set(0, 0.6, 0); g.add(body);
  const chest = ell(0.2, 0.17, 0.125, coatM); chest.position.set(0.24, 0.6, 0); g.add(chest);
  const haunch = ell(0.21, 0.16, 0.13, coatM); haunch.position.set(-0.25, 0.62, 0); g.add(haunch);
  const rump = ell(0.06, 0.1, 0.1, pale); rump.position.set(-0.43, 0.63, 0); g.add(rump); // white rump patch
  // neck pivot at the withers: the head and neck rotate together. Neck about 40° from vertical.
  const neckPivot = new THREE.Group(); neckPivot.position.set(0.34, 0.66, 0); g.add(neckPivot);
  const neck = cap(0.06, 0.22, coatM); neck.position.set(0.11, 0.13, 0); neck.rotation.z = -40 * D; neckPivot.add(neck);
  const headG = new THREE.Group(); headG.position.set(0.22, 0.27, 0); neckPivot.add(headG);
  const skull = ell(0.09, 0.06, 0.055, coatM); skull.position.set(0.03, 0, 0); headG.add(skull);
  const muzzle = ell(0.08, 0.038, 0.036, coatM); muzzle.position.set(0.12, -0.035, 0); muzzle.rotation.z = -25 * D; headG.add(muzzle);
  const nose = ell(0.022, 0.022, 0.03, dark); nose.position.set(0.19, -0.065, 0); headG.add(nose);
  const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), eyeM); e.position.set(0.06, 0.02, s * 0.05); headG.add(e); return e; });
  // eyeshine: small screen-sized glints beside the eyes, so they read at a distance (illustrative)
  const gc = document.createElement("canvas"); gc.width = gc.height = 64; const gg = gc.getContext("2d");
  const gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(235,255,215,1)"); gr.addColorStop(0.35, "rgba(190,240,170,0.6)"); gr.addColorStop(1, "rgba(160,220,150,0)");
  gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64);
  const glintM = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, opacity: 0 });
  for (const s of [-1, 1]) { const gl = new THREE.Sprite(glintM); gl.scale.setScalar(0.011); gl.position.set(0.075, 0.02, s * 0.06); headG.add(gl); }
  for (const s of [-1, 1]) {
    const ear = ell(0.028, 0.08, 0.045, coatM); ear.position.set(-0.03, 0.08, s * 0.065); ear.rotation.x = s * 35 * D; ear.rotation.z = 15 * D; headG.add(ear);
  }
  // legs: hip/shoulder joint, upper and lower segment, hoof
  const leg = (x, z, y = 0.5) => {
    const hip = new THREE.Group(); hip.position.set(x, y, z); g.add(hip);
    const a = cap(0.035, 0.16, coatM); a.position.y = -0.12; hip.add(a);
    const knee = new THREE.Group(); knee.position.y = -0.24; hip.add(knee);
    const b = cap(0.022, 0.2, coatM); b.position.y = -0.12; knee.add(b);
    const hoof = new THREE.Mesh(box(0.05, 0.03, 0.035), dark); hoof.position.set(0.01, -0.245, 0); knee.add(hoof);
    return { hip, knee };
  };
  const legs = [leg(0.34, -0.08), leg(0.34, 0.08), leg(-0.32, -0.08, 0.485), leg(-0.32, 0.08, 0.485)]; // FL, FR, HL, HR
  const REST = [[0, 0], [0, 0], [15 * D, -30 * D], [15 * D, -30 * D]]; // hind legs: stifle forward, hock back
  const PH = [0, 0.5, 0.75, 0.25]; // lateral-sequence walk: each foot a quarter cycle after the previous
  function setPose(phase, { walk = 0, head = 0, look = 0 } = {}) {
    legs.forEach((l, i) => {
      const p = (phase + PH[i]) * 2 * Math.PI;
      l.hip.rotation.z = REST[i][0] + walk * 18 * D * Math.sin(p);
      l.knee.rotation.z = REST[i][1] + walk * (i < 2 ? 1 : -1) * 30 * D * Math.max(0, Math.sin(p + Math.PI / 2));
    });
    neckPivot.rotation.z = -head * 95 * D; // grazing: neck swings down to the ground
    neckPivot.rotation.y = look;
    body.position.y = 0.6 + walk * 0.01 * Math.cos(4 * Math.PI * phase);
  }
  setPose(0);
  return { group: g, setPose, eyes: eyeM, glint: glintM };
}

/**
 * An underground car park (typical dimensions, assumed): bays 2.5 × 5 m, aisles 6 m, clear height
 * 2.6 m, columns every three bays, luminaires over the aisles. Rows run along z; the ego row has its
 * front wall at x = 0.5 and the car park extends towards −x. The ceiling is one-sided (seen from
 * below only) so the top view looks through it. Returns the group, LiDAR boxes, the bays (front
 * bumper x, centre z, facing) and the luminaire positions.
 */
export function carPark({ z0 = -20, z1 = 20, bay = 2.5, depth = 5, aisle = 6, height = 2.6 } = {}) {
  const g = new THREE.Group(), boxes = [], bays = [], lights = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  // rows from the front wall: row (nose +x), aisle, two rows back to back, aisle, two rows, aisle, row, wall
  const rows = [], aisles = [];
  let x = 0;
  rows.push([x - depth, x, 1]); x -= depth; aisles.push([x - aisle, x]); x -= aisle;
  rows.push([x - depth, x, -1]); x -= depth; rows.push([x - depth, x, 1]); x -= depth; aisles.push([x - aisle, x]); x -= aisle;
  rows.push([x - depth, x, -1]); x -= depth; rows.push([x - depth, x, 1]); x -= depth; aisles.push([x - aisle, x]); x -= aisle;
  rows.push([x - depth, x, -1]); x -= depth;
  const xEnd = x, L = 0.5 - xEnd + 0.5, W = z1 - z0 + 1, cx = (0.5 + xEnd) / 2, cz = (z0 + z1) / 2;
  const concrete = new THREE.MeshStandardMaterial({ color: "#8a8c8d", roughness: 0.92 });
  add(new THREE.PlaneGeometry(L, W).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#6f7274", roughness: 0.85 }), cx, 0, cz);
  const ceil = add(new THREE.PlaneGeometry(L, W).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#5d6062", roughness: 1 }), cx, height, cz);
  ceil.material.side = THREE.FrontSide;
  for (const [wx, sgn] of [[0.5, 1], [xEnd - 0.2, -1]]) { // end walls, seen from inside
    add(box(0.3, height, W), concrete, wx + sgn * 0.15, height / 2, cz);
    boxes.push({ id: "wall", rho: 0.5, min: [wx + (sgn > 0 ? 0 : -0.3), 0, z0 - 0.5], max: [wx + (sgn > 0 ? 0.3 : 0), height, z1 + 0.5] });
  }
  // bay lines and the bays themselves
  const paint = new THREE.MeshStandardMaterial({ color: "#dfe2e4", roughness: 0.6 }), m4 = new THREE.Matrix4();
  const nb = Math.round((z1 - z0) / bay), line = new THREE.PlaneGeometry(depth, 0.1).rotateX(-Math.PI / 2);
  const lines = new THREE.InstancedMesh(line, paint, rows.length * (nb + 1)); let li = 0;
  for (const [xa, xb, facing] of rows) {
    for (let i = 0; i <= nb; i++) lines.setMatrixAt(li++, m4.makeTranslation((xa + xb) / 2, 0.004, z0 + i * bay));
    for (let i = 0; i < nb; i++) bays.push({ xf: facing > 0 ? xb - 0.3 : xa + 0.3, z: z0 + (i + 0.5) * bay, facing });
  }
  g.add(lines);
  // columns (0.6 m square, painted band) every three bays on the lines between back-to-back rows
  const colMat = new THREE.MeshStandardMaterial({ color: "#9b9d9e", roughness: 0.9 });
  const band = new THREE.MeshStandardMaterial({ color: "#e0b030", roughness: 0.6 });
  for (let r = 1; r < rows.length; r++) if (rows[r][1] === rows[r - 1][0]) {
    const xc = rows[r][1];
    for (let zc = z0; zc <= z1 + 1e-6; zc += 3 * bay) {
      add(box(0.6, height, 0.6), colMat, xc, height / 2, zc); add(box(0.62, 0.5, 0.62), band, xc, 0.6, zc);
      boxes.push({ id: "column", rho: 0.5, min: [xc - 0.3, 0, zc - 0.3], max: [xc + 0.3, height, zc + 0.3] });
    }
  }
  // luminaires: emissive strips along the middle of each aisle every 5 m
  const lum = new THREE.MeshStandardMaterial({ color: "#f4f7fa", emissive: "#eef4ff", emissiveIntensity: 2.2 });
  for (const [xa, xb] of aisles) for (let zc = z0 + 2.5; zc < z1; zc += 5) { add(box(0.15, 0.06, 1.2), lum, (xa + xb) / 2, height - 0.05, zc); lights.push([(xa + xb) / 2, zc]); }
  return { group: g, boxes, bays, lights, rows, aisles, height };
}

/**
 * A child's bicycle (20-inch wheels, about 1.3 m long; typical, assumed) lying on its side, so it is
 * about 0.35 m high. Origin on the ground at its centre; the frame runs along z. Returns the group and
 * its half-extents for LiDAR boxes.
 */
export function kidsBike({ color = "#d0313d" } = {}) {
  const g = new THREE.Group(), D = Math.PI / 180;
  const frameM = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
  const tyreM = new THREE.MeshStandardMaterial({ color: "#1c1c1e", roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: "#b8bdc2", roughness: 0.3, metalness: 0.8 });
  const R = 0.25, wb = 0.42; // wheel radius, half wheelbase
  const wheel = (z, y) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.028, 8, 28), tyreM); t.rotation.x = Math.PI / 2; t.position.set(0, y, z); g.add(t);
    for (let k = 0; k < 8; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 2 * R, 4), steel); sp.rotation.set(0, k * 22.5 * D, Math.PI / 2); sp.position.set(0, y, z); g.add(sp); }
  };
  wheel(-wb, 0.03); wheel(wb, 0.05);
  const tube = (a, b, r = 0.018, m = frameM) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), mid = A.clone().add(B).multiplyScalar(0.5), dir = B.clone().sub(A);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 8), m);
    c.position.copy(mid); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); g.add(c);
  };
  // frame lying flat (in the x–z plane, slightly raised by the pedals and bars)
  const bb = [0.0, 0.1, -0.05], seat = [0.24, 0.11, -0.12], headT = [0.22, 0.12, 0.3];
  tube([0, 0.05, -wb], bb); tube(bb, seat); tube(seat, headT); tube(bb, headT); tube([0, 0.05, -wb], seat, 0.012);
  tube(headT, [0, 0.07, wb], 0.016, steel); // fork
  tube([0.34, 0.12, 0.33], [0.1, 0.32, 0.33], 0.014, steel); // handlebar sticking up from the ground
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.2), tyreM); saddle.position.set(0.3, 0.12, -0.13); g.add(saddle);
  tube([0, 0.1, -0.05], [0.0, 0.3, -0.05], 0.01, steel); // pedal crank pointing up
  return { group: g, half: [0.36, 0.35, 0.68] };
}

/** rail top above the ground: ballast, sleeper and rail stacked (typical, assumed) */
export const RAIL_TOP = 0.62;

/**
 * A single electrified track along +x on a snowy plain (typical dimensions, assumed): standard
 * gauge 1.435 m, sleepers every 0.6 m, a ballast bed, catenary masts every 60 m with contact and
 * messenger wires, and snow-laden conifers. Returns the group and LiDAR boxes for the masts.
 */
export function railLine({ x0 = -120, x1 = 1400, seed = 31, mastEvery = 60 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, cx = (x0 + x1) / 2, boxes = [], m4 = new THREE.Matrix4();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const snowM = grassMat(L, 240); snowM.color.set("#ffffff"); snowM.emissive = new THREE.Color("#5d636b");
  add(new THREE.PlaneGeometry(L, 240).rotateX(-Math.PI / 2), snowM, cx, -0.02, 0);
  // ballast bed: trapezoid 4.4 m at the foot, 3.0 m at the top, 0.35 m high, dusted with snow
  const bed = new THREE.Shape(); bed.moveTo(-2.2, 0); bed.lineTo(2.2, 0); bed.lineTo(1.5, 0.35); bed.lineTo(-1.5, 0.35); bed.closePath();
  const bedGeo = new THREE.ExtrudeGeometry(bed, { depth: L, bevelEnabled: false }).rotateY(Math.PI / 2); // z-y section, extruded along x
  add(bedGeo, new THREE.MeshStandardMaterial({ color: "#b9bcc0", roughness: 1 }), x0, 0, 0);
  const n = Math.floor(L / 0.6), sl = new THREE.InstancedMesh(box(0.26, 0.16, 2.6), new THREE.MeshStandardMaterial({ color: "#8a857e", roughness: 0.95 }), n);
  for (let i = 0; i < n; i++) sl.setMatrixAt(i, m4.makeTranslation(x0 + 0.3 + i * 0.6, 0.38, 0));
  g.add(sl);
  const railM = new THREE.MeshStandardMaterial({ color: "#8e9399", roughness: 0.35, metalness: 0.85 });
  for (const s of [-1, 1]) add(box(L, 0.16, 0.07), railM, cx, RAIL_TOP - 0.08, s * (1.435 / 2 + 0.035)); // gauge between inner faces
  // catenary: masts on the left (z = −3.2), cantilever arm, contact wire 5.5 m and messenger 6.8 m above rail
  const mastM = new THREE.MeshStandardMaterial({ color: "#7d848b", roughness: 0.6, metalness: 0.5 });
  const nm = Math.floor(L / mastEvery) + 1, mast = new THREE.InstancedMesh(box(0.3, 7.6, 0.3), mastM, nm), arm = new THREE.InstancedMesh(box(0.1, 0.1, 3.4), mastM, nm);
  for (let i = 0; i < nm; i++) {
    const x = x0 + i * mastEvery;
    mast.setMatrixAt(i, m4.makeTranslation(x, 3.8, -3.2)); arm.setMatrixAt(i, m4.makeTranslation(x, RAIL_TOP + 6.8, -1.6));
    boxes.push({ id: "mast", rho: 0.6, min: [x - 0.15, 0, -3.35], max: [x + 0.15, 7.6, -3.05] });
  }
  g.add(mast, arm);
  const wireM = new THREE.LineBasicMaterial({ color: "#2a2e33" });
  for (const y of [5.5, 6.8]) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, RAIL_TOP + y, 0), new THREE.Vector3(x1, RAIL_TOP + y, 0)]), wireM));
  // conifers with snow, seeded, 12–90 m from the track
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const crown = new THREE.ConeGeometry(1.8, 7, 7), trunk = new THREE.CylinderGeometry(0.2, 0.28, 2, 6), nT = Math.floor(L / 4);
  const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: "#5b6b62", roughness: 1 }), nT);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: texture("bark", 1, 2), color: "#c9c2bb", roughness: 1 }), nT);
  for (let i = 0; i < nT; i++) {
    const side = rnd() < 0.5 ? -1 : 1, x = x0 + rnd() * L, z = side * (12 + rnd() * 78), k = 0.7 + rnd() * 0.8;
    cm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 2 + 3.5 * k, z), new THREE.Quaternion(), new THREE.Vector3(k, k, k)));
    tm.setMatrixAt(i, m4.makeTranslation(x, 1, z));
  }
  g.add(cm, tm);
  return { group: g, boxes };
}

/**
 * A level crossing centred at x = xc: a road across the track (6.5 m), half barriers lowered on the
 * right of each approach, St Andrew's crosses and twin red lights. setTime(t) alternates the lights
 * (about 1 Hz; illustrative). Returns the group, its LiDAR boxes and setTime.
 */
export function levelCrossing(xc, { road = 6.5 } = {}) {
  const g = new THREE.Group(), boxes = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const roadM = asphalt(0, road, 160); roadM.color.set("#ffffff"); roadM.emissive = new THREE.Color("#3a3f45"); // slush-covered
  add(new THREE.PlaneGeometry(road, 160).rotateX(-Math.PI / 2), roadM, xc, 0.01, 0);
  // the road rises to rail level over the track (ramps 4 m each side, then a level deck)
  const deckM = new THREE.MeshStandardMaterial({ color: "#9a9ea3", roughness: 0.9 });
  add(box(road, RAIL_TOP - 0.04, 5), deckM, xc, (RAIL_TOP - 0.04) / 2, 0);
  for (const s of [-1, 1]) { const r = add(box(road, 0.06, 4.1), deckM, xc, (RAIL_TOP - 0.04) / 2, s * 4.5); r.rotation.x = s * Math.atan((RAIL_TOP - 0.04) / 4); }
  add(box(road, 0.06, 3.2), new THREE.MeshStandardMaterial({ color: "#55595e", roughness: 0.9 }), xc, RAIL_TOP - 0.03, 0); // crossing panels
  const stripe = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 8; const x = c.getContext("2d");
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#f2f2f2" : "#d42a2a"; x.fillRect(i * 16, 0, 16, 8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const postM = new THREE.MeshStandardMaterial({ color: "#d9dcdf", roughness: 0.6 }), boomM = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5 });
  const lamps = [];
  for (const s of [-1, 1]) {
    const px = xc - s * (road / 2 + 0.8), pz = s * 4.2; // post beside the road, beyond the track's kinematic envelope
    add(box(0.2, 1.1, 0.2), postM, px, 0.55, pz);
    add(box(0.12, 0.12, road / 2 + 0.4).translate(0, 0, -s * (road / 4)), boomM, px, 1.0, pz).position.x = px; // lowered boom over half the road
    boxes.push({ id: "barrier", rho: 0.6, min: [px - 0.1, 0, Math.min(pz, pz - s * (road / 2 + 0.4))], max: [px + 0.1, 1.1, Math.max(pz, pz - s * (road / 2 + 0.4))] });
    // signal post: St Andrew's cross and two red lamps
    const sx = xc - s * (road / 2 + 1.6), sz = s * 3.4;
    add(box(0.1, 3.2, 0.1), postM, sx, 1.6, sz);
    for (const a of [1, -1]) { const b = add(box(0.04, 0.16, 1.1), new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.5, emissive: "#3a1010" }), sx, 2.9, sz); b.rotation.x = a * Math.PI / 4; }
    for (const dz of [-0.28, 0.28]) {
      const m = new THREE.MeshStandardMaterial({ color: "#3a0c0c", emissive: "#ff2a1a", emissiveIntensity: 0 });
      add(new THREE.CircleGeometry(0.11, 20).rotateY(-s * Math.PI / 2), m, sx - s * 0.06, 2.2, sz + dz); lamps.push(m);
    }
    boxes.push({ id: "signal", rho: 0.6, min: [sx - 0.05, 0, sz - 0.6], max: [sx + 0.05, 3.3, sz + 0.6] });
  }
  const setTime = (t) => lamps.forEach((m, i) => { m.emissiveIntensity = (Math.floor(t * 2) + i) % 2 ? 4 : 0.1; });
  setTime(0);
  return { group: g, boxes, setTime };
}

/**
 * A two-car electric regional train (each car 26 m × 2.9 m, roof 3.9 m above the rail; typical,
 * assumed), generic livery. Origin at the nose tip on the rail top, facing +x. Front lights in the
 * usual triangle, red tail lights at the back, bogies with wheels, a pantograph. Returns the group,
 * its length, the light materials and the wheels (rotate about z).
 */
export function train({ cars = 2, carLen = 26, gap = 1 } = {}) {
  const g = new THREE.Group(), W = 2.9, wheels = [];
  const body = new THREE.MeshStandardMaterial({ color: "#e8eaec", roughness: 0.35, metalness: 0.3 });
  const band = new THREE.MeshStandardMaterial({ color: "#1f6f86", roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0c1116", roughness: 0.08, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: "#2a2d31", roughness: 0.8 });
  const ext = (shape, depth, mat, bevel = 0.06) => { const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 }); geo.translate(0, 0, -depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  const L = cars * carLen + (cars - 1) * gap;
  for (let c = 0; c < cars; c++) {
    const xf = -c * (carLen + gap), xr = xf - carLen, nose = c === 0, rearNose = cars > 1 && c === cars - 1;
    // side profile: a cab (rounded lower front, raked windscreen) at each end of the unit
    const sh = new THREE.Shape();
    sh.moveTo(xf, 0.65);
    if (nose) { sh.quadraticCurveTo(xf + 0.12, 1.5, xf - 0.25, 2.25); sh.lineTo(xf - 1.75, 3.62); sh.quadraticCurveTo(xf - 2.1, 3.9, xf - 2.6, 3.9); }
    else { sh.lineTo(xf, 3.75); sh.quadraticCurveTo(xf, 3.9, xf - 0.2, 3.9); }
    if (rearNose) { sh.lineTo(xr + 2.6, 3.9); sh.quadraticCurveTo(xr + 2.1, 3.9, xr + 1.75, 3.62); sh.lineTo(xr + 0.25, 2.25); sh.quadraticCurveTo(xr - 0.12, 1.5, xr, 0.65); }
    else { sh.lineTo(xr + 0.2, 3.9); sh.quadraticCurveTo(xr, 3.9, xr, 3.75); sh.lineTo(xr, 0.65); }
    sh.closePath();
    ext(sh, W - 0.12, body);
    // windscreens: a strip just outside the raked line (offset 5 cm along its outward normal, beyond the 6 cm bevel less its own 3 cm)
    const screen = (p1, p2, sgn) => {
      const d = [p2[0] - p1[0], p2[1] - p1[1]], k = Math.hypot(...d), nx = sgn * d[1] / k, ny = -sgn * d[0] / k;
      const ws = new THREE.Shape(); ws.moveTo(p1[0] + 0.05 * nx, p1[1] + 0.05 * ny); ws.lineTo(p2[0] + 0.05 * nx, p2[1] + 0.05 * ny); ws.lineTo(p2[0] - 0.15 * nx, p2[1] - 0.15 * ny); ws.lineTo(p1[0] - 0.15 * nx, p1[1] - 0.15 * ny); ws.closePath();
      ext(ws, W - 0.5, glass, 0.03);
    };
    if (nose) {
      screen([xf - 0.33, 2.32], [xf - 1.7, 3.58], 1);
      // lights: two low, one high (the usual triangle)
      const lm = new THREE.MeshStandardMaterial({ color: "#fffbe8", emissive: "#fff3d0", emissiveIntensity: 3 });
      for (const [y, z] of [[1.05, -0.95], [1.05, 0.95], [2.1, 0]]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20).rotateY(Math.PI / 2), lm); l.position.set(xf + (y > 2 ? -0.06 : 0.13), y, z); /* just outside the bevelled nose */ g.add(l); }
      g.userData.head = lm;
    }
    if (rearNose) screen([xr + 0.33, 2.32], [xr + 1.7, 3.58], -1);
    // livery band and side windows (both sides)
    for (const s of [-1, 1]) {
      const bl = carLen - (nose ? 2.6 : 0.4) - (rearNose ? 2.6 : 0.4); const bm = new THREE.Mesh(box(bl, 0.28, 0.02), band); bm.position.set(xr + (rearNose ? 2.6 : 0.4) + bl / 2, 1.55, s * (W / 2 + 0.01)); g.add(bm);
      for (let wx = xf - (nose ? 4.5 : 2.5); wx > xr + (rearNose ? 4.5 : 2); wx -= 2.2) { const w = new THREE.Mesh(box(1.6, 0.9, 0.02), glass); w.position.set(wx, 2.55, s * (W / 2 + 0.012)); g.add(w); }
      for (const dx of [nose ? 6.5 : 6, carLen - 6]) { const d = new THREE.Mesh(box(1.3, 2.0, 0.02), dark); d.position.set(xf - dx, 1.75, s * (W / 2 + 0.013)); g.add(d); }
    }
    // bogies with two wheelsets each (wheel radius 0.42 m)
    for (const bx of [xf - 3.2, xr + 3.2]) {
      const bg = new THREE.Mesh(box(2.6, 0.45, 2.2), dark); bg.position.set(bx, 0.42, 0); g.add(bg);
      for (const ax of [-0.9, 0.9]) for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20).rotateX(Math.PI / 2), dark); wh.position.set(bx + ax, 0.42, s * 0.72); g.add(wh); wheels.push(wh); }
    }
    if (c < cars - 1) { const gw = new THREE.Mesh(box(gap + 0.2, 3.0, 2.3), dark); gw.position.set(xr - gap / 2, 2.2, 0); g.add(gw); }
    if (c === 1 || cars === 1) { // pantograph on the roof
      const pm = new THREE.MeshStandardMaterial({ color: "#3c4146", metalness: 0.6, roughness: 0.4 });
      const base = new THREE.Mesh(box(1.4, 0.2, 1.4), pm); base.position.set(xf - carLen / 2, 4.0, 0); g.add(base);
      for (const [a, y] of [[0.5, 4.55], [-0.5, 5.25]]) { const arm = new THREE.Mesh(box(1.6, 0.06, 0.06), pm); arm.position.set(xf - carLen / 2, y, 0); arm.rotation.z = a; g.add(arm); }
      const head = new THREE.Mesh(box(0.1, 0.06, 1.8), pm); head.position.set(xf - carLen / 2 - 0.1, 5.5, 0); g.add(head);
    }
  }
  const tail = new THREE.MeshStandardMaterial({ color: "#5a0f0f", emissive: "#ff2a1a", emissiveIntensity: 2 });
  for (const z of [-0.95, 0.95]) { const t = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16).rotateY(-Math.PI / 2), tail); t.position.set(-L - 0.07, 1.05, z); g.add(t); }
  return { group: g, length: L, head: g.userData.head, wheels };
}

/**
 * Farmland seen from the air: grass fields with darker strips, a farm track and seeded broadleaf
 * trees and hedges. Appearance only.
 */
export function farmland({ x0 = -200, x1 = 600, z0 = -300, z1 = 300, seed = 41 } = {}) {
  const g = new THREE.Group(), L = x1 - x0, W = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const field = grassMat(L, W); field.color.set("#8fa07c");
  add(new THREE.PlaneGeometry(L, W).rotateX(-Math.PI / 2), field, cx, 0, cz);
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const tones = ["#7d8f68", "#9aa27a", "#6f8060", "#a7a37f"];
  for (let x = x0; x < x1; x += 60 + rnd() * 50) { // field strips of different crops, along z
    const w = 30 + rnd() * 30, m = grassMat(w, W); m.color.set(tones[Math.floor(rnd() * tones.length)]);
    add(new THREE.PlaneGeometry(w, W).rotateX(-Math.PI / 2), m, x + w / 2, 0.02, cz);
  }
  add(new THREE.PlaneGeometry(L, 3.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#9b8f7c", roughness: 1 }), cx, 0.04, -38); // farm track
  const crown = new THREE.IcosahedronGeometry(3, 1), trunk = new THREE.CylinderGeometry(0.25, 0.35, 4, 6), n = Math.floor(L * W / 2500);
  const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: "#4f6243", roughness: 1, flatShading: true }), n);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: texture("bark", 1, 2), color: "#c9c2bb", roughness: 1 }), n);
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * L, z = z0 + rnd() * W, k = 0.8 + rnd() * 0.9;
    cm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 4 + 3 * k, z), new THREE.Quaternion(), new THREE.Vector3(k, k * 0.85, k)));
    tm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2, z));
  }
  g.add(cm, tm);
  return { group: g };
}

/**
 * An overhead power line along z at x = xL (typical dimensions, assumed): lattice towers 30 m high
 * every `span` m with arms on the −x side, one circuit of three conductors (attachment 18, 22, 26 m)
 * and an earth wire (30 m), all in the plane x = xL, sagging `sag` m at mid-span (parabola). Conductor
 * diameter 2 cm (the scenario's wire). Returns the group, the wires as { y0, yAt(z) } and tower boxes.
 */
export function powerLine(xL, { z0 = -450, z1 = 450, span = 300, sag = 8, arm = 4 } = {}) {
  const g = new THREE.Group(), boxes = [], H = 30, steel = new THREE.MeshStandardMaterial({ color: "#8a9097", roughness: 0.6, metalness: 0.5 });
  const towers = []; for (let z = Math.ceil(z0 / span) * span; z <= z1; z += span) towers.push(z);
  const lattice = new THREE.LineBasicMaterial({ color: "#7d848b" }), pts = [];
  const xc = xL + arm; // tower centre; arms reach back to x = xL
  for (const zt of towers) {
    const half = (y) => 3 - 2.25 * (y / H); // base 6 m, top 1.5 m
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { // legs
      pts.push(new THREE.Vector3(xc + sx * half(0), 0, zt + sz * half(0)), new THREE.Vector3(xc + sx * half(H), H, zt + sz * half(H)));
    }
    for (let y = 0; y < H; y += 3) { // horizontal rings and X bracing on each face
      const a = half(y), b = half(y + 3);
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
      for (let k = 0; k < 4; k++) {
        const [sx1, sz1] = c[k], [sx2, sz2] = c[k + 1];
        pts.push(new THREE.Vector3(xc + sx1 * a, y, zt + sz1 * a), new THREE.Vector3(xc + sx2 * b, y + 3, zt + sz2 * b));
        pts.push(new THREE.Vector3(xc + sx2 * a, y, zt + sz2 * a), new THREE.Vector3(xc + sx1 * b, y + 3, zt + sz1 * b));
        pts.push(new THREE.Vector3(xc + sx1 * b, y + 3, zt + sz1 * b), new THREE.Vector3(xc + sx2 * b, y + 3, zt + sz2 * b));
      }
    }
    for (const ya of [20, 24, 28]) { // arms to the −x side, and the insulators hanging 2 m below their tips
      const a = new THREE.Mesh(box(arm + 0.5, 0.25, 0.25), steel); a.position.set(xL + arm / 2 - 0.25, ya, zt); g.add(a);
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2, 10), new THREE.MeshStandardMaterial({ color: "#c7d3d9", roughness: 0.3 })); ins.position.set(xL, ya - 1, zt); g.add(ins);
    }
    const peak = new THREE.Mesh(box(arm + 0.5, 0.2, 0.2), steel); peak.position.set(xL + arm / 2, H, zt); g.add(peak);
    boxes.push({ id: "tower", rho: 0.4, min: [xc - 3, 0, zt - 3], max: [xc + 3, H, zt + 3] });
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lattice));
  // wires: parabolic sag between towers; drawn as a 2 cm tube (close up) and a 1 px line (far away)
  const wires = [], wireM = new THREE.MeshStandardMaterial({ color: "#3a3f45", roughness: 0.4, metalness: 0.7 }), lineM = new THREE.LineBasicMaterial({ color: "#3a3f45" });
  for (const y0 of [18, 22, 26, 30]) {
    const yAt = (z) => { const k = Math.floor((z - towers[0]) / span), za = towers[0] + k * span, u = (z - za) / span; return y0 - 4 * sag * u * (1 - u); };
    const path = []; for (let z = towers[0]; z <= towers.at(-1) + 1e-6; z += 5) path.push(new THREE.Vector3(xL, yAt(z), z));
    const curve = new THREE.CatmullRomCurve3(path);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, path.length * 2, y0 === 30 ? 0.008 : 0.01, 6), wireM));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), lineM));
    wires.push({ y0, yAt, earth: y0 === 30 });
  }
  return { group: g, wires, boxes, towers };
}

/**
 * A delivery quadcopter (about 1.3 m across the rotors, a parcel underneath; typical, assumed). Origin
 * at its centre, facing +x. setRotors(t) spins the propellers. Navigation lights red (left) and
 * green (right). Returns the group and setRotors.
 */
export function deliveryDrone() {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: "#e9ecef", roughness: 0.35, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: "#2b2f34", roughness: 0.6, metalness: 0.3 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.36, 6, 14).rotateZ(Math.PI / 2), shell); body.scale.set(1, 0.75, 1.15); g.add(body);
  const props = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ax = 0.46 * sx, az = 0.46 * sz;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.hypot(ax, az), 8), dark);
    arm.position.set(ax / 2, 0.02, az / 2); arm.rotation.set(0, -Math.atan2(az, ax), Math.PI / 2); g.add(arm);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 14), dark); motor.position.set(ax, 0.06, az); g.add(motor);
    const p = new THREE.Group(); p.position.set(ax, 0.105, az); g.add(p);
    const blur = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#c9cfd5", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })); p.add(blur);
    for (const a of [0, Math.PI]) { const b = new THREE.Mesh(box(0.36, 0.006, 0.03), dark); b.rotation.y = a; p.add(b); }
    props.push({ p, dir: sx * sz });
  }
  for (const sz of [-1, 1]) { // landing skids
    const leg = new THREE.Mesh(box(0.02, 0.2, 0.02), dark); leg.position.set(0, -0.17, sz * 0.18); g.add(leg);
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6).rotateZ(Math.PI / 2), dark); skid.position.set(0, -0.27, sz * 0.18); g.add(skid);
  }
  const parcel = new THREE.Mesh(box(0.3, 0.2, 0.25), new THREE.MeshStandardMaterial({ color: "#b98a57", roughness: 0.9 })); parcel.position.set(0, -0.19, 0); g.add(parcel);
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), dark); pod.position.set(0.3, -0.05, 0); g.add(pod); // camera gimbal
  const radar = new THREE.Mesh(box(0.02, 0.07, 0.1), dark); radar.position.set(0.32, 0.03, 0); g.add(radar);  // radar panel
  const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 16), dark); lidar.position.set(0.24, 0.1, 0); g.add(lidar);
  for (const [sz, c] of [[-1, "#ff3b30"], [1, "#34c759"]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 })); l.position.set(0.46, 0.1, sz * 0.46); g.add(l); }
  const setRotors = (t) => props.forEach(({ p, dir }) => { p.rotation.y = dir * t * 37.7; }); // illustrative spin
  return { group: g, setRotors };
}

/** a light's halo as a screen-sized sprite, so small lamps read at a distance (illustrative) */
const glowTex = (() => { let t = null; return () => {
  if (t) return t;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); return t; }; })();
export function glow(color, size = 0.015) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, transparent: true }));
  sp.scale.setScalar(size); return sp;
}

/** a tileable ripple normal map drawn in code (sum of seeded sine waves); appearance only */
function rippleNormals(seed = 3) {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), img = g.createImageData(N, N);
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const waves = Array.from({ length: 7 }, () => ({ kx: 1 + Math.floor(rnd() * 6), ky: Math.floor(rnd() * 7) - 3, a: 0.4 + rnd(), p: rnd() * 6.283 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) { const ph = 2 * Math.PI * (w.kx * x + w.ky * y) / N + w.p, c0 = Math.cos(ph) * w.a; dx += c0 * w.kx; dy += c0 * w.ky; }
    const i = (y * N + x) * 4; img.data[i] = 128 + dx * 4; img.data[i + 1] = 128 + dy * 4; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/**
 * A harbour at night along +x (appearance only, typical sizes assumed): water with moving ripples,
 * a quay with lit buildings and two cranes behind the start (x < −110), and a channel between two
 * breakwaters (z = ±90, x 80–560) with a red and a green light on their heads. setTime(t) moves the
 * ripples and flashes the harbour lights. Returns the group, LiDAR boxes and setTime.
 */
export function harbour({ x0 = -400, x1 = 1400, seed = 13 } = {}) {
  const g = new THREE.Group(), boxes = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const nrm = rippleNormals(); nrm.repeat.set((x1 - x0) / 12, 1200 / 12);
  const water = new THREE.MeshStandardMaterial({ color: "#0a141c", roughness: 0.12, metalness: 0.1, normalMap: nrm, normalScale: new THREE.Vector2(0.35, 0.35) });
  add(new THREE.PlaneGeometry(x1 - x0, 1200).rotateX(-Math.PI / 2), water, (x0 + x1) / 2, 0, 0);
  const stone = new THREE.MeshStandardMaterial({ color: "#4b4f53", roughness: 1 });
  // quay and town behind the ferry's start
  add(box(40, 2.5, 700), stone, -130, 1.25, 0);
  boxes.push({ id: "quay", rho: 0.5, min: [-150, 0, -350], max: [-110, 2.5, 350] });
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let z = -330; z < 330; z += 14 + rnd() * 14) {
    const w = 12 + rnd() * 12, h = 8 + rnd() * 22, d = 14, tex = facadeTexture(Math.floor(rnd() * 1e6), 0.4, false); tex.repeat.set(w / 8, h / 8);
    const lit = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.35, roughness: 0.8 }), plain = new THREE.MeshStandardMaterial({ color: "#14171b", roughness: 0.9 });
    add(box(d, h, w), [lit, plain, plain, plain, plain, plain], -158 - rnd() * 40, 2.5 + h / 2, z); // +x face (towards the water) lit
  }
  const crane = new THREE.MeshStandardMaterial({ color: "#7b3a2a", roughness: 0.7, metalness: 0.3 });
  for (const zc of [-80, 90]) { // ship-to-shore cranes: legs, boom out over the water
    for (const [dx, dz] of [[-6, -5], [-6, 5], [6, -5], [6, 5]]) add(box(0.8, 40, 0.8), crane, -132 + dx, 22.5, zc + dz);
    add(box(60, 2, 2), crane, -112, 42, zc);
    add(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshStandardMaterial({ color: "#ff3020", emissive: "#ff3020", emissiveIntensity: 3 }), -82, 43.5, zc);
    const wg = glow("#ff3020", 0.012); wg.position.set(-82, 43.5, zc); g.add(wg);
  }
  // breakwaters (rubble mounds with a walkway) and the lights on their heads
  const lights = [];
  for (const [zc, col] of [[-90, "#ff2a1a"], [90, "#2aff6a"]]) {
    add(box(480, 4, 12), stone, 320, 0.5, zc);
    boxes.push({ id: "breakwater", rho: 0.5, min: [80, 0, zc - 6], max: [560, 2.5, zc + 6] });
    add(new THREE.CylinderGeometry(1.2, 1.5, 9, 14), new THREE.MeshStandardMaterial({ color: "#d9dcdf", roughness: 0.6 }), 556, 7, zc);
    const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 3 }); add(new THREE.SphereGeometry(0.7, 14, 10), m, 556, 12.2, zc);
    const bg = glow(col, 0.03); bg.position.set(556, 12.2, zc); g.add(bg); lights.push({ m, bg });
    // lamp posts along the breakwater walkway every 40 m (sodium-coloured, illustrative)
    for (let x = 100; x <= 540; x += 40) {
      add(box(0.15, 6, 0.15), stone, x, 5, zc + Math.sign(zc) * 3);
      add(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshStandardMaterial({ color: "#ffc070", emissive: "#ffb060", emissiveIntensity: 3 }), x, 8, zc + Math.sign(zc) * 3);
      const lg = glow("#ffb060", 0.014); lg.position.set(x, 8, zc + Math.sign(zc) * 3); g.add(lg);
    }
    boxes.push({ id: "beacon", rho: 0.6, min: [554.5, 0, zc - 1.5], max: [557.5, 12, zc + 1.5] });
  }
  const setTime = (t) => {
    nrm.offset.set(t * 0.011, t * 0.007); // ripples drift (illustrative)
    lights.forEach(({ m, bg }, i) => { const on = ((t + i * 0.7) % 4) < 0.8; m.emissiveIntensity = on ? 4 : 0.15; bg.material.opacity = on ? 1 : 0.08; }); // one flash every 4 s (illustrative)
  };
  setTime(0);
  return { group: g, boxes, setTime };
}

/**
 * A harbour ferry (70 m long, 14 m beam, typical, assumed): hull with a pointed bow, two
 * passenger decks with lit windows, a bridge, a funnel, a foremast at the bow carrying the camera and
 * LiDAR, and a main mast with a rotating X-band radar antenna. Navigation lights: masthead white,
 * port red, starboard green, stern white. Origin at the bow on the waterline, facing +x.
 */
export function ferry({ L = 70, B = 14 } = {}) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const hullM = new THREE.MeshStandardMaterial({ color: "#1d3550", roughness: 0.5, metalness: 0.2 });
  const white = new THREE.MeshStandardMaterial({ color: "#e4e7ea", roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: "#2a2e33", roughness: 0.6 });
  // hull plan: parallel sides, a curved bow to a point at x = 0; extruded from 3 m below to 4.5 m above water
  const sh = new THREE.Shape(); sh.moveTo(-L, -B / 2); sh.lineTo(-L * 0.3, -B / 2); sh.quadraticCurveTo(-L * 0.08, -B / 2, 0, 0);
  sh.quadraticCurveTo(-L * 0.08, B / 2, -L * 0.3, B / 2); sh.lineTo(-L, B / 2); sh.closePath();
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 7.5, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 4.5, 0); // shape y -> z, depth downwards
  g.add(new THREE.Mesh(hull, hullM));
  const deck = new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2); const dk = new THREE.Mesh(deck, new THREE.MeshStandardMaterial({ color: "#5b6168", roughness: 0.9, side: THREE.DoubleSide })); dk.position.y = 4.52; g.add(dk);
  add(box(L * 0.7, 0.6, B + 0.1), white, -L * 0.65, 4.2, 0); // white sheer strake
  // superstructure: two decks with windows lit from inside, bridge forward
  const win = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 32; const x = c.getContext("2d"); x.fillStyle = "#e4e7ea"; x.fillRect(0, 0, 256, 32);
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 5 === 3 ? "#2a3038" : "#f6dfa8"; x.fillRect(i * 16 + 3, 9, 11, 14); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; })();
  for (const [x0, x1, y] of [[-L + 6, -18, 4.5], [-L + 10, -22, 7.3]]) {
    const len = x1 - x0, t = win.clone(); t.needsUpdate = true; t.repeat.set(len / 16, 1);
    const side = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.45, roughness: 0.6 });
    add(box(len, 2.8, B - 2), [white, white, white, white, side, side], (x0 + x1) / 2, y + 1.4, 0);
  }
  add(box(6, 2.6, B), white, -21, 11.4, 0); // bridge with wings
  const bw = add(box(0.1, 1.1, B - 1), new THREE.MeshStandardMaterial({ color: "#0c1116", roughness: 0.1 }), -17.95, 11.7, 0); // bridge windows
  add(new THREE.CylinderGeometry(1.6, 1.9, 6, 16), new THREE.MeshStandardMaterial({ color: "#c9cdd2", roughness: 0.5 }), -50, 13, 0); // funnel
  add(new THREE.CylinderGeometry(1.62, 1.62, 1.2, 16), dark, -50, 15.4, 0);
  // main mast and the X-band antenna (a slotted array about 2.4 m long), rotating
  add(new THREE.CylinderGeometry(0.15, 0.2, 7, 8), white, -22, 16.2, 0);
  const antenna = new THREE.Group(); antenna.position.set(-22, 19.9, 0); g.add(antenna);
  antenna.add(new THREE.Mesh(box(0.25, 0.35, 2.4), white));
  // foremast at the bow: camera and LiDAR (assumed fit for this scenario)
  add(new THREE.CylinderGeometry(0.12, 0.15, 4, 8), white, -4, 6.5, 0);
  add(new THREE.CylinderGeometry(0.12, 0.13, 0.18, 16), dark, -4, 8.6, 0);
  // navigation lights
  const lamp = (col, x, y, z) => { add(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 4 }), x, y, z); const gl = glow(col, 0.012); gl.position.set(x, y, z); g.add(gl); };
  lamp("#ffffff", -22, 18.9, 0.3); lamp("#ff2a1a", -21, 12.2, -B / 2 - 0.1); lamp("#2aff6a", -21, 12.2, B / 2 + 0.1); lamp("#ffffff", -L - 0.1, 6, 0);
  const setTime = (t) => { antenna.rotation.y = -t * 2.5; }; // about 24 rpm (illustrative)
  return { group: g, setTime, length: L, beam: B, sensors: { lidar: [-4, 8.8], camera: [-4, 8.3], radar: [-22, 19.9] } };
}

/**
 * A sea kayak (5 m, 0.6 m beam; typical, assumed) with a paddler. Origin on the waterline at its
 * centre, along x. setPose(t) moves the paddle in a slow stroke (illustrative).
 */
export function kayak({ hull = "#7a2730" } = {}) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12), new THREE.MeshStandardMaterial({ color: hull, roughness: 0.4 })); shell.scale.set(2.5, 0.22, 0.3); shell.position.y = 0.06; g.add(shell);
  const cock = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#222", roughness: 0.6 })); cock.scale.set(1.3, 1, 0.8); cock.position.y = 0.25; g.add(cock);
  const jacket = new THREE.MeshStandardMaterial({ color: "#2d3a46", roughness: 0.9 }), skin = new THREE.MeshStandardMaterial({ color: "#8a6b5a", roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 10), jacket); torso.position.y = 0.55; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), skin); head.position.y = 0.95; g.add(head);
  const paddle = new THREE.Group(); paddle.position.set(0.25, 0.68, 0); g.add(paddle);
  paddle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#888", roughness: 0.4 })));
  for (const s of [-1, 1]) { const b = new THREE.Mesh(box(0.18, 0.02, 0.45), new THREE.MeshStandardMaterial({ color: "#d8d8d8", roughness: 0.5 })); b.position.z = s * 1.1; paddle.add(b); }
  const setPose = (t) => { paddle.rotation.x = 0.5 * Math.sin(t * 2.2); paddle.rotation.y = 0.3 * Math.cos(t * 2.2); };
  setPose(0);
  return { group: g, setPose, half: [2.5, 1.0, 0.35] };
}

/**
 * A high-bay warehouse aisle along +x (typical dimensions, assumed): pallet racking on both sides
 * (bays 2.7 m, beam levels every 1.8 m up to 9 m, 1.1 m deep) with loads on most positions, an
 * aisle `aisle` m wide, a cross-aisle gap at x = gapAt, painted floor lines, LED high-bay lights at
 * 12 m. Returns the group, LiDAR boxes, the rack inner face (z) and the light positions.
 */
export function warehouse({ x0 = -30, x1 = 90, aisle = 3.6, gapAt = 25, gapW = 3, seed = 17 } = {}) {
  const g = new THREE.Group(), boxes = [], lights = [], L = x1 - x0, cx = (x0 + x1) / 2, face = aisle / 2, D = 1.1;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.PlaneGeometry(L, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7b7d7c", roughness: 0.7, metalness: 0.05 }), cx, 0, 0);
  const yellow = new THREE.MeshStandardMaterial({ color: "#e0b62c", roughness: 0.6 });
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(L, 0.1).rotateX(-Math.PI / 2), yellow, cx, 0.004, s * (face - 0.15)); // aisle lines
  add(new THREE.PlaneGeometry(gapW - 0.2, 2 * face).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#3f8f5a", roughness: 0.7 }), gapAt + gapW / 2, 0.005, 0); // walkway crossing
  const upM = new THREE.MeshStandardMaterial({ color: "#2f5fa8", roughness: 0.5, metalness: 0.4 }), beamM = new THREE.MeshStandardMaterial({ color: "#e0662a", roughness: 0.5, metalness: 0.3 });
  const loads = [new THREE.MeshStandardMaterial({ color: "#b3895a", roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#c8b79a", roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#8c8f94", roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: "#d9dcdf", roughness: 0.6 })];
  const pallet = new THREE.MeshStandardMaterial({ color: "#a0784e", roughness: 1 });
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const sgn of [-1, 1]) {
    const zc = sgn * (face + D / 2);
    for (let x = x0; x < x1; x += 2.7) {
      if (x + 2.7 > gapAt && x < gapAt + gapW) continue; // cross-aisle
      for (const ux of [x, x + 2.7]) for (const dz of [-D / 2, D / 2]) add(box(0.09, 9.2, 0.07), upM, ux, 4.6, zc + dz);
      for (let lv = 0; lv < 5; lv++) {
        const y = lv * 1.8;
        if (lv > 0) for (const dz of [-D / 2, D / 2]) add(box(2.7, 0.12, 0.05), beamM, x + 1.35, y, zc + dz);
        for (const px of [x + 0.7, x + 2.0]) if (rnd() < 0.82) { // two pallet positions per bay
          const h = 0.6 + rnd() * 0.8;
          add(box(1.0, 0.14, 1.0), pallet, px, y + 0.13, zc);
          add(box(0.95, h, 0.95), loads[Math.floor(rnd() * loads.length)], px, y + 0.2 + h / 2, zc);
        }
      }
      boxes.push({ id: "rack", rho: 0.5, min: [x, 0, zc - D / 2], max: [x + 2.7, 9.2, zc + D / 2] });
    }
  }
  // high-bay LED lights over the aisle every 6 m
  const lum = new THREE.MeshStandardMaterial({ color: "#f4f7fa", emissive: "#eef4ff", emissiveIntensity: 2.5 });
  for (let x = x0 + 3; x < x1; x += 6) { add(new THREE.CylinderGeometry(0.35, 0.45, 0.25, 16), lum, x, 12, 0); lights.push(x); }
  return { group: g, boxes, face, lights };
}

/**
 * An autonomous pallet truck (2.2 × 1.0 m, mast 2.2 m; typical, assumed) carrying a loaded pallet on
 * its forks; sensors on the mast top. Origin at the front of the load,
 * on the floor, facing +x. A blue warning spot is projected on the floor ahead (illustrative).
 */
export function palletRobot() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const body = new THREE.MeshStandardMaterial({ color: "#f2f2f0", roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: "#2a2d31", roughness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: "#e0662a", roughness: 0.5 });
  add(box(1.2, 0.14, 1.0), new THREE.MeshStandardMaterial({ color: "#a0784e", roughness: 1 }), -0.6, 0.17, 0); // pallet on the forks
  add(box(1.15, 0.9, 0.95), new THREE.MeshStandardMaterial({ color: "#b3895a", roughness: 0.9 }), -0.6, 0.69, 0); // load
  for (const z of [-0.3, 0.3]) add(box(1.25, 0.06, 0.16), dark, -0.62, 0.07, z); // forks
  add(box(1.0, 1.1, 1.0), body, -1.75, 0.6, 0); // drive unit
  add(box(1.02, 0.12, 1.02), accent, -1.75, 0.9, 0);
  for (const z of [-0.43, 0.43]) add(box(0.08, 2.2, 0.08), dark, -1.22, 1.1, z); // mast
  add(box(0.12, 0.12, 0.95), dark, -1.22, 2.2, 0);
  add(new THREE.CylinderGeometry(0.06, 0.065, 0.09, 16), dark, -1.15, 2.31, 0); // LiDAR
  add(box(0.05, 0.08, 0.14), dark, -1.15, 2.14, 0.25); // camera
  add(box(0.03, 0.1, 0.12), dark, -1.14, 2.14, -0.25); // radar
  const beacon = add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12), new THREE.MeshStandardMaterial({ color: "#ffb020", emissive: "#ffa000", emissiveIntensity: 3 }), -2.05, 1.25, 0);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.25, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3a7bff", transparent: true, opacity: 0.85 }));
  spot.position.set(3.0, 0.006, 0); g.add(spot); // blue warning spot on the floor ahead
  const setTime = (t) => { beacon.material.emissiveIntensity = Math.floor(t * 2.5) % 2 ? 3 : 0.4; };
  return { group: g, setTime, sensors: { lidar: [-1.15, 2.36], radar: [-1.14, 2.14] }, length: 2.25 };
}
