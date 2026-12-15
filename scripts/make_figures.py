"""Figures for the README.  usage: python scripts/make_figures.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from radar_dg.sim import DOMAINS, CLASSES, synth_frame

TEXT, TEXT2, GRID = "#191919", "#666666", "#e6e6e6"
C_ERM, C_GDU = "#f47230", "#257de0"   # validated categorical slots 2 and 1
plt.rcParams.update({"font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": TEXT2,
                     "xtick.color": TEXT2, "ytick.color": TEXT2, "axes.titlecolor": TEXT,
                     "axes.spines.top": False, "axes.spines.right": False})
os.makedirs("figures", exist_ok=True)

# 1) example spectra ----------------------------------------------------------
rng = np.random.default_rng(3)
fig, ax = plt.subplots(len(CLASSES), len(DOMAINS), figsize=(10, 8.2), constrained_layout=True)
for j, d in enumerate(DOMAINS):
    for i, c in enumerate(CLASSES):
        m = synth_frame(c, d, rng)
        a = ax[i, j]
        a.imshow(m, aspect="auto", origin="lower", cmap="magma", vmin=np.median(m), vmax=m.max())
        a.set_xticks([]); a.set_yticks([])
        for s in a.spines.values(): s.set_visible(False)
        if i == 0: a.set_title(d.name, fontsize=10)
        if j == 0: a.set_ylabel(c, fontsize=10, color=TEXT)
fig.supxlabel("Doppler (relative velocity)  →", color=TEXT2, fontsize=9)
fig.supylabel("range  →", color=TEXT2, fontsize=9)
plt.savefig("figures/spectra_grid.png", dpi=120); plt.close()

# 2) results -------------------------------------------------------------------
R = json.load(open("results/results.json"))["runs"]
if os.path.exists("results/results_rand.json"):
    R = R + json.load(open("results/results_rand.json"))["runs"]
names = [d.name for d in DOMAINS]
MODELS = [("erm", "ERM (standard)", "#257de0"), ("gdu", "Gated Domain Units", "#f47230"),
          ("erm+rand", "ERM + weather randomisation", "#00b894"), ("gdu+rand", "GDU + weather randomisation", "#f2a600")]
MODELS = [m for m in MODELS if any(r["model"] == m[0] for r in R)]
def stats(model, key="target_acc"):
    mu, sd = [], []
    for n in names:
        v = [r[key] for r in R if r["model"] == model and r["test_domain"] == n]
        mu.append(np.mean(v) * 100); sd.append(np.std(v) * 100)
    return np.array(mu), np.array(sd)
S = {m: stats(m) for m, _, _ in MODELS}
e_src, _ = stats("erm", "src_val_acc")

fig, a = plt.subplots(figsize=(10.5, 4.6), constrained_layout=True)
x = np.arange(len(names)); k = len(MODELS); w = 0.8 / k
for i, (m, lab, col) in enumerate(MODELS):
    mu, sd = S[m]; xs = x - 0.4 + w * (i + 0.5)
    a.bar(xs, mu, w - 0.02, yerr=sd, color=col, label=lab, error_kw=dict(ecolor=TEXT2, lw=1, capsize=2))
    for xi, v, e in zip(xs, mu, sd):
        a.text(xi, v + e + 1.0, f"{v:.0f}", ha="center", fontsize=7.5, color=TEXT)
a.scatter(x, e_src, marker="_", s=900, color=TEXT, zorder=3, label="ERM on its own source domains")
lo = min(S[m][0].min() for m, _, _ in MODELS)
a.set_ylim(max(0, lo - 12), 104)
a.set_xticks(x, [f"{n}\n(unseen)" for n in names])
a.set_ylabel("accuracy on held-out domain [%]")
a.yaxis.grid(True, color=GRID); a.set_axisbelow(True)
a.legend(frameon=False, loc="lower left", fontsize=8.5, ncol=3, bbox_to_anchor=(0, 1.0))
plt.savefig("figures/results_lodo.png", dpi=130); plt.close()

# 2b) confusion matrices on the rain fold ----------------------------------------
cms = [(m, lab) for m, lab, _ in MODELS if m in ("erm", "erm+rand")]
if len(cms) == 2:
    fig, axs = plt.subplots(1, 2, figsize=(8.6, 3.8), constrained_layout=True)
    for a, (m, lab) in zip(axs, cms):
        C = sum(np.array(r["confusion"]) for r in R if r["model"] == m and r["test_domain"] == "B_rain")
        C = C / C.sum(1, keepdims=True)
        a.imshow(C, cmap="Blues", vmin=0, vmax=1)
        for i in range(4):
            for j in range(4):
                a.text(j, i, f"{C[i, j]*100:.0f}", ha="center", va="center", fontsize=9,
                       color="white" if C[i, j] > 0.5 else TEXT)
        a.set_xticks(range(4), CLASSES, rotation=20); a.set_yticks(range(4), CLASSES)
        a.set_xlabel("predicted"); a.set_ylabel("true")
        acc = np.mean([r["target_acc"] for r in R if r["model"] == m and r["test_domain"] == "B_rain"]) * 100
        a.set_title(f"{lab}: {acc:.1f} %", fontsize=10)
        for s_ in a.spines.values(): s_.set_visible(False)
    fig.suptitle("Unseen rain domain, row-normalised confusion [%] (3 seeds pooled)", fontsize=10, color=TEXT)
    plt.savefig("figures/rain_confusion.png", dpi=130); plt.close()

# 3) gate usage for one fold -----------------------------------------------------
gr = [r for r in R if r["model"] == "gdu" and r["seed"] == 0]
pick = min(gr, key=lambda r: abs(r["target_acc"] - np.median([q["target_acc"] for q in gr])))
G = np.array([pick["gate_by_domain"][n] for n in names])
fig, a = plt.subplots(figsize=(6, 3.6), constrained_layout=True)
im = a.imshow(G, cmap="Blues", vmin=0, vmax=max(0.5, G.max()))
a.set_xticks(range(G.shape[1]), [f"unit {k+1}" for k in range(G.shape[1])])
a.set_yticks(range(len(names)), [n + ("  ← unseen" if n == pick["test_domain"] else "") for n in names])
for i in range(G.shape[0]):
    for j in range(G.shape[1]):
        a.text(j, i, f"{G[i, j]:.2f}", ha="center", va="center", fontsize=8,
               color="white" if G[i, j] > 0.3 else TEXT)
for s in a.spines.values(): s.set_visible(False)
a.set_title("Mean gate weight per domain (which elementary distribution is used)", fontsize=9.5)
plt.savefig("figures/gate_usage.png", dpi=130); plt.close()

# 4) summary table to stdout / markdown -------------------------------------------
hdr = "| Held-out domain | " + " | ".join(lab for _, lab, _ in MODELS) + " |"
rows = [hdr, "|" + "---|" * (len(MODELS) + 1)]
for i, n in enumerate(names):
    rows.append(f"| {n} | " + " | ".join(f"{S[m][0][i]:.1f} ± {S[m][1][i]:.1f}" for m, _, _ in MODELS) + " |")
rows.append("| **mean** | " + " | ".join(f"**{S[m][0].mean():.1f}**" for m, _, _ in MODELS) + " |")
rows.append("| **worst domain** | " + " | ".join(f"**{S[m][0].min():.1f}**" for m, _, _ in MODELS) + " |")
open("results/summary.md", "w").write("\n".join(rows) + "\n")
print("\n".join(rows)); print("gate fold:", pick["test_domain"])
