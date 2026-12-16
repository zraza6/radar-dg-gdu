# Improvement plan from the GitHub survey

_2026-12-16. Ranked by value to the project divided by effort. Effort: S < 1 day, M 2–4 days,
L a week or more. Status: proposed unless marked. Every repository named here was evaluated in
`github_survey.md`; licences there._

| # | Proposal | Builds on | Effort | Value | Status |
|---|---|---|---|---|---|
| P-01 | Independent propagation check and the missing fog and gas terms at 77 GHz | ITU-Rpy (MIT) | S | high | done 2026-12-16 |
| P-02 | Test-time BatchNorm adaptation and TENT on the unseen domains | test-time-adaptation (MIT) | S | high | proposed |
| P-03 | OOD score: "is this patch from weather the model never saw?" (AUROC, FPR95) | pytorch-ood (Apache-2.0), OpenOOD protocol | S–M | high | proposed |
| P-04 | DomainBed-style baselines: CORAL, MMD, GroupDRO, IRM, VREx, MixStyle | DomainBed, Dassl (MIT) | M | high | proposed |
| P-05 | DSP cross-check test: our range/Doppler FFT and CFAR vs an independent implementation | OpenRadar (Apache-2.0) | S | medium | proposed |
| P-06 | Fix the weak LiDAR rain anchor; LiDAR fog/snow model with near-range backscatter | LiDAR_fog_sim / LiDAR_snow_sim (ideas only, CC BY-NC) | M | high | proposed |
| P-07 | CI: performance budget, accessibility checks, MATLAB tests | lighthouse-ci, axe-core, setup-matlab | S | medium | proposed |
| P-08 | Kalman/TTC cross-check of the MATLAB experiment in Python | filterpy (MIT) | S | medium | proposed |
| P-09 | Sim-to-real sanity check on real range-Doppler maps (clear weather) | CARRADA (CC BY-NC-SA) | M–L | high | proposed |
| P-10 | Real weather evaluation: LODO over K-Radar weather conditions | K-Radar (CC BY-NC-ND) | L | very high | proposed |

The web engine libraries (three-mesh-bvh, troika-three-text, KaTeX pre-rendering, d3 modules) are
part of the v2 engine work rather than separate proposals.

---

### P-01 Independent propagation check, fog and gases at 77 GHz
What it gives: a third-party implementation of ITU-R P.838-3, P.840 and P.676. Today the radar
model has no fog term, so the fog scenario shows radar at its clear-air range.
Change: `research/validation/itu_rpy.md`, a test that compares `physics.js` with ITU-Rpy (dev
dependency only, not shipped), and a small fog term in `physics.js` if it is not negligible at
scene distances.
Acceptance: the agreement is tested; the fog term and its size are documented.

### P-02 Test-time adaptation on unseen weather
What it gives: the CNN uses BatchNorm2d (checked in `radar_dg/models.py`), so recomputing BN
statistics on the unseen domain's unlabeled patches (and TENT entropy minimisation) is a cheap,
well-known baseline that may recover part of the rain gap without retraining.
Change: `radar_dg/tta.py`, `scripts/run_tta.py`, `results/results_tta.json`, a row in the results table.
Acceptance: mean ± std over the same three seeds; no access to test labels.

### P-03 OOD detection
What it gives: a measure of when the model is likely wrong on an unseen domain, using softmax
confidence, energy and Mahalanobis scores, plus GDU gate statistics.
Change: `scripts/run_ood.py`, `results/results_ood.json` (AUROC and FPR95 per held-out domain).
Acceptance: the OpenOOD-style metrics are reported with mean ± std.

### P-04 Stronger generalisation baselines
What it gives: the standard comparison a reviewer expects. ERM is a strong baseline when it is
tuned fairly (Gulrajani and Lopez-Paz, ICLR 2021).
Change: the losses ported with MIT attribution into `radar_dg/dg_losses.py`; training-domain
validation model selection (already used) documented.
Acceptance: the results table gains rows with mean ± std.

### P-05 DSP cross-check
Change: `tests/test_dsp_crosscheck.py` comparing our FFT bin and CFAR detections with an
independent implementation on point targets (a dev dependency or a vendored function with attribution).

### P-06 LiDAR weather model
What it gives: the 35 dB/km at 25 mm/h anchor turns out to be weakly supported (see
`sources.json`). Find a primary 905 nm rain measurement or relabel the anchor as assumed; add
near-range backscatter returns in fog and rain (ideas from the CC BY-NC simulators, reimplemented).

### P-07 CI quality gates
Change: a Lighthouse CI job with a script budget, axe checks in Playwright, and a MATLAB job
(continue-on-error until it is green).

### P-08 TTC cross-check
Change: a Python reimplementation of `matlab/experiments/tracking_ttc.m` with filterpy, and a test
that compares the two.

### P-09 CARRADA sim-to-real
Change: `scripts/prepare_carrada.py` (download instructions only, nothing committed), 32×32
range-Doppler patches around annotated objects, evaluation of the trained models, a clearly
labelled "real data" panel. Risk: about 23 GB download; class and resolution mismatch.

### P-10 K-Radar weather LODO
Change: `scripts/prepare_kradar.py` for selected sequences, patches from the Doppler tensors,
domains by weather label, the same protocol. Risk: the full tensors are only on the KAIST server or
by disk; the volume is large. The licence allows research use without redistribution.
