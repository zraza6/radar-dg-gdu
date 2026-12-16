"""Run every query in research/github_queries.txt with the GitHub CLI and collect candidates.

Usage: python research/tools/github_search.py [--limit 30]
Writes research/github_candidates.json (raw, deduplicated by full name, with the queries that
found each repository). Needs `gh` authenticated. Respects the search rate limit (~30/min)."""
import json, pathlib, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIMIT = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 30
FIELDS = "fullName,description,stargazersCount,updatedAt,pushedAt,license,isArchived,isFork,language,url"

queries = []
for line in (ROOT / "research/github_queries.txt").read_text().splitlines():
    if line.strip() and not line.startswith("#"):
        area, q = (x.strip() for x in line.split("|", 1))
        queries.append((area, q))

found, log = {}, []
for i, (area, q) in enumerate(queries):
    for attempt in range(3):
        r = subprocess.run(["gh", "search", "repos", *q.split(), "--sort", "stars", "--limit", str(LIMIT),
                            "--json", FIELDS], capture_output=True, text=True)
        if r.returncode == 0:
            break
        time.sleep(20 * (attempt + 1))
    if r.returncode != 0:
        log.append({"area": area, "query": q, "error": r.stderr.strip()[:200]}); continue
    items = json.loads(r.stdout)
    log.append({"area": area, "query": q, "results": len(items)})
    for it in items:
        key = it["fullName"].lower()
        e = found.setdefault(key, {**it, "areas": [], "queries": []})
        if area not in e["areas"]: e["areas"].append(area)
        e["queries"].append(q)
    time.sleep(2.2)
    print(f"{i+1}/{len(queries)} {area} {q!r}: {len(items)}", flush=True)

out = {"run": time.strftime("%Y-%m-%d"), "limit_per_query": LIMIT, "queries": log,
       "candidates": sorted(found.values(), key=lambda e: -e["stargazersCount"])}
for c in out["candidates"]:
    c["description"] = (c["description"] or "")[:160]; c["queries"] = c["queries"][:3]
keep = ["fullName", "description", "stargazersCount", "pushedAt", "license", "isArchived", "isFork", "language", "areas", "queries"]
rows = [json.dumps({k: ((c.get("license") or {}).get("key") if k == "license" else c.get(k)) for k in keep}, ensure_ascii=False)
        for c in out["candidates"]]  # descriptions are trimmed below
head = json.dumps({k: out[k] for k in ("run", "limit_per_query", "queries")}, ensure_ascii=False)
(ROOT / "research/github_candidates.json").write_text(head[:-1] + ',\n"candidates": [\n' + ",\n".join(rows) + "\n]}\n")
print("unique candidates:", len(found), "| failed queries:", sum(1 for l in log if "error" in l))
