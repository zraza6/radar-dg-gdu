// node tests/test_web_parity.cjs : the browser port must match PyTorch and keep its accuracy
// radar.js is UMD: it fills module.exports under CommonJS and globalThis.RadarLab otherwise
const _R = require("../docs/assets/radar.js"), R = _R && _R.loadModel ? _R : globalThis.RadarLab;
require("../docs/assets/models.js");
const D = globalThis.RADAR_MODELS;
const models = { standard: R.loadModel(D.models.standard), robust: R.loadModel(D.models.robust) };
// 1) parity with PyTorch logits on identical inputs (int8 vs float: small differences expected)
const bin = Buffer.from(D.parity.x, "base64"); const X = new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4);
let agree = 0, maxd = 0, n = D.parity.n;
for (const name of ["standard", "robust"]) for (let i = 0; i < n; i++) {
  const z = R.infer(models[name], X.subarray(i * 1024, (i + 1) * 1024)), ref = D.parity[name + "_logits"][i];
  const am = a => a.indexOf(Math.max(...a)); if (am(Array.from(z)) === am(ref)) agree++;
  for (let k = 0; k < 4; k++) maxd = Math.max(maxd, Math.abs(z[k] - ref[k]));
}
console.log(`parity: argmax agreement ${agree}/${2 * n}, max |logit diff| ${maxd.toFixed(3)}`);
if (agree < 2 * n - 1) { console.error("PARITY FAILED"); process.exit(1); }
// 2) accuracy of the JS simulator + JS network, per domain
const res = {};
for (const dn of Object.keys(R.DOMAINS)) {
  const dom = R.DOMAINS[dn], g = R.RNG(99); const acc = { standard: 0, robust: 0 }; let tot = 0;
  for (let c = 0; c < 4; c++) for (let k = 0; k < 60; k++) {
    const obj = R.makeObject(R.CLASSES[c], dom, 1000 * c + k + 7 * dn.length);
    const x = R.normalize(R.render(obj, dom, g, 0));
    for (const name of ["standard", "robust"]) { const z = R.infer(models[name], x); if (z.indexOf(Math.max(...z)) === c) acc[name]++; }
    tot++;
  }
  res[dn] = { standard: +(acc.standard / tot * 100).toFixed(1), robust: +(acc.robust / tot * 100).toFixed(1) };
}
console.table(res);
if (res.A_clear.standard < 85 || res.B_rain.robust < 80) { console.error("JS SIM ACCURACY TOO LOW"); process.exit(1); }
