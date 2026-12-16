"""Write the tables of research/github_survey.md from research/github_survey.json.
The hand-written summary above the marker line is kept; everything below it is regenerated."""
import json, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
d = json.loads((ROOT / "research/github_survey.json").read_text())
md = ROOT / "research/github_survey.md"
MARK = "<!-- generated below: python research/tools/github_report.py -->"
head = md.read_text().split(MARK)[0] if md.exists() else ""
GROUPS = [("Real radar datasets and radar deep learning", "batch_A"), ("Simulation, weather, generalisation, tracking, embedded", "batch_B"),
          ("Web 3D, charts, formulas, film, quality", "batch_C")]
order = {"adopt": 0, "adapt": 1, "reference": 2, "watch": 3, "reject": 4}
def row(e):
    s = e["scores"]; sc = " ".join(str(s[k][0]) for k in ("relevance", "quality", "health", "licence_fit", "integration_cost", "evidence"))
    lic = (e.get("licence_key") or "none")
    why = (e.get("proposal") or e.get("what_it_offers") or "").replace("|", "/").replace("\n", " ")
    return f"| [{e['repo']}](https://github.com/{e['repo']}) | **{e['verdict']}** | {e['score_total']} ({sc}) | {lic} | {why[:220]} |"
out = [MARK, "", f"Counts: {d['counts']}", "",
       "Scores: relevance, quality, health, licence fit, integration cost, evidence (0-3 each; total of 18).", ""]
ev = sorted(d["evaluated"], key=lambda e: (order.get(e["verdict"], 9), -e["score_total"]))
out += ["## Evaluated repositories (README and licence read)", "",
        "| Repository | Verdict | Score | Licence | What it would change |", "|---|---|---|---|---|"]
out += [row(e) for e in ev]
out += ["", "## Triaged from search metadata only (not read, no verdict)", "",
        "| Repository | Areas | Stars | Last push | Licence | Note |", "|---|---|---|---|---|---|"]
for t in d["triaged"]:
    note = t["note"].replace("README not read; listed from search metadata only. ", "").replace("|", "/")
    out.append(f"| {t['repo']} | {''.join(t['areas'])} | {t['stars']} | {t['last_push']} | {t['licence_key'] or 'none'} | {note} |")
md.write_text(head + "\n".join(out) + "\n")
print("written", len(ev), "evaluated,", len(d["triaged"]), "triaged")
