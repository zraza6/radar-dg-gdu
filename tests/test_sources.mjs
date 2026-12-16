// Checks research/sources.json: valid JSON, unique ids, required fields, and that every
// literature entry records how it was verified. Later versions also check data-src use on the site.
import { readFileSync } from "node:fs";
const reg = JSON.parse(readFileSync(new URL("../research/sources.json", import.meta.url), "utf8"));
const errors = [];
const seen = new Set();
const KINDS = new Set(["published", "simulated", "assumed"]);
for (const s of reg.sources) {
  if (!s.id || seen.has(s.id)) errors.push(`missing or duplicate id: ${s.id}`);
  seen.add(s.id);
  for (const f of ["type", "title", "url", "accessed", "verified_by", "used_for", "kind"])
    if (s[f] === undefined || s[f] === "" || (Array.isArray(s[f]) && !s[f].length)) errors.push(`${s.id}: missing ${f}`);
  if (s.kind && !KINDS.has(s.kind)) errors.push(`${s.id}: unknown kind ${s.kind}`);
  if (s.url && !/^https:\/\//.test(s.url)) errors.push(`${s.id}: url must be https`);
  if (s.accessed && !/^\d{4}-\d{2}-\d{2}$/.test(s.accessed)) errors.push(`${s.id}: accessed must be YYYY-MM-DD`);
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
const open = reg.sources.filter((s) => s.open_questions?.length).map((s) => s.id);
console.log(`test_sources: ok (${reg.sources.length} entries; open questions on: ${open.join(", ") || "none"})`);
