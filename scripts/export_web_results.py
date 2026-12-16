"""Write docs/assets/results.js (benchmark summary + confusion matrices + link budget) for the website."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
from radar_dg.sim import DOMAINS, CLASSES
R = json.load(open("results/results.json"))["runs"] + json.load(open("results/results_rand.json"))["runs"]
out = {"classes": CLASSES, "domains": [{"name": d.name, "desc": d.description} for d in DOMAINS], "models": {}}
for m in ["erm", "gdu", "erm+rand", "gdu+rand"]:
    out["models"][m] = {}
    for d in DOMAINS:
        rs = [r for r in R if r["model"] == m and r["test_domain"] == d.name]
        acc = [r["target_acc"] * 100 for r in rs]
        cm = sum(np.array(r["confusion"]) for r in rs)
        out["models"][m][d.name] = {"mean": round(float(np.mean(acc)), 1), "std": round(float(np.std(acc)), 1),
                                    "n": len(rs), "confusion": cm.tolist()}
# GDU gate usage on the held-out domain (mean over seeds): which units each unseen domain uses
out["gates"] = {}
for d in DOMAINS:
    gs = [r["gate_usage"] for r in R if r["model"] == "gdu" and r["test_domain"] == d.name and r.get("gate_usage")]
    if gs: out["gates"][d.name] = [round(float(v), 3) for v in np.mean(np.array(gs), axis=0)]
# mean and worst over held-out domains, from unrounded per-domain means (as in results/summary.md)
out["summary"] = {}
for m in out["models"]:
    dm = [float(np.mean([r["target_acc"] * 100 for r in R if r["model"] == m and r["test_domain"] == d.name])) for d in DOMAINS]
    out["summary"][m] = {"mean": round(float(np.mean(dm)), 1), "worst": round(float(np.min(dm)), 1)}
out["seeds"] = json.load(open("results/results.json"))["config"]["seeds"]
# first-order link budget (scripts/sensor_weather.py)
out["rain_range"] = json.load(open("results/rain_range.json"))
open("docs/assets/results.js", "w").write("globalThis.RADAR_RESULTS = " + json.dumps(out) + ";\n")
print("ok")
