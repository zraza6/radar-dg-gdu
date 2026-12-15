"""Fallback README banner (replace docs/img/hero.png with your own image if you like)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from radar_dg.sim import DOMAINS, CLASSES, synth_frame

rng = np.random.default_rng(5)
fig = plt.figure(figsize=(12, 4), facecolor="#0d1117")
ax = fig.add_axes([0, 0, 1, 1]); ax.set_facecolor("#0d1117"); ax.set_xlim(0, 12); ax.set_ylim(0, 4); ax.axis("off")
# strip of spectra (right side)
for i in range(10):
    d = DOMAINS[i % 5]; c = CLASSES[(i * 3) % 4]
    m = synth_frame(c, d, rng)
    x0 = 6.95 + (i % 5) * 1.0; y0 = 2.2 - (i // 5) * 1.0
    ax.imshow(m, extent=[x0, x0 + 0.92, y0, y0 + 0.92], cmap="magma", vmin=np.median(m), vmax=m.max(), origin="lower", zorder=1)
# rain streaks
for _ in range(260):
    x, y, l = rng.uniform(0, 12), rng.uniform(0, 4), rng.uniform(0.08, 0.25)
    ax.plot([x, x - 0.03], [y, y - l], color="#9ab", alpha=0.18, lw=0.8, zorder=2)
# radar wavefronts
for r in np.linspace(0.6, 3.2, 6):
    t = np.linspace(-0.55, 0.55, 80)
    ax.plot(0.4 + r * np.cos(t), 0.6 + r * np.sin(t) * 0.9 + 0, color="#338ced", alpha=0.55 - r * 0.13, lw=2, zorder=2)
ax.text(0.45, 3.35, "Seeing through the rain", color="#e8ecf1", fontsize=26, fontweight="bold", va="center")
ax.text(0.47, 2.85, "Domain-generalising radar perception",
        color="#9aa4b1", fontsize=14, va="center")
ax.text(0.47, 2.45, "GDU · weather randomisation · radar vs LiDAR in rain", color="#9aa4b1", fontsize=10.5)
plt.savefig("docs/img/hero.png", dpi=110, facecolor="#0d1117")
