"""Independent implementation of Recommendation ITU-R P.838-3 (03/2005), equations (2)-(3) with
Tables 1-4, compared with the coefficients used by this project (scripts/sensor_weather.py and
docs/assets/js/physics.js). See research/validation/itu_p838.md."""
import math, re, pathlib
import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
KH = ([(-5.33980, -0.10008, 1.13098), (-0.35351, 1.26970, 0.45400),
       (-0.23789, 0.86036, 0.15354), (-0.94158, 0.64552, 0.16817)], -0.18961, 0.71147)
AH = ([(-0.14318, 1.82442, -0.55187), (0.29591, 0.77564, 0.19822), (0.32177, 0.63773, 0.13164),
       (-5.37610, -0.96230, 1.47828), (16.1721, -3.29980, 3.43990)], 0.67849, -1.95537)


def _sum(f, table):
    rows, m, c = table
    x = math.log10(f)
    return sum(a * math.exp(-((x - b) / cc) ** 2) for a, b, cc in rows) + m * x + c


def k_h(f): return 10 ** _sum(f, KH)
def alpha_h(f): return _sum(f, AH)


def test_equations_reproduce_table5():
    # Table 5 of the recommendation (horizontal polarisation)
    for f, k, a in [(10, 0.01217, 1.2571), (77, 1.1320, 0.7177), (80, 1.1704, 0.7115)]:
        assert abs(k_h(f) - k) / k < 1e-3 and abs(alpha_h(f) - a) < 1e-3


def _coeffs(text, k_val):
    m = re.search(re.escape(k_val) + r"\s*\*\s*Math\.pow\(R,\s*([0-9.]+)\)", text)
    return float(k_val), float(m.group(1))


def test_project_77ghz_matches_itu():
    js = (ROOT / "docs/assets/js/physics.js").read_text()
    k, a = _coeffs(js, "1.132")
    assert abs(k - k_h(77)) < 5e-4 and abs(a - alpha_h(77)) < 5e-4


@pytest.mark.xfail(reason="physics.js uses k=0.0101, alpha=1.276 at 10 GHz; P.838-3 gives "
                          "0.01217 / 1.2571. Awaiting the owner's decision before changing site numbers.",
                   strict=True)
def test_project_10ghz_matches_itu():
    js = (ROOT / "docs/assets/js/physics.js").read_text()
    k, a = _coeffs(js, "0.0101")
    assert abs(k - k_h(10)) / k_h(10) < 0.01 and abs(a - alpha_h(10)) < 0.005
