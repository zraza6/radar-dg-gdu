# Seeing through the rain: domain-generalising radar perception

![hero](docs/img/hero.png)

**Can a radar AI trained on some sensors and conditions still work on a sensor or a weather it has never seen? And when it can't, what fixes it?**

This repo is a small but complete study of that question:

- a **physics-based FMCW radar simulator** with micro-Doppler (pedestrian limbs, bicycle spokes) and **five sensor/weather domains**;
- a **leave-one-domain-out benchmark** comparing standard training with **Gated Domain Units** (Föll et al., TMLR 2023) and with **physics-informed weather randomisation**;
- a **first-order link budget** comparing 77 GHz radar and 905 nm LiDAR in rain;
- an **animated interactive website** (`docs/`, GitHub Pages ready) with 9 driving scenarios, an AEB simulation and the trained networks running live in the browser;
- a classical **CA-CFAR** front end.

> ⚠️ All sensor data here is **simulated**. The point is a clean, controllable testbed, not a claim about real-sensor performance.

### TL;DR

- **Unseen heavy rain breaks a standard radar classifier: 66.3 %.** Rain spray spreads energy along the Doppler axis and looks like bicycle micro-Doppler, so 72 % of pedestrians and 56 % of static objects are called "cyclist".
- **Gated Domain Units help where the new domain recombines known effects** (unseen urban sensor: 85.4 → 87.9 %). They do not help in rain, where a whole component is missing from the sources. This is consistent with the paper's I.E.D. assumption.
- **Physics-informed weather randomisation of the *source* domains fixes it**: unseen rain **66.3 → 92.6 %**, worst domain **66.3 → 87.0 %**, mean **88.9 → 94.0 %**, at a cost of ~2 pp in clear weather.
- **Radar vs LiDAR (first-order physics)**: with the same 150 m clear-weather range, at 25 mm/h radar keeps ~127 m and LiDAR ~65 m (5.1 s vs 2.6 s of warning at 90 km/h). Measured studies are more nuanced (section 2).

## ▶ Interactive website

**Live:** https://zraza6.github.io/radar-dg-gdu/ (GitHub Pages, served from `/docs`)

A single-page site, designed phone first, that tells the project as a story: problem, method, proof, reach.

| Section | What you can do |
|---|---|
| **Hero** | A night street through a rainy windshield. One radar sweep clears the glass and marks the pedestrian. On desktop the rain builds as you scroll and a readout shows camera, LiDAR and radar range shrinking. |
| **Scenarios** | 13 cases on roads, in the air, at sea, indoors and on rails, each shown as a 3D diorama. Open one and **turn the scene with a finger**: rain, snow, fog, night, low sun and dust are drawn live on the 3D model as you change the weather, and the bars show each sensor's range against the stopping distance of that machine. "Good conditions" shows the favourable case. (12 scenes have a 3D model; the drone scene keeps its photo.) |
| **How a radar sees** | The radar module as a 3D model you can turn ("Turn it in 3D"), then chirp → range-Doppler map (real simulator output) → network, as a pinned three-step explainer. |
| **Lab** | The repo's simulator ported to JavaScript and the **two trained CNNs, int8, running in the browser**. Pick a target and a domain, press Run, compare the standard and the physics-trained model. |
| **CFAR** | Cell-averaging, greatest-of and ordered-statistic CFAR on a range profile with close targets and a clutter edge. |
| **Results** | The leave-one-domain-out numbers, read from `results/` at build time, with data table, confusion matrices and GDU gate usage. |
| **Physics** | Range and braking in rain and fog: the link budget of `scripts/sensor_weather.py` as an instrument. |
| **Beyond** | Vital signs from radar phase at 24, 60 and 77 GHz. |

**3D scenes.** The dioramas and 3D models are generated (Higgsfield: image, then image-to-3D) and are illustrations, not measurements; the weather on them follows the same first-order model as the bars. `scripts/models.json` lists every model, its first view and any generation that was not used.

**Design system.** `brand/tokens.json` is the single source for colours, the two self-hosted variable fonts
(Anybody, Instrument Sans), type scale, spacing, continuous (squircle) corner radii, shadows and motion curves.
`npm run tokens` writes `docs/assets/tokens.css` for the site and `video/src/tokens.ts` + `video/src/fonts.ts`
for the Remotion video. Change the font there and both follow (`tests/test_font_swap.mjs`).
Every project number on the page is written from the result files by `npm run stats`; CI fails if they drift.

**Media.** Scenario images were generated with Higgsfield and are served as local AVIF/WebP
(`scripts/build_media.py`), with the hosted originals as fallback.

```bash
npm run build          # tokens + page numbers
npm run serve          # http://localhost:8765
npm test               # tokens/numbers up to date + browser network matches PyTorch
npm run test:links     # every external source link answers
npm run qa             # screenshots at 9 widths, flags overflow and text too close to an edge
```

The browser port is tested against PyTorch (`tests/test_web_parity.cjs`): 32/32 identical predictions on a parity set.

---

## 1. Why this matters

Production ADAS uses several sensors because each one fails differently. Cameras give dense semantics but degrade at night, in glare and in heavy rain. LiDAR gives precise 3D shape. In China it is moving into mass-market cars (BYD's *God's Eye* variants with LiDAR, Li Auto standardising LiDAR across its 2025 line-up), while other makers such as XPeng dropped it in 2025 in favour of vision. Radar measures range and radial velocity directly, works in darkness and is the least affected by precipitation, but its data is sparse and noisy.

The industry is now moving radar perception **from hand-crafted point clouds to neural networks that read the radar spectrum directly**. This opens a new problem: the network depends on everything that shapes the spectrum (chirp configuration, window, noise floor, rain, interference, multipath). Every new sensor generation, vehicle or climate is a **distribution shift**.

## 2. Radar vs. LiDAR in rain: the physics

![rain range](figures/rain_range.png)

A deliberately simple model, with **both sensors normalised to the same 150 m clear-weather range** for a pedestrian-sized target:

| | 77 GHz radar | 905 nm LiDAR |
|---|---|---|
| rain attenuation | ITU-R P.838-3: γ = 1.132·R^0.7177 dB/km | ≈ 35 dB/km at 25 mm/h (survey), exponent 0.6 (Goodin et al.) |
| range law | point target, P ∝ z⁻⁴ | extended target, P ∝ z⁻² |
| extra loss | not modelled (rain clutter, wet radome) | water film on the window, 25–50 % |
| **range at 25 mm/h** | **127 m** (≈ 5.1 s at 90 km/h) | **65 m** (≈ 2.6 s) |

The wavelength explains the gap. Radar at 77 GHz uses ~4 mm waves, comparable to or larger than raindrops. LiDAR uses ~0.9 µm light, which raindrops scatter strongly.

**Nuance (important):** measured studies are more mixed than this propagation-only model. A recent pedestrian-detection study found radar's *relative* degradation in rain slightly higher than LiDAR's, while fog hurts LiDAR far more (arXiv:2405.12736). Small-aperture LiDARs can be barely affected by normal rain (Fersch et al., 2016). Rain also hurts radar in a way attenuation misses: **rain clutter**. That is exactly the failure the AI part of this repo runs into.

> Side note: *sonar* (ultrasound) is a third, different sensor, used for parking at a few metres. "Sends a signal and receives it back" describes radar, LiDAR and sonar alike; they differ in the wave used (radio, light, sound).

## 3. The simulator and the domains

Each sample is a 32 × 32 range-Doppler region of interest around one object (as after a detector + tracker). Objects are sets of point scatterers. For chirp *m*, scatterer *i* contributes `a_i · exp(j·2π·f_r,i·n + j·φ_i[m])`, where `φ_i[m]` integrates its **time-varying radial velocity**, which is what creates micro-Doppler.

| Domain | What changes | Real-world analogue |
|---|---|---|
| `A_clear` | reference sensor, 0.30 m / 0.40 m/s bins, Hann | baseline |
| `B_rain` | 5 dB attenuation + 30 spray/rain scatterers | heavy rain |
| `C_hires` | 0.20 m / 0.25 m/s, Blackman window, lower SNR | new sensor generation |
| `D_interf` | in 80 % of frames, bursts hit 10–35 % of chirps (+12 dB) | dense traffic, mutual interference |
| `E_urban` | multipath ghosts, phase noise, coarse low-cost sensor | urban canyon / cheaper hardware |

![example spectra](figures/spectra_grid.png)

## 4. Methods

**ERM**: a small CNN (3 conv blocks → 64-d feature → linear head), trained on the pooled source domains.

**Gated Domain Units (GDU)**, re-implemented after Föll, Dubatovka et al. (TMLR 2023). The paper assumes real data is a mixture of latent *invariant elementary distributions*. Here, 5 units each hold 10 learnable basis vectors whose kernel mean embedding represents one elementary distribution. For a feature *z*, the gate `β_k(z) = (1/m) Σ_j k(z, v_kj)` (RBF) weights an ensemble of per-unit heads. No domain labels are used. Simplifications vs. the paper: one GDU layer, k-means initialisation after a warm-up epoch, median-heuristic bandwidth, RKHS-cosine diversity and gate-balance regularisers.

**Physics-informed weather randomisation (`+rand`)**: we can't collect data in every weather, but we know the physics of precipitation. During training, half of the *source* samples get randomised precipitation-like clutter: 5–60 weak distributed scatterers, Doppler spread with σ = 0.3–3 m/s, random amplitude and 0–8 dB extra attenuation. The held-out rain domain is never seen; its parameters are one point inside these ranges. This is in the same spirit as corruption-based pretraining on raw radar spectra (e.g. leakage-aware spectral MAE from Bosch Research, 2026), applied here as supervised augmentation.

**Protocol**: leave-one-domain-out (train on 4, test on the 5th). Model selection only on a validation split of the source domains (no target peeking). 300 samples per class per domain, 15 epochs, AdamW + cosine schedule, 3 seeds.

## 5. Results

Accuracy on the **held-out** domain (%), mean ± std over 3 seeds, 4 classes (chance = 25 %):

| Held-out domain | ERM (standard) | Gated Domain Units | ERM + weather randomisation | GDU + weather randomisation |
|---|---|---|---|---|
| A_clear | 99.1 ± 0.6 | 99.2 ± 0.5 | 97.0 ± 0.3 | 96.9 ± 1.4 |
| B_rain | 66.3 ± 1.2 | 64.9 ± 2.5 | 92.6 ± 0.2 | 92.1 ± 0.9 |
| C_hires | 97.7 ± 0.3 | 98.4 ± 0.5 | 96.7 ± 0.4 | 96.2 ± 0.3 |
| D_interf | 95.7 ± 0.4 | 95.7 ± 0.9 | 97.0 ± 0.6 | 96.3 ± 0.6 |
| E_urban | 85.4 ± 0.7 | 87.9 ± 0.5 | 87.0 ± 3.3 | 86.1 ± 2.5 |
| **mean** | **88.9** | **89.2** | **94.0** | **93.5** |
| **worst domain** | **66.3** | **64.9** | **87.0** | **86.1** |

![results](figures/results_lodo.png)

![rain confusion](figures/rain_confusion.png)

![gates](figures/gate_usage.png)

*Mean gate weights per domain for one trained GDU model (fold: `D_interf` unseen).*

**What the numbers say:**

1. **Domain shift is real even in a simple simulator.** ERM reaches 96–99 % on its own source domains but 85 % on the unseen urban sensor and 66 % on unseen rain.
2. **Why rain fails** (confusion matrix): spray scatterers spread energy along Doppler, and the network reads that as the rotating-spoke micro-Doppler of a cyclist. No source domain contains such clutter.
3. **GDU vs ERM:** GDU gives the best single result on `E_urban` (+2.4 pp, outside the seed spread) and +0.7 pp on `C_hires`. On rain it cannot help: there is no elementary distribution to recombine. The gates also do not split by domain. Every domain uses all units in similar proportions, which matches the view that domains are *mixtures* of shared components.
4. **Weather randomisation** turns rain from the worst case into a normal one (+26 pp), lifts the worst-domain accuracy by +21 pp and the mean by +5 pp. It costs ~2 pp in clear weather and adds variance on `E_urban`. Adding GDU on top brings no further gain here: once the missing component is in the data, a plain head is enough.
5. **Take-away:** the architecture can only recombine what the data contains, and physics can supply what the data is missing. For radar that is cheap, because the physics of rain, interference and multipath is well understood.

## 6. Classical front end: CA-CFAR under interference

![CFAR](figures/cfar_scene.png)

Before any classifier, a conventional chain detects cells with a constant-false-alarm-rate detector. With mutual interference and the *same* CFAR settings, about a third of the detections disappear. Classical pipelines suffer from domain shift too.

## 7. Related work that inspired this project

- **Föll, Dubatovka et al., *Gated Domain Units for Multi-source Domain Generalization*, TMLR 2023.** The I.E.D. assumption is directly testable here. GDUs help when the new domain is a recombination of what the sources contain (`E_urban`) and cannot help when a component is missing entirely (rain clutter). Weather randomisation adds that missing component.
- **Babu, …, Föll, *Depth-Wise Probing and Pruning of the Planning Token in a Driving VLA Model*, 2026.** The paper studies how much of a large driving model is actually needed (8 of 32 layers removed within ~5 % error). A related question for small radar models: the GDU gate is very cheap (K·m kernel evaluations), so it could also act as a **run-time monitor** ("this input matches none of the elementary distributions I know") without a second network.
- **Zhang et al. (Bosch Research), *Rethinking Radar 3D Perception: Representation Learning from Raw Spectra*, 2026.** Raw spectra plus physics-aware corruption as a pretraining signal. Our weather randomisation is a tiny supervised cousin of that idea.
- **K-Radar (Paek et al., NeurIPS 2022).** A 4D radar dataset with fog, rain and snow, where 4D radar is shown to be more robust than LiDAR in adverse weather. It is the natural next step to replace simulation with real data.

## 8. Limitations

- Simulated data, small ROI classifier, 4 classes. Absolute numbers mean little; the *relative* effects are the point.
- Weather randomisation works because its ranges cover the test rain. A real system would still need real-data validation.
- The LiDAR/radar comparison is a propagation-only link budget. It ignores clutter, spray, wet radomes and software.
- The GDU here is a simplified re-implementation, not the authors' code.

## 9. Reproduce

```bash
pip install -r requirements.txt
python scripts/run_experiments.py                                   # ERM + GDU, ~25 min on 2 CPU cores
python scripts/run_experiments.py --models "erm+rand,gdu+rand" --out results/results_rand.json
python scripts/make_figures.py
python scripts/sensor_weather.py
python scripts/cfar_demo.py
python scripts/export_web_models.py && python scripts/export_web_results.py   # refresh the website's models + numbers
pytest -q tests && node tests/test_web_parity.cjs                   # physics + browser-port checks (also run in CI)
```

```
radar_dg/sim.py          FMCW simulator, object models, domains, weather randomisation
radar_dg/models.py       CNN backbone, ERM, Gated Domain Units layer
radar_dg/train.py        leave-one-domain-out training / evaluation
scripts/                 experiments, figures, LiDAR-vs-radar link budget, CFAR demo
brand/tokens.json        design tokens shared by the site and the video (+ brand/fonts/)
docs/index.html          the website (GitHub Pages: Settings → Pages → main /docs)
docs/assets/js/          site modules: hero, scenarios, lab, CFAR, results, physics, tour
docs/assets/radar.js     JS port of the simulator + int8 CNN inference
docs/assets/js/viewer3d.js  3D viewer (three.js, vendored, loaded on demand) with weather drawn in code
docs/assets/models/      3D scenes and the sensor as GLB (generated, then shrunk by scripts/build_models.mjs)
docs/assets/promo*.mp4   60-second promo film, 16:9 and 9:16 (Remotion project in video/)
docs/assets/models.js    the two trained networks (BatchNorm folded, int8)
results/                 raw JSON per run: accuracies, confusion matrices, gate usage
tests/                   physics and simulator sanity checks
```

## 10. Roadmap

- [ ] Replace simulation with real spectra (K-Radar, RADIal) and use weather / sensor / city splits as domains.
- [ ] Use GDU gate weights as an out-of-distribution score and evaluate it (AUROC) on unseen domains.
- [ ] Radar–LiDAR late fusion with a learned, weather-aware weighting.
- [ ] Quantise the classifier (int8) and measure latency on a microcontroller-class target (e.g. ESP32-S3).

## Author

**Serafim Raza**, 3rd-year student in Automation (English-taught programme), Faculty of Automation and Computer Science, Technical University of Cluj-Napoca (UTCN). Control systems, embedded systems (ESP32), biomedical signals. Feedback is very welcome.

## References

1. S. Föll, A. Dubatovka, E. Ernst, S. L. Chau, M. Maritsch, P. Okanovic, G. Thäter, J. M. Buhmann, F. Wortmann, K. Muandet. *Gated Domain Units for Multi-Source Domain Generalization.* TMLR, 2023. [arXiv:2206.12444](https://arxiv.org/abs/2206.12444)
2. H. Babu, B. Coors, C. Lang, H. Berkemeyer, T. Asfour, S. Föll. *Depth-Wise Probing and Pruning of the Planning Token in a Driving Vision-Language-Action Model.* 2026. [arXiv:2608.07361](https://arxiv.org/abs/2608.07361)
3. M. Zhang et al. (Bosch Research, Univ. Stuttgart, Univ. Freiburg). *Rethinking Radar 3D Perception: Representation Learning from Raw Spectra.* 2026. [arXiv:2611.12334](https://arxiv.org/abs/2611.12334)
4. D.-H. Paek, S.-H. Kong, K. T. Wijaya. *K-Radar: 4D Radar Object Detection for Autonomous Driving in Various Weather Conditions.* NeurIPS Datasets & Benchmarks, 2022. [arXiv:2206.08171](https://arxiv.org/abs/2206.08171)
5. ITU-R P.838-3. *Specific attenuation model for rain for use in prediction methods.* 2005.
6. Y. Zhang et al. *Perception and Sensing for Autonomous Vehicles Under Adverse Weather Conditions: A Survey.* [arXiv:2112.08936](https://arxiv.org/abs/2112.08936)
7. C. Goodin et al. *Predicting the Influence of Rain on LIDAR in ADAS.* Electronics 8(1):89, 2019.
8. *Predicting the Influence of Adverse Weather on Pedestrian Detection with Automotive Radar and Lidar Sensors.* [arXiv:2405.12736](https://arxiv.org/abs/2405.12736)
9. *DeepHybrid*: deep learning on automotive radar spectra and reflections for object classification (ROIs cut from the range-Doppler spectrum after CFAR, as in this repo). [arXiv:2202.08519](https://arxiv.org/abs/2202.08519)

```bibtex
@article{foll2023gdu,
  title   = {Gated Domain Units for Multi-Source Domain Generalization},
  author  = {F{\"o}ll, Simon and Dubatovka, Alina and Ernst, Eugen and Chau, Siu Lun and Maritsch, Martin
             and Okanovic, Patrik and Th{\"a}ter, Gudrun and Buhmann, Joachim M. and Wortmann, Felix and Muandet, Krikamol},
  journal = {Transactions on Machine Learning Research},
  year    = {2023}
}
```
