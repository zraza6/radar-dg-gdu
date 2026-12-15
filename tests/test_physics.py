"""Sanity checks for the simulator and the weather link budget (no torch needed)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts"))

import numpy as np
from radar_dg.sim import DOMAINS, CLASSES, N_FAST, M_SLOW, synth_frame, make_dataset, Randomization, DOMAIN_BY_NAME
import sensor_weather as sw


def test_shapes_and_finite():
    rng = np.random.default_rng(0)
    for d in DOMAINS:
        for c in CLASSES:
            m = synth_frame(c, d, rng)
            assert m.shape == (N_FAST, M_SLOW) and np.isfinite(m).all()


def test_point_target_lands_in_expected_bins():
    """A single scatterer at known range / velocity must peak at the predicted FFT bin."""
    from radar_dg.sim import range_doppler
    d = DOMAIN_BY_NAME["A_clear"]
    r_bin, v_bin = 10, 5
    n = np.arange(N_FAST)[:, None]; m = np.arange(M_SLOW)[None, :]
    x = np.exp(1j * 2 * np.pi * (r_bin * n / N_FAST + v_bin * m / M_SLOW))
    rd = range_doppler(x, "hann")
    i, j = np.unravel_index(np.argmax(rd), rd.shape)
    assert i == r_bin and j == v_bin + M_SLOW // 2


def test_pedestrian_has_more_doppler_spread_than_static():
    d = DOMAIN_BY_NAME["A_clear"]
    def spread(cls):
        rng = np.random.default_rng(1); s = []
        for _ in range(40):
            m = synth_frame(cls, d, rng); p = 10 ** (m / 10)
            prof = p.sum(0) / p.sum(); idx = np.arange(M_SLOW)
            mu = (prof * idx).sum(); s.append(np.sqrt((prof * (idx - mu) ** 2).sum()))
        return np.mean(s)
    assert spread("pedestrian") > spread("static")


def test_randomization_changes_data():
    d = DOMAIN_BY_NAME["A_clear"]
    a, _ = make_dataset(d, 5, seed=3)
    b, _ = make_dataset(d, 5, seed=3, randomize=Randomization(prob=1.0))
    assert not np.allclose(a, b)


def test_itu_77ghz_value():
    # ITU-R P.838-3, 77 GHz horizontal: k=1.1320, alpha=0.7177 -> ~11.4 dB/km at 25 mm/h
    assert abs(sw.g_radar(25) - 11.41) < 0.05


def test_ranges_monotonic_and_radar_more_robust():
    rates = [0, 1, 5, 10, 25, 50, 100]
    rr = [sw.range_radar(r) for r in rates]; rl = [sw.range_lidar(r) for r in rates]
    assert all(np.diff(rr) <= 1e-9) and all(np.diff(rl) <= 1e-9)
    assert rr[0] == rl[0] == sw.Z0
    assert all(a > b for a, b in zip(rr[1:], rl[1:]))
