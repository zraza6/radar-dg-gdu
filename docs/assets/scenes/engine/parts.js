// Shared scene parts: rain streaks, the radar beam, range walls and the LiDAR point cloud.
// Each part is driven by the scene time and the physics; none keeps hidden state between frames.
import * as THREE from "three";
import { sampleDrops } from "../physics/rain.js";
import { pattern, scan, lidarWeather } from "../physics/lidar.js";

export const SENSOR_COLOR = { camera: "#E9D27C", lidar: "#FF8A66", radar: "#56C2FF" };
export const SENSOR_NAME = { camera: "Camera", lidar: "LiDAR", radar: "Radar" };

/** rain streaks: drops fixed in the world, falling at their terminal speed, drawn inside a box near the camera */
export function rainMesh(n, R, { box = [70, 14, 30], shutter = 1 / 60, seed = 1234 } = {}) {
  const { pos, spd } = sampleDrops(n, R, seed);
  const geo = new THREE.BufferGeometry(), start = new Float32Array(n * 6), speed = new Float32Array(n * 2), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    start.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], (i * 2 + k) * 3); speed[i * 2 + k] = spd[i]; end[i * 2 + k] = k;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(start, 3)); geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1)); geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(...box) }, uShutter: { value: shutter }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute float aSpeed; attribute float aEnd;
      uniform float uTime, uShutter; uniform vec3 uCenter, uSize, uCam; varying float vFade;
      void main() {
        vec3 p;
        p.x = uCenter.x + (fract(position.x - uCenter.x / uSize.x) - 0.5) * uSize.x;
        p.z = uCenter.z + (fract(position.z - uCenter.z / uSize.z) - 0.5) * uSize.z;
        p.y = mod(position.y * uSize.y - aSpeed * uTime, uSize.y);
        p.y += aEnd * aSpeed * uShutter; // streak: where the drop was one shutter earlier
        vFade = exp(-length(p - uCam) / 45.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying float vFade; void main() { gl_FragColor = vec4(0.78, 0.83, 0.88, 0.32 * vFade); }`,
  });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false;
  lines.update = (t, camera) => {
    mat.uniforms.uTime.value = t;
    if (camera) { mat.uniforms.uCam.value.copy(camera.position); const f = new THREE.Vector3(); camera.getWorldDirection(f); mat.uniforms.uCenter.value.copy(camera.position).addScaledVector(f, 25); }
  };
  return lines;
}

/** radar beam: an open flattened cone from the bumper, fading with distance; length = radar range */
export function radarBeam({ az = 9, el = 4 } = {}) {
  const geo = new THREE.ConeGeometry(1, 1, 48, 1, true).translate(0, -0.5, 0).rotateZ(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(SENSOR_COLOR.radar) } },
    vertexShader: /* glsl */ `varying float vX; varying float vEdge;
      void main() { vX = position.x; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal); vEdge = 1.0 - abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vX; varying float vEdge;
      void main() { float a = 0.2 * pow(1.0 - clamp(vX, 0.0, 1.0), 0.6) * (0.4 + 0.6 * pow(vEdge, 2.0));
        gl_FragColor = vec4(uColor * a, a); }`,
  }));
  mesh.place = (x, y, z, range) => { mesh.position.set(x, y, z); mesh.scale.set(range, range * Math.tan((el * Math.PI) / 180), range * Math.tan((az * Math.PI) / 180)); mesh.visible = range > 0; };
  return mesh;
}

/** translucent walls across the road at each sensor's range; dir −1 places them behind x (reversing), y is their centre height */
export function rangeWalls(scene, width) {
  const walls = {};
  for (const [k, c] of Object.entries(SENSOR_COLOR)) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, 2.6).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.8 })));
    scene.add(m); walls[k] = m;
  }
  walls.place = (x, zc, ranges, dir = 1, y = 1.3) => { for (const k of Object.keys(SENSOR_COLOR)) { walls[k].position.set(x + dir * ranges[k], y, zc); walls[k].visible = ranges[k] > 0; } };
  return walls;
}

/** LiDAR point cloud: a scan per sweep, kept by the link budget (physics/lidar.js) */
export function lidarCloud(scene, { hFov = 120, hStep = 0.2 } = {}) {
  const pat = pattern({ hFov, hStep }), geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pat.count * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pat.count * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  const COL = [new THREE.Color("#7a4a3d"), new THREE.Color(SENSOR_COLOR.lidar), new THREE.Color("#ffe1d6")]; // ground, objects, rain returns
  let info = { hits: {}, n: 0 };
  return {
    update(origin, boxes, { target, rain = 0, fog = 100, snow = 0, frame = 0, maxRange = 250, lines, groundRho }) {
      const sc = scan(pat, origin, boxes, { target, weather: lidarWeather(rain, fog, snow), rain: rain + 3 * snow, frame, maxRange, lines, groundRho }); // near-range returns from flakes use the same illustrative rate
      geo.attributes.position.array.set(sc.points.subarray(0, sc.n * 3));
      const col = geo.attributes.color.array;
      for (let i = 0; i < sc.n; i++) { const c = COL[sc.kind[i]]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      geo.setDrawRange(0, sc.n); geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      info = sc;
    },
    hits: (id) => info.hits[id] || 0,
  };
}

/** axis-aligned box of a car whose front bumper is at xf, facing +x (dir 1) or −x (dir −1) */
export const carBox = (xf, z, dir, id, rho = 1) => dir > 0
  ? { id, rho, min: [xf - 4.5, 0, z - 0.9], max: [xf, 1.45, z + 0.9] }
  : { id, rho, min: [xf, 0, z - 0.9], max: [xf + 4.5, 1.45, z + 0.9] };

/** FogExp2 density matched to 2 % contrast at the visibility V (m): exp(−(d·V)²) = 0.02 */
export const fogDensity = (V) => Math.sqrt(3.912) / V;

/**
 * Snowflakes: soft points falling at about 1 m/s with a slow sideways drift (illustrative; no
 * verified snow size or speed distribution yet). Closed form in time, fixed in the world.
 * Options make it airborne dust too: a slower fall, another colour, less opacity, smaller points.
 */
export function snowMesh(n, { box = [80, 16, 40], seed = 99, fall = 1, color = [0.95, 0.97, 1.0], alpha = 0.85, sizeK = 30, sway = 0.6 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(n * 3), spd = new Float32Array(n), ph = new Float32Array(n), size = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([rnd(), rnd(), rnd()], i * 3); spd[i] = 0.7 + 0.6 * rnd(); ph[i] = rnd() * 6.283; size[i] = 2 + 3 * rnd(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aSpeed", new THREE.BufferAttribute(spd, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1)); geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(...box) }, uCam: { value: new THREE.Vector3() }, uFall: { value: fall }, uColor: { value: new THREE.Vector3(...color) }, uAlpha: { value: alpha }, uSizeK: { value: sizeK }, uSway: { value: sway } },
    vertexShader: /* glsl */ `
      attribute float aSpeed; attribute float aPhase; attribute float aSize;
      uniform float uTime, uFall, uSizeK, uSway; uniform vec3 uCenter, uSize, uCam; varying float vFade;
      void main() {
        vec3 p;
        float drift = uSway * sin(0.8 * uTime + aPhase);
        p.x = uCenter.x + (fract(position.x - uCenter.x / uSize.x) - 0.5) * uSize.x + drift;
        p.z = uCenter.z + (fract(position.z - uCenter.z / uSize.z) - 0.5) * uSize.z + uSway * cos(0.6 * uTime + aPhase);
        p.y = mod(position.y * uSize.y - uFall * aSpeed * uTime, uSize.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = length(p - uCam); vFade = exp(-d / 55.0);
        gl_PointSize = min(aSize * uSizeK / max(d, 1.0) + 1.0, 9.0); // capped so flakes near the lens do not become blobs
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `varying float vFade; uniform vec3 uColor; uniform float uAlpha;
      void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(c)); gl_FragColor = vec4(uColor, a * uAlpha * vFade); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  pts.update = (t, camera) => {
    mat.uniforms.uTime.value = t;
    if (camera) { mat.uniforms.uCam.value.copy(camera.position); const f = new THREE.Vector3(); camera.getWorldDirection(f); mat.uniforms.uCenter.value.copy(camera.position).addScaledVector(f, 30); }
  };
  return pts;
}
