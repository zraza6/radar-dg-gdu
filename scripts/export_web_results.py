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
open("docs/assets/results.js", "w").write("globalThis.RADAR_RESULTS = " + json.dumps(out) + ";\n")
print("ok")
