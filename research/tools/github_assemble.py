"""Assemble research/github_survey.json from the raw search candidates and the evaluated batches.

Evaluated entries carry rubric scores and a verdict (the README and licence were read).
Every other candidate in the top of its area is listed with status "triaged" and the metadata
reason; it was NOT read and has no verdict.
Usage: python research/tools/github_assemble.py BATCH.json [BATCH.json ...]"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
cand = json.loads((ROOT / "research/github_candidates.json").read_text())
named = {d["query_name"].lower(): d for d in json.loads((ROOT / "research/github_named.json").read_text())}
evaluated = []
for p in sys.argv[1:]:
    evaluated += json.loads(pathlib.Path(p).read_text())
seen = {e["repo"].lower() for e in evaluated}
for e in evaluated:
    e["status"] = "evaluated"
    s = e.get("scores", {})
    e["score_total"] = sum(v[0] for v in s.values() if isinstance(v, list) and v and isinstance(v[0], (int, float)))

TOP_PER_AREA = 15
triaged = []
for area in "ABCDEFGHIJKLM":
    xs = [c for c in cand["candidates"] if area in c["areas"]]
    for c in xs[:TOP_PER_AREA]:
        k = c["fullName"].lower()
        if k in seen: continue
        seen.add(k)
        reasons = []
        if c["isArchived"]: reasons.append("archived")
        if c["isFork"]: reasons.append("fork")
        if c["stargazersCount"] < 15: reasons.append("fewer than 15 stars")
        if not c.get("license"): reasons.append("no licence detected (all rights reserved: reference only)")
        triaged.append({"repo": c["fullName"], "status": "triaged", "areas": c["areas"], "stars": c["stargazersCount"],
                        "last_push": c["pushedAt"][:10], "archived": c["isArchived"],
                        "licence_key": c.get("license"), "description": c["description"],
                        "found_by": c["queries"][:3],
                        "note": "README not read; listed from search metadata only. " + "; ".join(reasons)})
out = {"generated": cand["run"], "method": "research/github_queries.txt run by research/tools/github_search.py "
       "(gh search, top 30 per query, sorted by stars); named checks by github_named.py; README and licence of "
       "the evaluated set read by helper agents with the rubric in research/github_survey.md.",
       "counts": {"queries": len(cand["queries"]), "unique_search_results": len(cand["candidates"]),
                  "named_checked": len(named), "evaluated": len(evaluated), "triaged": len(triaged)},
       "evaluated": sorted(evaluated, key=lambda e: -e["score_total"]), "triaged": triaged}
(ROOT / "research/github_survey.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
print(out["counts"])
