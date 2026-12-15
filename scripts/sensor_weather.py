"""LiDAR vs. 77 GHz radar in rain: a first-order link-budget comparison.

Both sensors are normalised to the SAME clear-weather detection range for a
pedestrian-sized target (150 m), so that only the weather effect differs.

Radar (77 GHz):  specific attenuation  g_r = k * R^a  [dB/km], one-way,
                 k = 1.1320, a = 0.7177   (ITU-R P.838-3, 77 GHz, horizontal pol.)
                 point target: received power ~ z^-4  -> 40 log10(z0/z) = 2 g_r z
LiDAR (905 nm):  g_l = 35 * (R/25)^0.6   [dB/km], one-way
                 anchored to ~35 dB/km at 25 mm/h (Zhang et al., adverse-weather
                 survey, arXiv:2112.08936) with the rain-rate exponent 0.6 of
                 Goodin et al., Electronics 2019.
                 extended target: received power ~ z^-2 -> 20 log10(z0/z) = 2 g_l z + L_win
                 L_win: water film on the sensor window, 25-50 % loss (1.25-3 dB)
                 reported in the same survey; ramps in with rain rate.

This is a first-order model. It ignores rain clutter/backscatter (radar), spray
from other cars, wet radomes and detection software. Measured studies are more
nuanced (see README).

usage: python scripts/sensor_weather.py -> figures/rain_range.png, results/rain_range.json
"""
import json, os
import numpy as np
from scipy.optimize import brentq
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt

Z0 = 150.0  # m, clear-weather range for both sensors


def g_radar(R):
    return 1.1320 * R ** 0.7177


def g_lidar(R):
    return 35.0 * (R / 25.0) ** 0.6


def l_window(R, max_db):
    return max_db * (1 - np.exp(-R / 10.0))


def range_radar(R):
    if R == 0: return Z0
    f = lambda z: 40 * np.log10(Z0 / z) - 2 * g_radar(R) * z / 1000
    return brentq(f, 1e-3, Z0)


def range_lidar(R, win_db=3.0):
    if R == 0: return Z0
    f = lambda z: 20 * np.log10(Z0 / z) - 2 * g_lidar(R) * z / 1000 - l_window(R, win_db)
    return brentq(f, 1e-3, Z0)


if __name__ == "__main__":
    TEXT, TEXT2, GRID = "#191919", "#666666", "#e6e6e6"
    C_RAD, C_LID = "#257de0", "#f47230"
    plt.rcParams.update({"font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": TEXT2,
                         "xtick.color": TEXT2, "ytick.color": TEXT2, "axes.titlecolor": TEXT,
                         "axes.spines.top": False, "axes.spines.right": False})
    R = np.linspace(0, 100, 201)
    rr = np.array([range_radar(r) for r in R])
    rl_hi = np.array([range_lidar(r, 3.0) for r in R])
    rl_lo = np.array([range_lidar(r, 1.25) for r in R])

    fig, ax = plt.subplots(1, 2, figsize=(11, 4.3), constrained_layout=True)
    a = ax[0]
    a.plot(R, rr, color=C_RAD, lw=2)
    a.fill_between(R, rl_hi, rl_lo, color=C_LID, alpha=0.25, lw=0)
    a.plot(R, rl_hi, color=C_LID, lw=2)
    a.text(100, rr[-1] + 4, "77 GHz radar", color=TEXT, ha="right", fontsize=9)
    a.text(100, rl_lo[-1] + 4, "905 nm LiDAR\n(band: window wetting 25–50 %)", color=TEXT, ha="right", fontsize=9)
    for rate, lab in [(2.5, "light"), (25, "heavy"), (50, "very heavy")]:
        a.axvline(rate, color=GRID, lw=1, zorder=0)
        a.text(rate + 1, 4, lab, color=TEXT2, fontsize=8)
    a.set_xlabel("rain rate [mm/h]"); a.set_ylabel("pedestrian detection range [m]")
    a.set_ylim(0, 160); a.set_xlim(0, 100)
    a.yaxis.grid(True, color=GRID); a.set_axisbelow(True)
    i25 = np.argmin(abs(R - 25))
    v = 90 / 3.6
    a.annotate(f"at 25 mm/h, 90 km/h:\nradar {rr[i25]:.0f} m ≈ {rr[i25]/v:.1f} s warning\n"
               f"LiDAR {rl_hi[i25]:.0f} m ≈ {rl_hi[i25]/v:.1f} s warning",
               xy=(25, rl_hi[i25]), xytext=(38, 28), fontsize=8.5, color=TEXT,
               arrowprops=dict(arrowstyle="-", color=TEXT2, lw=0.8))
    a.set_title("First-order model: equal clear-weather range, different physics in rain", fontsize=10)

    b = ax[1]
    b.plot(R, g_radar(R), color=C_RAD, lw=2)
    b.plot(R, g_lidar(R), color=C_LID, lw=2)
    b.text(100, g_radar(100) + 3, "radar, ITU-R P.838-3", ha="right", fontsize=9, color=TEXT)
    b.text(100, g_lidar(100) - 9, "LiDAR, anchored power law", ha="right", fontsize=9, color=TEXT)
    b.scatter([25, 25], [10, 35], s=30, color=TEXT, zorder=3)
    b.text(26.5, 35, "survey: ~35 dB/km", fontsize=8, color=TEXT2, va="center")
    b.text(26.5, 10, "survey: ~10 dB/km", fontsize=8, color=TEXT2, va="center")
    b.set_xlabel("rain rate [mm/h]"); b.set_ylabel("one-way specific attenuation [dB/km]")
    b.yaxis.grid(True, color=GRID); b.set_axisbelow(True); b.set_xlim(0, 100)
    b.set_title("Why: attenuation per km of rain", fontsize=10)
    os.makedirs("figures", exist_ok=True); os.makedirs("results", exist_ok=True)
    plt.savefig("figures/rain_range.png", dpi=130)
    out = {f"{r:g}": {"radar_m": round(range_radar(r), 1), "lidar_m_win3dB": round(range_lidar(r, 3.0), 1),
                      "lidar_m_win1.25dB": round(range_lidar(r, 1.25), 1),
                      "g_radar_dBkm": round(float(g_radar(r)), 2), "g_lidar_dBkm": round(float(g_lidar(r)), 2)}
           for r in [0, 2.5, 10, 25, 50, 100]}
    json.dump(out, open("results/rain_range.json", "w"), indent=1)
    print(json.dumps(out, indent=1))
