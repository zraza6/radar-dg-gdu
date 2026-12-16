// Fails when generated files drift from their sources:
//   docs/assets/tokens.css, video/src/tokens.ts, video/src/fonts.ts, fonts  <- brand/tokens.json
//   numbers in docs/index.html                                            <- results/ (via results.js)
import { execFileSync } from "node:child_process";
for (const s of ["scripts/build_tokens.mjs", "scripts/build_stats.mjs"]) execFileSync("node", [s, "--check"], { stdio: "inherit" });
console.log("test_tokens: ok");
