"""Classical baseline: full-scene range-Doppler map + 2D CA-CFAR detection.

This is the step *before* the AI classifier in a conventional radar chain:
CFAR finds cells that stand out from local noise, ROIs around them are what
the network in this repo classifies. Shows the same scene in a clear and an
interference-heavy domain: a fixed CFAR threshold breaks under shift too.

usage: python scripts/cfar_demo.py  -> figures/cfar_scene.png
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.ndimage import uniform_filter

N, M = 128, 64          # range bins, chirps
RR, VR = 0.4, 0.4       # m / bin, m/s / bin


def scene(rng, interference=False):
    n = np.arange(N)[:, None]; m = np.arange(M)[None, :]
    x = np.zeros((N, M), complex)
    def add(r, v_profile, a):
        ph = np.cumsum(2 * np.pi * (v_profile / VR) / M)
        x[:] += a * np.exp(1j * (2 * np.pi * (r / RR) / N * n + ph[None, :] + rng.uniform(0, 6.28)))
    t = np.arange(M)
    for r in np.linspace(30, 34.5, 8):                  # car, 30 m, -6 m/s
        add(r, np.full(M, -6.0), 3 * rng.rayleigh(1))
    add(15, 1.2 + 0.2 * np.sin(2 * np.pi * 2 * t / M), 1.0)  # pedestrian torso, 15 m
    for s in (1, -1):                                     # limbs
        add(15.2, 1.2 + s * 1.5 * np.sin(2 * np.pi * t / M), 0.4)
    for r in np.linspace(5, 45, 30):                      # guard rail: static, ego 8 m/s
        add(r, np.full(M, -8.0 * np.cos(np.deg2rad(20 * 5 / r))), 0.25)
    noise = 10 ** (-20 / 10) * N
    x += np.sqrt(noise / 2) * (rng.standard_normal(x.shape) + 1j * rng.standard_normal(x.shape))
    if interference:
        hit = rng.random(M) < 0.3
        x[:, hit] += np.sqrt(noise * 10 ** 1.4 / 2) * (rng.standard_normal((N, hit.sum())) + 1j * rng.standard_normal((N, hit.sum())))
    w = np.hanning(N)[:, None] * np.hanning(M)[None, :]
    P = np.abs(np.fft.fftshift(np.fft.fft2(x * w), axes=1)) ** 2
    return P


def ca_cfar(P, guard=(2, 2), train=(8, 6), pfa=1e-4):
    """2D cell-averaging CFAR on a power map."""
    full = (2 * (guard[0] + train[0]) + 1, 2 * (guard[1] + train[1]) + 1)
    inner = (2 * guard[0] + 1, 2 * guard[1] + 1)
    s_full = uniform_filter(P, full, mode="wrap") * np.prod(full)
    s_in = uniform_filter(P, inner, mode="wrap") * np.prod(inner)
    n_train = np.prod(full) - np.prod(inner)
    noise = (s_full - s_in) / n_train
    alpha = n_train * (pfa ** (-1 / n_train) - 1)   # CA-CFAR scaling for exponential noise
    return P > alpha * noise


if __name__ == "__main__":
    rng = np.random.default_rng(7)
    fig, ax = plt.subplots(1, 2, figsize=(11, 4.6), constrained_layout=True)
    for a, interf, title in [(ax[0], False, "Clear: CA-CFAR detections"),
                             (ax[1], True, "Mutual interference: same CFAR settings")]:
        P = scene(np.random.default_rng(7), interf)
        det = ca_cfar(P)
        db = 10 * np.log10(P + 1e-9)
        ext = [-M / 2 * VR, M / 2 * VR, 0, N * RR]
        a.imshow(db, aspect="auto", origin="lower", cmap="magma", extent=ext,
                 vmin=np.median(db), vmax=db.max())
        rr, vv = np.nonzero(det)
        a.scatter((vv - M / 2 + 0.5) * VR, (rr + 0.5) * RR, s=14, facecolors="none", edgecolors="#3fd0ff", lw=0.9)
        a.set_title(f"{title}  ({det.sum()} cells)")
        a.set_xlabel("radial velocity [m/s]"); a.set_ylabel("range [m]")
    os.makedirs("figures", exist_ok=True)
    plt.savefig("figures/cfar_scene.png", dpi=130)
    print("saved figures/cfar_scene.png")
