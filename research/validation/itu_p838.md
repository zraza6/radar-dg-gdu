# Validation 1 — rain attenuation coefficients vs ITU-R P.838-3

**Question.** Do the rain-attenuation coefficients used by this project match Recommendation
ITU-R P.838-3 (03/2005)?

**Method.** The recommendation's PDF (fetched from itu.int on 2026-12-16) gives equations (2)-(3)
with constants in Tables 1-4, and a quick-reference Table 5. `tests/test_itu_p838.py` implements
the equations independently, checks them against Table 5, then compares with `physics.js`.

| Frequency | Polarisation | k (P.838-3) | α (P.838-3) | γ at 25 mm/h | Used by this project |
|---|---|---|---|---|---|
| 77 GHz | H | 1.1320 | 0.7177 | 11.41 dB/km | k = 1.132, α = 0.7177 ✓ |
| 77 GHz | V | 1.1276 | 0.7073 | 10.99 dB/km | — |
| 10 GHz | H | 0.01217 | 1.2571 | 0.70 dB/km | k = 0.0101, α = 1.276 ✗ (0.61 dB/km) |
| 10 GHz | V | 0.01129 | 1.2156 | 0.57 dB/km | — |
| 9 GHz | H | 0.007535 | 1.3155 | — | marine X-band is about 9.4 GHz |

**Result.**
- 77 GHz: exact agreement with Table 5 (horizontal). The site should say "horizontal
  polarisation"; vertical gives about 4% less attenuation at 25 mm/h.
- 10 GHz: the project's values match neither polarisation of P.838-3. They are probably taken from
  an earlier version of the recommendation (not verified). The effect on the harbour scene is small
  (12 mm/h), but the citation is wrong as written.

**Proposed change (waiting for the owner):** use the P.838-3 values. Either use 10 GHz horizontal
(0.01217 / 1.2571), or compute the coefficients at the marine radar frequency with the equations.
Update the code, the test (remove the xfail) and the copy together.
