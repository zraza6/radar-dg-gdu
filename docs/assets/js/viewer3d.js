// 3D viewer: a GLB model the visitor turns with a finger or the mouse, with the weather drawn in
// code on top (rain streaks, snow, fog, night, low sun). The same model serves the good and the
// bad conditions, so switching the weather never swaps the scene.
//
// three.js (vendored, MIT) is loaded only when a viewer is created. Rendering runs only while
// the canvas is on screen, the tab is visible and something moves (auto-turn, weather, a drag);
// otherwise the last frame stays. Reduced motion: no auto-turn, rain and snow hold still.
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const BASE = new URL("../vendor/three/", import.meta.url).href;
let LIBS = null;
function libs() {
  LIBS ||= Promise.all([
    import(BASE + "three.module.min.js"),
    import(BASE + "addons/loaders/GLTFLoader.js"),
    import(BASE + "addons/controls/OrbitControls.js"),
    import(BASE + "addons/libs/meshopt_decoder.module.js"),
    import(BASE + "addons/environments/RoomEnvironment.js"),
  ]).then(([THREE, { GLTFLoader }, { OrbitControls }, { MeshoptDecoder }, { RoomEnvironment }]) => ({ THREE, GLTFLoader, OrbitControls, MeshoptDecoder, RoomEnvironment }));
  return LIBS;
}
export const preload3d = () => libs();

// seeded generator (mulberry32), so the rain looks the same on every visit
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const LIGHT = {
  //            env   key   key colour  hemi  exposure  fog colour
  day:    { env: 1.0, key: 2.4, kc: 0xfff4e6, hemi: 0.6, exp: 1.0, fog: 0x93a3b3 },
  dusk:   { env: 0.55, key: 1.3, kc: 0xffc58f, hemi: 0.35, exp: 0.9, fog: 0x5d6878 },
  night:  { env: 0.16, key: 0.45, kc: 0x8fb4ff, hemi: 0.12, exp: 0.85, fog: 0x1b2533 },
  tunnel: { env: 0.8, key: 1.6, kc: 0xfff0dc, hemi: 0.45, exp: 0.95, fog: 0x6f6658 },
};

/**
 * createViewer(host, { src, label, turn }) → Promise<{ setWeather(w), setModel(src), dispose() }>
 * w: { rain mm/h, snow (0..10), vis m (Infinity = clear), light: day|dusk|night|tunnel, glare, dust }
 */
export async function createViewer(host, { src, label = "3D model", turn = true, distance = 1, saturation = 1, azimuth = 45 } = {}) {
  const { THREE, GLTFLoader, OrbitControls, MeshoptDecoder, RoomEnvironment } = await libs();
  const canvas = document.createElement("canvas");
  canvas.className = "v3d-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${label}. Drag to turn it, pinch or scroll to zoom.`);
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 2 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x2a3440, 0.6);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(3, 5, 2.5);
  const sun = new THREE.DirectionalLight(0xffb26b, 0); // low sun for the glare scene
  sun.position.set(-6, 0.6, -2);
  scene.add(hemi, key, sun);

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, rotateSpeed: 0.8, zoomSpeed: 0.8,
    minPolarAngle: 0.15, maxPolarAngle: Math.PI * 0.47, autoRotate: turn && !reduced.matches, autoRotateSpeed: 0.7 });
  controls.addEventListener("start", () => { controls.autoRotate = false; host.classList.add("v3d-touched"); wake(); });
  controls.addEventListener("change", () => wake());

  // ---- model
  const root = new THREE.Group();
  scene.add(root);
  const bounds = new THREE.Box3();
  // bounding box from the 1st..99th percentile of the vertices, so stray fragments of a
  // generated mesh do not shrink the model in the frame
  function robustBox(obj, out) {
    obj.updateMatrixWorld(true);
    const xs = [], ys = [], zs = [], v = new THREE.Vector3();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const a = o.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / 20000));
      for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); xs.push(v.x); ys.push(v.y); zs.push(v.z); }
    });
    const q = (arr, f) => { arr.sort((a, b) => a - b); return arr[Math.min(arr.length - 1, Math.floor(f * arr.length))]; };
    out.min.set(q(xs, 0.01), q(ys, 0.005), q(zs, 0.01)); out.max.set(q(xs, 0.99), q(ys, 0.995), q(zs, 0.99));
  }
  // place the camera on a 3/4 view and pull it back until the model's corners fill ~84% of the frame
  function frame3d() {
    if (bounds.isEmpty()) return;
    const az = (view.azimuth ?? azimuth) * Math.PI / 180, dir = new THREE.Vector3(Math.sin(az), 0.86, Math.cos(az)).normalize(), ctr = bounds.getCenter(new THREE.Vector3());
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) corners.push(new THREE.Vector3(x, y, z));
    let d = 4;
    for (let it = 0; it < 8; it++) {
      camera.position.copy(ctr).addScaledVector(dir, d); camera.lookAt(ctr); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let e = 0; for (const c of corners) { const p = c.clone().project(camera); e = Math.max(e, Math.abs(p.x), Math.abs(p.y)); }
      d *= e / 0.84;
    }
    d *= distance;
    camera.position.copy(ctr).addScaledVector(dir, d);
    controls.target.copy(ctr);
    controls.minDistance = d * 0.4; controls.maxDistance = d * 1.6;
    controls.update();
    // the low sun sits behind the scene, facing the first view, just above the horizon
    const far = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az)), R0 = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
    glow.position.copy(ctr).addScaledVector(far, R0 * 0.9).setY(bounds.max.y + R0 * 0.12);
    glow.scale.setScalar(R0 * 1.2);
    sun.position.copy(ctr).addScaledVector(far, 6).setY(bounds.max.y + 0.5);
    // weather lives inside the model's footprint
    const s = bounds.getSize(new THREE.Vector3());
    area.set(s.x * 0.98, s.z * 0.98, ctr.x, ctr.z, bounds.max.y + 0.6, bounds.min.y);
    placeParticles(clock); wake();
  }
  const area = { w: 2, d: 2, cx: 0, cz: 0, top: 1.6, bot: -0.4, set(w, d, cx, cz, top, bot) { Object.assign(this, { w, d, cx, cz, top, bot }); } };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const view = {};
  // setModel(url, { azimuth }) — azimuth (deg) of the first 3/4 view, so it matches the render
  async function setModel(url, opts = {}) {
    view.azimuth = opts.azimuth;
    host.classList.add("v3d-loading");
    const gltf = await loader.loadAsync(url);
    root.clear();
    const m = gltf.scene;
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const k = 2 / Math.max(s.x, s.y, s.z);
    m.scale.setScalar(k); m.position.sub(c.multiplyScalar(k));
    // generated meshes can have small holes where the source image saw nothing: render both
    // faces so a hole shows the far side of the slab instead of the empty background
    m.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.material.side = THREE.DoubleSide; o.material.envMapIntensity = 1;
      // a render's coloured rim light can be baked into the texture; pull it toward grey
      if (saturation < 1) o.material.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, ${saturation.toFixed(3)});`);
      };
    });
    root.add(m);
    robustBox(m, bounds);
    frame3d();
    host.classList.remove("v3d-loading");
    host.classList.add("v3d-ready");
    wake();
  }

  // ---- weather
  const R = rng(17), N = 1400;
  const rainPos = new Float32Array(N * 6), rainSeed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { rainSeed[i * 3] = (R() - 0.5) * 3.2; rainSeed[i * 3 + 1] = R() * 3; rainSeed[i * 3 + 2] = (R() - 0.5) * 3.2; }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  const flake = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const snowPos = new Float32Array(N * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({ size: 0.035, map: flake, transparent: true, opacity: 0, depthWrite: false, color: 0xffffff, fog: false });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  const glow = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,228,170,1)"); g.addColorStop(0.22, "rgba(255,172,92,0.55)"); g.addColorStop(1, "rgba(255,160,80,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); })();
  glow.scale.setScalar(2.6); glow.position.set(-2.6, 0.5, -1.4);
  scene.add(glow);

  let W = { rain: 0, snow: 0, vis: Infinity, light: "day", glare: false, dust: false };
  let rainN = 0, snowN = 0;
  function setWeather(w) {
    W = { ...W, ...w };
    const L = LIGHT[W.light] || LIGHT.day;
    scene.environmentIntensity = L.env;
    key.intensity = L.key * (W.rain > 0 || W.snow > 0 ? 0.55 : 1) * (isFinite(W.vis) && W.vis < 300 ? 0.6 : 1);
    key.color.set(L.kc);
    hemi.intensity = L.hemi;
    renderer.toneMappingExposure = L.exp;
    sun.intensity = W.glare ? 3.2 : 0;
    glow.material.opacity = W.glare ? 0.95 : 0;
    // fog: visibility in metres → density on a 2-unit diorama (illustrative, monotonic)
    const col = new THREE.Color(W.dust ? 0x9b8a70 : L.fog);
    if (isFinite(W.vis) && W.vis < 9000) {
      const dens = Math.min(0.34, 10 / W.vis);
      if (!(scene.fog && scene.fog.isFogExp2)) scene.fog = new THREE.FogExp2(col, dens);
      scene.fog.color.copy(col); scene.fog.density = dens;
    } else scene.fog = null;
    rainN = Math.round(Math.min(1, W.rain / 60) * N);
    rainMat.opacity = W.rain > 0 ? 0.25 + 0.4 * Math.min(1, W.rain / 60) : 0;
    rainMat.color.set(W.light === "night" ? 0x7f9bc0 : 0xd6e8ff);
    rainGeo.setDrawRange(0, rainN * 2);
    snowN = Math.round(Math.min(1, W.snow / 6) * N);
    snowMat.opacity = W.snow > 0 ? 0.9 : 0;
    snowGeo.setDrawRange(0, snowN);
    placeParticles(clock);
    wake();
  }

  // particles are a pure function of time, so a still frame (reduced motion) is stable
  function placeParticles(t) {
    const fall = reduced.matches ? 0 : t;
    for (let i = 0; i < rainN; i++) {
      const x = area.cx + rainSeed[i * 3] / 3.2 * area.w, z = area.cz + rainSeed[i * 3 + 2] / 3.2 * area.d, H = area.top - area.bot;
      const y = area.top - (((rainSeed[i * 3 + 1] / 3) * H + fall * 3.4) % H);
      const o = i * 6;
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
      rainPos[o + 3] = x - 0.012; rainPos[o + 4] = y - 0.11; rainPos[o + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < snowN; i++) {
      const s0 = rainSeed[i * 3 + 1];
      const H = area.top - area.bot;
      snowPos[i * 3] = area.cx + rainSeed[i * 3] / 3.2 * area.w + Math.sin(fall * 0.9 + s0 * 7) * 0.05;
      snowPos[i * 3 + 1] = area.top - (((s0 / 3) * H + fall * 0.35) % H);
      snowPos[i * 3 + 2] = area.cz + rainSeed[i * 3 + 2] / 3.2 * area.d + Math.cos(fall * 0.7 + s0 * 5) * 0.05;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  // ---- size and loop
  function resize() {
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(Math.round(r.width), Math.round(r.height), false);
    camera.aspect = r.width / r.height;
    camera.fov = camera.aspect < 0.9 ? 40 : 30;
    camera.updateProjectionMatrix();
    if (!host.classList.contains("v3d-touched")) frame3d();
    wake();
  }
  const ro = new ResizeObserver(resize); ro.observe(host);
  let onScreen = false, raf = 0, clock = 0, last = 0, idle = 0;
  const io = new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; wake(); }, { threshold: 0.01 });
  io.observe(host);
  const vis = () => wake(); document.addEventListener("visibilitychange", vis);
  function wake() { idle = 0; if (!raf && onScreen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (!onScreen || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const moving = controls.autoRotate || (!reduced.matches && (rainN || snowN));
    if (!reduced.matches) clock += dt;
    if (rainN || snowN) placeParticles(clock);
    controls.update(dt);
    renderer.render(scene, camera);
    idle = moving ? 0 : idle + 1;
    if (idle < 40) raf = requestAnimationFrame(frame); // settle the damping, then stop
  }
  resize();
  if (src) await setModel(src);

  return {
    setWeather, setModel,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", vis); controls.dispose(); renderer.dispose(); envTex.dispose(); pmrem.dispose(); canvas.remove(); },
  };
}
