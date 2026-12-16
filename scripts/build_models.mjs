// Download the generated 3D models (Higgsfield image-to-3D, GLB) and shrink them for phones:
// meshopt geometry compression, WebP textures, simplified meshes (about 50 MB -> 1-2 MB each).
//
//   node scripts/build_models.mjs scripts/models.json      (network and npx needed)
//
// models.json: { "<id>": { "url": "<hosted GLB>", "ratio": 0.1, "texture": 2048, "azimuth": 45, "skip": "why" }, ... }
// azimuth: first view (deg) so it matches the 2D render; skip: a generation that did not pass review
// Output: docs/assets/models/<id>.glb. Then run scripts/build_media.py so media.js lists them.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const OUT = path.join(ROOT, "docs/assets/models");
const list = JSON.parse(readFileSync(process.argv[2] || path.join(ROOT, "scripts/models.json"), "utf8"));
mkdirSync(OUT, { recursive: true });
const tmp = path.join(tmpdir(), "rdg-models"); mkdirSync(tmp, { recursive: true });

for (const [id, m] of Object.entries(list)) {
  if (m.skip) { console.log(`${id}: skipped (${m.skip})`); continue; }
  const raw = path.join(tmp, `${id}.raw.glb`), out = path.join(OUT, `${id}.glb`);
  if (!existsSync(raw)) {
    const res = await fetch(m.url);
    if (!res.ok) { console.error(`${id}: download failed (${res.status})`); continue; }
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  execFileSync("npx", ["-y", "@gltf-transform/cli@4", "optimize", raw, out, "--compress", "meshopt", "--texture-compress", "webp",
    "--texture-size", String(m.texture || 2048), "--simplify-ratio", String(m.ratio || 0.1), "--simplify-error", "0.0006"], { stdio: "inherit" });
  console.log(`${id}: ${(statSync(out).size / 1024).toFixed(0)} KB`);
}
