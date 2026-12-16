// Every external link on the page must answer (HTTP < 400, redirects allowed).
import { readFileSync } from "node:fs";
const html = readFileSync("docs/index.html", "utf8");
const links = [...new Set([...html.matchAll(/href="(https?:\/\/[^"#]+)[^"]*"/g)].map((m) => m[1]))];
let bad = 0;
for (const u of links) {
  let status = 0;
  for (const method of ["HEAD", "GET"]) {
    try { const r = await fetch(u, { method, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (link check)" } }); status = r.status; if (status < 400) break; } catch (e) { status = String(e.cause?.code || e.message); }
  }
  const ok = typeof status === "number" && status < 400;
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "BAD"} ${status} ${u}`);
}
if (bad) { console.error(`${bad} broken link(s)`); process.exit(1); }
console.log(`test_links: ${links.length} links ok`);
