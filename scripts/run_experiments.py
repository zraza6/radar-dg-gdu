"""Leave-one-domain-out benchmark: ERM vs. Gated Domain Units.

usage:  python scripts/run_experiments.py [--seeds 3] [--epochs 15] [--n 300]
writes results/results.json
"""
import argparse, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np
import torch
from radar_dg.sim import DOMAINS
from radar_dg.train import load_domains, train_one, evaluate

ap = argparse.ArgumentParser()
ap.add_argument("--seeds", type=int, default=3)
ap.add_argument("--epochs", type=int, default=15)
ap.add_argument("--n", type=int, default=300, help="samples per class per domain")
ap.add_argument("--models", default="erm,gdu")
ap.add_argument("--only", default="", help="comma-separated held-out domains")
ap.add_argument("--out", default="results/results.json")
args = ap.parse_args()

os.makedirs(os.path.dirname(args.out), exist_ok=True)
runs = []
t0 = time.time()
for seed in range(args.seeds):
    data = load_domains(args.n, seed=seed, randomized=any(m.endswith("+rand") for m in args.models.split(",")))
    for d in [d for d in DOMAINS if not args.only or d.name in args.only.split(",")]:
        for m in args.models.split(","):
            r, model, _ = train_one(m, data, d.name, seed=seed, epochs=args.epochs)
            if m.startswith("gdu"):
                # which elementary unit does each domain activate?
                r["gate_by_domain"] = {k: evaluate(model, *data[k])[2].mean(0).tolist() for k in data if "+" not in k}
            runs.append(r)
            print(f"[{time.time()-t0:6.0f}s] seed={seed} target={d.name:9s} {m:4s} "
                  f"src_val={r['src_val_acc']:.3f} target={r['target_acc']:.3f}", flush=True)
            json.dump({"config": vars(args), "runs": runs}, open(args.out, "w"), indent=1)
print("done", time.time() - t0)
