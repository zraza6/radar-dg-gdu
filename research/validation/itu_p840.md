# Validation 2 — fog and gases at 77 GHz (ITU-R P.840-9, P.676) and an independent ITU library

**Question.** How much do fog and atmospheric gases attenuate a 77 GHz radar, and does the project
need these terms? Is the rain law confirmed by an independent implementation?

**Sources.** Recommendation ITU-R P.840-9 (08/2023), PDF fetched from itu.int on 2026-12-16.
Annex 1, eq. (1): γ = K_l(f, T)·ρ_l, with K_l from a double-Debye model, eq. (2)-(10). §1 states:
"The liquid water density in fog is typically about 0.05 g/m3 for medium fog (visibility of the order
of 300 m) and 0.5 g/m3 for thick fog (visibility of the order of 50 m)." ITU-Rpy 0.4.0 (MIT,
github.com/inigodelportillo/ITU-Rpy) was used as an independent implementation.

**Results.**

| Quantity | Value | How |
|---|---|---|
| Rain, 77 GHz H, k and α | 1.13197, 0.71768 | ITU-Rpy P.838-3, the same as `physics.js` (1.132, 0.7177) |
| γ rain at 25 mm/h | 11.405 dB/km | ITU-Rpy; the project gives 11.406 |
| K_l(77 GHz, 0 / 10 / 20 °C) | 3.537 / 3.147 / 2.713 (dB/km)/(g/m³) | our P.840-9 code = ITU-Rpy to 4 digits |
| K_l(9 GHz, 10 °C) | 0.0556 (dB/km)/(g/m³) | our P.840-9 code |
| Medium fog (0.05 g/m³), 77 GHz | 0.16 dB/km | two-way over 250 m: 0.08 dB |
| Thick fog (0.5 g/m³), 77 GHz | 1.57 dB/km | two-way over 250 m: 0.79 dB, radar range ×0.956 |
| Gases, 77 GHz, sea level, 15 °C, 7.5 g/m³ water vapour | 0.35 dB/km | ITU-Rpy P.676 (terrestrial path) |

**Decisions (2026-12-16).**
- Fog: added to the radar model (`gRadarFog` in `physics.js`). Liquid water density comes from the
  visibility through a power law that passes through the two typical points of P.840-9 (capped at
  1 g/m³). The power law is an assumption and is labelled as such. In the fog scenario (61 m
  visibility) radar goes from 250.0 m to 241.7 m. The dusty warehouse uses the fog slider for dust,
  which is not liquid water, so it gets no P.840 term.
- Gases: not added as a separate term. Clear-weather ranges are normalised to a clear-weather
  reference that already includes the atmosphere, and the change from clear to rainy air in gas
  absorption is negligible at these distances (0.35 dB/km over 250 m two-way ≈ 0.18 dB in total).
  The site should say so in the physics drawer.
- Note: ITU-Rpy reports its P.840 module as version 7, but its K_l values agree with our P.840-9
  implementation to four digits at 77 GHz.

Tests: `tests/test_itu_p840.py` (constants vs P.840-9; agreement with ITU-Rpy when installed).
