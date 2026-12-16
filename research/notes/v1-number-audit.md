# v1 number audit (2026-12-16)

Every scenario's ranges and stopping distance were recomputed by running `docs/assets/js/physics.js`
(`ranges(weatherOf(s), s.target)` and `stopping(...)`). Issues found. **All fixed on v2 on 2026-12-16 with the owner's approval** (see the end of this note):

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

## Fixes (2026-12-16)

- Issue 1: no loss when `interf` is 0; interference still raises the noise floor when present.
- Issue 4: X-band uses ITU-R P.838-3 Table 5, 9 GHz, horizontal.
- Issues 2 and 3, plus three more text issues found while fixing:
  - snow: "three times the distance to stop" — the model gives 2.2 times (72.7 m vs 33.3 m dry);
  - harbour: "a ferry needs hundreds of metres to stop" — the model gives 65.6 m at 22 km/h with
    the assumed 0.35 m/s²;
  - tunnel: "mitigation recovers most of the range" — it recovers about half (88 → 167 m of 250 m);
  - fog: "60 m of visibility" was hand-typed (the model gives 61.2 m).
  These texts now use placeholders filled from the model (`fillText` in `physics.js`).
  `tests/test_scene_texts.mjs` fails if a hand-typed number appears in a scenario text.
- After fix 2, "low beams reach less than the stopping distance" was no longer true (camera 60 m >
  stop 51.6 m); the deer lesson was reworded ("a thin margin").

New values with the fixes:

| Scenario | Camera m | LiDAR m | Radar m | Stop m |
|---|---|---|---|---|
| highway-rain | 136.8 | 68.5 | 179.6 | 93.1 |
| night-pedestrian | 45.0 | 150.0 | 120.0 | 19.0 |
| fog | 36.7 | 29.8 | 250.0 | 42.0 |
| snow | 97.5 | 56.5 | 131.6 | 72.7 |
| glare | 16.5 | 126.2 | 120.0 | 19.0 |
| occluded-child | 14.0 | 14.0 | 35.0 | 13.3 |
| tunnel | 153.0 | 200.0 | 88.4 | 51.6 |
| parking | 34.0 | 0.0 | 40.0 | 1.0 |
| deer | 60.0 | 137.8 | 130.0 | 51.6 |
| drone-wire | 60.4 | 25.7 | 160.0 | 23.3 |
| harbour | 55.7 | 90.5 | 347.2 | 65.6 |
| warehouse | 51.0 | 21.1 | 50.0 | 2.1 |
| rail | 140.3 | 71.5 | 391.9 | 578.9 |

Still open (not number errors, but claims to check in research): "Radar can partly see under parked
cars through multipath" (occluded child) needs a verified source or a "hypothesis" label; the radar
range in fog equalled the clear-air range; fixed on 2026-12-16 with an ITU-R P.840-9 term (see
`research/validation/itu_p840.md`).
