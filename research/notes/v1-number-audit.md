# v1 number audit (2026-12-16)

Every scenario's ranges and stopping distance were recomputed by running `docs/assets/js/physics.js`
(`ranges(weatherOf(s), s.target)` and `stopping(...)`). Issues found, none fixed yet:

1. **Radar always loses 3 dB, even without interference.** `ranges()` computes
   `LI = 10·log10(1 + 10^(I/10))` with `I = max(0, interf − mitigation)`. When there is no
   interference (I = 0), LI = 10·log10(2) = 3.01 dB, so every scenario's radar range is multiplied by
   10^(−3.01/40) ≈ 0.841. Example: the night pedestrian is detected at 100.9 m instead of 120 m.
   Fix idea: treat "no interference" as zero loss, or define I as an interference-to-noise ratio
   that is −∞ when absent. Every radar range shown on the scenario panels changes.
2. **Deer lesson text says "about 65 m to stop"; the code gives 51.6 m.** The deer scene is on a dry
   road (8 m/s²): 25·0.5 + 25²/16 = 51.6 m. 64.6 m is the wet-road value.
3. **Rail lesson says "about 500 m"; the code gives 578.9 m** (27.78·1 + 27.78²/1.4).
4. **X-band coefficients do not match ITU-R P.838-3** (see `research/validation/itu_p838.md`).

Also noted (known): snow attenuation applies the 77 GHz rain law to the snow slider (an
illustrative stand-in), and `linkBudget()` uses a different camera formula from `ranges()`
(0.5·min(R/40,1) vs 0.3·min(R/50,1)).

| Scenario | Camera m | LiDAR m | Radar m | Stop m | Visibility m |
|---|---|---|---|---|---|
| highway-rain | 136.8 | 68.5 | 157.4 | 93.1 | 10000 |
| night-pedestrian | 45.0 | 150.0 | 100.9 | 19.0 | 10000 |
| fog | 36.7 | 29.8 | 210.2 | 42.0 | 61.2 |
| snow | 97.5 | 56.5 | 111.7 | 72.7 | 1549.9 |
| glare | 16.5 | 126.2 | 100.9 | 19.0 | 10000 |
| occluded-child | 14.0 | 14.0 | 35.0 | 13.3 | 10000 |
| tunnel | 153.0 | 200.0 | 88.4 | 51.6 | 10000 |
| parking | 34.0 | 0.0 | 33.6 | 1.0 | 10000 |
| deer | 60.0 | 137.8 | 109.3 | 51.6 | 3936.9 |
| drone-wire | 60.4 | 25.7 | 134.5 | 23.3 | 100.6 |
| harbour | 55.7 | 90.5 | 291.9 | 65.6 | 2885.4 |
| warehouse | 51.0 | 21.1 | 42.0 | 2.1 | 129.0 |
| rail | 140.3 | 71.5 | 336.1 | 578.9 | 610.2 |

(Values with the current code, including issue 1.)
