"""Independent implementation of Recommendation ITU-R P.840-9 (08/2023), Annex 1 eq. (1)-(10):
specific attenuation in fog/cloud, gamma = K_l(f, T) * rho_l. Checks the constants in physics.js
and, when ITU-Rpy is installed, agreement with it. See research/validation/itu_p840.md."""
import re, pathlib
import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]


def k_l(f, t_c):
    th = 300 / (t_c + 273.15)
    e0 = 77.66 + 103.3 * (th - 1); e1 = 0.0671 * e0; e2 = 3.52
    fp = 20.20 - 146 * (th - 1) + 316 * (th - 1) ** 2; fs = 39.8 * fp
    epp = f * (e0 - e1) / (fp * (1 + (f / fp) ** 2)) + f * (e1 - e2) / (fs * (1 + (f / fs) ** 2))
    ep = (e0 - e1) / (1 + (f / fp) ** 2) + (e1 - e2) / (1 + (f / fs) ** 2) + e2
    return 0.819 * f / (epp * (1 + ((2 + ep) / epp) ** 2))


def test_physics_constants_match_p840():
    js = (ROOT / "docs/assets/js/physics.js").read_text()
    m = re.search(r'K_FOG = \{ "77": ([0-9.]+), x: ([0-9.]+) \}', js)
    assert m, "K_FOG not found in physics.js"
    assert abs(float(m.group(1)) - k_l(77, 10)) < 5e-4
    assert abs(float(m.group(2)) - k_l(9, 10)) < 5e-4


def test_agrees_with_itu_rpy():
    m840 = pytest.importorskip("itur.models.itu840")
    for f, t in [(77, 0), (77, 10), (77, 20), (9, 10)]:
        assert abs(float(m840.specific_attenuation_coefficients(f, t)) - k_l(f, t)) < 1e-3
