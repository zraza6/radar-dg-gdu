# GitHub survey — what could make this project substantially better

_Run on 2026-12-16. Method: 80 logged queries (`github_queries.txt`) over 13 areas, top 30 results
per query by stars → 1631 unique repositories (`github_candidates.json`); 62 named candidates checked
(`github_named.json`); 64 repositories evaluated in detail (README and licence read, six-criterion
rubric); 157 more listed from metadata only. Data: `github_survey.json`._

Limits of this run: the GitHub API for repositories not attached to this session is blocked, so
metadata comes from the search endpoint and READMEs from raw.githubusercontent.com. Several dataset
sites were blocked by the network proxy, so some dataset terms are "unknown" and must be re-read
before any download. Star counts are what search reported (one, `microsoft/onnxruntime`, is
inconsistent with the project's size and is flagged).

## Top picks

| Area | Pick | Verdict | Why it matters here |
|---|---|---|---|
| Real data, weather | kaist-avelab/K-Radar | adopt (later) | The only candidate with Doppler tensors, per-sequence weather labels (fog, rain, sleet, snow) and sedan / pedestrian / bicycle classes. Dataset CC BY-NC-ND (read in its readme.md): research use, no redistribution. Heavy: the full Doppler tensors are only on the KAIST server or by disk. |
| Real data, first step | valeoai/carrada_dataset | adopt | Range-Doppler maps with exactly car / pedestrian / cyclist, one download; clear weather only, so a sim-to-real sanity check before K-Radar. Code GPL-3.0 (read); dataset CC BY-NC-SA 4.0 (agent report, re-read before download). |
| Propagation | inigodelportillo/ITU-Rpy | adopt | MIT. Independent ITU-R implementation: P.838-3 (rain), P.840 (fog/cloud), P.676 (gases). Confirmed in this session: it returns k = 1.13197, α = 0.71768 at 77 GHz, the project's values. |
| Generalisation | facebookresearch/DomainBed | adapt | Archived but still the reference protocol: add CORAL, MMD, GroupDRO, IRM, VREx baselines; report training-domain validation selection. |
| OOD | kkirchheim/pytorch-ood | adopt | Apache-2.0; MSP, energy, Mahalanobis detectors and AUROC / FPR95 for "is this patch from an unseen domain?". |
| Test-time | mariodoebler/test-time-adaptation | adapt | MIT; BatchNorm adaptation and TENT. The project's CNN uses BatchNorm2d (checked), so these apply directly. |
| DSP cross-check | PreSenseRadar/OpenRadar | adapt | Apache-2.0; range/Doppler FFT and CFAR to cross-check the simulator in a test. |
| LiDAR weather | MartinHahner/LiDAR_fog_sim, SysCV/LiDAR_snow_sim | adapt (ideas only) | CC BY-NC 4.0: take the physical models (extinction + near-range backscatter; snow particles with beam occlusion), not the code. |
| Tracking | rlabbe/filterpy | adopt | MIT; Python Kalman filter to cross-check the MATLAB TTC experiment. |
| 3D scenes | gkjohnson/three-mesh-bvh, protectwise/troika | adopt | MIT; BVH ray casting for the LiDAR scene, crisp SDF labels; both work with vendored three.js through an import map. |
| Formulas, charts | KaTeX, d3 modules | adopt / adapt | KaTeX pre-rendered at build time (no runtime JS); only d3-scale, d3-shape, d3-axis. |
| Film | remotion-dev/remotion | adopt (already used) | Its free licence covers individuals. |
| Quality | GoogleChrome/lighthouse-ci, dequelabs/axe-core | adopt | Performance budget and WCAG checks in CI. |
| MATLAB | matlab-actions/setup-matlab | adopt | BSD-3; lets CI run the MATLAB tests on a public repository. |

Rejected for this project (reasons in the table): React Three Fiber (needs React and a build step),
TensorFlow.js (overlaps the tested int8 engine, heavy), ZF 4D radar dataset (data never released),
glTF sample assets (no relevant content).

<!-- generated below: python research/tools/github_report.py -->

Counts: {'queries': 80, 'unique_search_results': 1631, 'named_checked': 62, 'evaluated': 66, 'triaged': 157}

Scores: relevance, quality, health, licence fit, integration cost, evidence (0-3 each; total of 18).

## Evaluated repositories (README and licence read)

| Repository | Verdict | Score | Licence | What it would change |
|---|---|---|---|---|
| [kkirchheim/pytorch-ood](https://github.com/kkirchheim/pytorch-ood) | **adopt** | 17 (3 3 3 3 3 2) | apache-2.0 | Add a script that wraps each trained ERM/GDU model in pytorch-ood detectors (MSP, Energy, Mahalanobis) and uses OODMetrics to report AUROC/FPR@95 for in-domain vs held-out-domain range-Doppler patches. |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | **adopt** | 17 (3 3 3 3 3 2) | mit | Build rain (InstancedMesh), height fog, bloom/tone mapping (UnrealBloomPass+OutputPass) and labels (CSS2DRenderer) only from r171's own examples/jsm addons, and lazy-load each scene's module so first load is not much mor |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | **adopt** | 17 (3 3 3 3 3 2) | mpl-2.0 | Add a Playwright + axe-core test that loads every page (including reduced-motion mode) and fails CI on WCAG 2.2 AA violations, such as missing labels on timeline scrubbers. |
| [inigodelportillo/ITU-Rpy](https://github.com/inigodelportillo/ITU-Rpy) | **adopt** | 16 (3 3 2 3 3 2) | mit | Add ITU-Rpy as an optional test dependency so tests/test_itu_p838.py also compares the project's 77 GHz k=1.132, alpha=0.7177 against itur's P.838-3, and add fog (P.840 K_l(77 GHz, T) x liquid water content) and P.676 ga |
| [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | **adopt** | 16 (3 3 3 3 2 2) | mit | Lazy-load three-mesh-bvh in the LiDAR scene only, call computeBoundsTree on scene geometry, and cast the scan pattern with firstHitOnly so per-frame ray counts at real LiDAR resolution stay interactive. |
| [GoogleChrome/lighthouse-ci](https://github.com/GoogleChrome/lighthouse-ci) | **adopt** | 16 (3 3 3 3 3 1) | apache-2.0 | Add a GitHub Actions job running lhci autorun on the built Pages folder, with resource-summary assertions (script <= 180 kB transfer) and accessibility >= 0.95. |
| [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | **adopt** | 16 (2 3 3 3 3 2) | mit | Vendored 2026-12-16: smooth scrolling on desktop pages, synced with ScrollTrigger; off with reduced motion. |
| [rlabbe/filterpy](https://github.com/rlabbe/filterpy) | **adopt** | 15 (3 2 2 3 3 2) | mit | Add a Python test that runs filterpy's KalmanFilter with the same constant-velocity model and noise settings as matlab/experiments/tracking_ttc.m on a shared range track and checks the TTC estimates agree. |
| [matlab-actions/setup-matlab](https://github.com/matlab-actions/setup-matlab) | **adopt** | 15 (3 3 3 3 3 0) | bsd-3-clause | Add a job to .github/workflows/tests.yml using setup-matlab@v3 and run-build@v3 to run matlab/buildfile.m on every push (free if the repository is public). |
| [protectwise/troika](https://github.com/protectwise/troika) | **adopt** | 15 (3 3 3 3 2 1) | mit | Use troika-three-text (vendored with its 4 dependencies via an import map, lazy-loaded) for in-scene distance and speed labels that need depth occlusion, and keep CSS2DRenderer for simple screen-space callouts. |
| [KaTeX/KaTeX](https://github.com/KaTeX/KaTeX) | **adopt** | 15 (3 3 3 3 2 1) | mit | Pre-render every formula once with katex.renderToString (MathML+HTML output committed into the pages) and ship only katex.min.css + fonts, so formulas cost no first-load JS. |
| [kaist-avelab/K-Radar](https://github.com/kaist-avelab/K-Radar) | **adopt** | 14 (3 2 3 2 1 3) | none (no root LICENSE file; README states code Apache-2.0) | BEST FIRST REAL-DATA WEATHER EXPERIMENT: add a fetch script that pulls 1-2 sequences each of normal/rain/sleet/fog/snow (from description.txt) off the KAIST server, collapse each labelled object's DRAE tensor over azimut |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | **adopt** | 14 (3 3 3 2 2 1) | other (Remotion License) | Build the landscape film as a separate Remotion project that imports the same scene modules and drives them through a pure renderAt(frame) function, so the film and the website's frame-by-frame mode share one determinist |
| [greensock/GSAP](https://github.com/greensock/GSAP) | **adopt** | 13 (2 3 3 2 2 1) | other (GreenSock Standard 'no charge' licence) | Vendored 2026-12-16 (owner's request): camera blends and scroll-linked reveals; see .claude/skills/web-motion. |
| [georgealways/lil-gui](https://github.com/georgealways/lil-gui) | **adopt** | 13 (2 3 2 3 3 0) | mit | Use the lil-gui copy already vendored with three r171 for a dev-only (?debug) panel that tunes rain rate, fog density and bloom, so no new dependency is added. |
| [valeoai/carrada_dataset](https://github.com/valeoai/carrada_dataset) | **adopt** | 11 (2 2 1 2 2 2) | gpl-3.0 | Cheapest clear-weather sim-to-real sanity check before K-Radar: wget the 23GB tarball locally, crop 32x32 patches around annotated RD centres (car/pedestrian/cyclist + empty cells as static) and test the sim-trained CNN  |
| [d3/d3](https://github.com/d3/d3) | **adapt** | 16 (3 3 3 3 2 2) | isc | Vendor only d3-scale, d3-shape and d3-axis as ES modules and draw the LODO results and range-Doppler colour bars as hand-built SVG, lazy-loaded below the fold. |
| [facebookresearch/DomainBed](https://github.com/facebookresearch/DomainBed) | **adapt** | 15 (3 3 1 3 2 3) | mit | Port CORAL, MMD, GroupDRO and IRM (and VREx) from domainbed/algorithms.py with MIT attribution into the project's leave-one-domain-out loop, and report results under training-domain validation as the primary selection ru |
| [mariodoebler/test-time-adaptation](https://github.com/mariodoebler/test-time-adaptation) | **adapt** | 15 (2 3 2 3 2 3) | mit | Add BN-statistics adaptation and TENT on the held-out domain as test-time baselines in the leave-one-domain-out table, adapted from this repo with attribution, if the CNN uses BatchNorm. |
| [PreSenseRadar/OpenRadar](https://github.com/PreSenseRadar/OpenRadar) | **adapt** | 13 (3 2 1 3 3 1) | apache-2.0 | Add a pytest that runs the same synthetic chirp cube through OpenRadar's range_processing/Doppler and CFAR functions and through radar_dg/sim.py + scripts/cfar_demo.py, asserting matching peak bins and detections. |
| [MartinHahner/LiDAR_fog_sim](https://github.com/MartinHahner/LiDAR_fog_sim) | **adapt** | 13 (3 2 2 1 2 3) | cc-by-nc-4.0 | Reimplement (not copy) the paper's model in the browser LiDAR scene: two-way Beer-Lambert attenuation exp(-2*alpha*R) with alpha from a visibility/MOR slider, rays dropped when received power falls below threshold, and n |
| [SysCV/LiDAR_snow_sim](https://github.com/SysCV/LiDAR_snow_sim) | **adapt** | 13 (3 2 2 1 2 3) | cc-by-nc-4.0 | Add a snow mode to the browser LiDAR ray-caster that places particles at a density derived from snowfall rate and lets each beam be partially occluded by the nearest particle, citing Hahner et al. CVPR 2022 and writing t |
| [KaiyangZhou/Dassl.pytorch](https://github.com/KaiyangZhou/Dassl.pytorch) | **adapt** | 13 (2 2 0 3 3 3) | mit | Insert a MixStyle layer (adapted from dassl/modeling/ops/mixstyle.py with attribution) after the first conv block of the 32x32 CNN as one extra DG baseline alongside GDU and weather randomisation. |
| [Xiangyu-Gao/Raw_ADC_radar_dataset_for_automotive_object_detection](https://github.com/Xiangyu-Gao/Raw_ADC_radar_dataset_for_automotive_object_detection) | **adapt** | 12 (2 2 2 2 2 2) | mit | Use config.py chirp parameters and a few ADC frames to cross-check the simulator's range-Doppler and micro-Doppler output (same TI-style chirp-sequence radar) and as a clear-weather real test set, without committing data |
| [Xiangyu-Gao/mmWave-radar-signal-processing-and-microDoppler-classification](https://github.com/Xiangyu-Gao/mmWave-radar-signal-processing-and-microDoppler-classification) | **adapt** | 12 (3 2 1 2 2 2) | mit | Run the three template captures (pms/bms/cms) through the project's MATLAB +rdg range-Doppler and micro-Doppler path and the trained CNN as a small real-data sanity check of the car/pedestrian/cyclist classes, citing the |
| [Jingkang50/OpenOOD](https://github.com/Jingkang50/OpenOOD) | **reference** | 15 (2 3 3 3 1 3) | mit | Follow OpenOOD v1.5's protocol (AUROC and FPR@95 on near vs far OOD) when reporting how well the classifier flags held-out-domain patches, citing it. |
| [utiasASRL/pyboreas](https://github.com/utiasASRL/pyboreas) | **reference** | 14 (1 3 3 2 2 3) | bsd-3-clause | Cite as all-weather scanning-radar dataset; no RD data so no experiment. |
| [Armorhtk/awesome-mmwave-radar-perception](https://github.com/Armorhtk/awesome-mmwave-radar-perception) | **reference** | 14 (2 2 3 3 3 1) | cc0-1.0 | Use to update the related-work section and check for post-2024 RD/ADC adverse-weather datasets. |
| [dstl/Stone-Soup](https://github.com/dstl/Stone-Soup) | **reference** | 14 (2 3 3 3 1 2) | mit | Use Stone Soup's OSPA/track metrics as the reference if TTC evaluation grows to multiple targets; otherwise cite only. |
| [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | **reference** | 14 (2 3 3 3 1 2) | mit | Export the CNN to ONNX, quantise with onnxruntime's static int8 tools in Python, and add it as a third reference in the parity tests (PyTorch vs ORT-int8 vs hand-written JS int8) without shipping ORT to the site. |
| [radarsimx/radarsimpy](https://github.com/radarsimx/radarsimpy) | **reference** | 13 (3 3 3 1 2 1) | gpl-3.0 | Use it only as an optional offline cross-check: simulate one or two point targets with the project's 77 GHz chirp parameters and compare range/Doppler bin positions, noise floor and CA/OS-CFAR detections against radar_dg |
| [carla-simulator/carla](https://github.com/carla-simulator/carla) | **reference** | 13 (2 3 3 2 0 3) | mit | Cite CARLA in related work as the heavyweight alternative to the project's own lightweight simulator, without integrating it. |
| [thuml/Transfer-Learning-Library](https://github.com/thuml/Transfer-Learning-Library) | **reference** | 13 (2 3 1 3 2 2) | mit | Use TLlib's IRM/VREx/GroupDRO/CORAL implementations as a second reference when checking the ported DomainBed losses give the same values on a toy batch. |
| [rlabbe/Kalman-and-Bayesian-Filters-in-Python](https://github.com/rlabbe/Kalman-and-Bayesian-Filters-in-Python) | **reference** | 13 (2 3 1 3 3 1) | cc-by-4.0 | Cite chapters on the constant-velocity Kalman filter in the website's tracking/TTC explainer, linking readers to a free source. |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | **reference** | 13 (2 3 3 3 1 1) | zlib | Keep three's UnrealBloomPass + OutputPass (only a few kB) for bloom and ACES/AgX tone mapping; move to postprocessing (import map 'three' -> vendored r171, lazy-loaded) only if several merged effects (SMAA, DoF) become n |
| [observablehq/plot](https://github.com/observablehq/plot) | **reference** | 13 (2 3 3 3 1 1) | isc | Concise grammar-of-graphics charts on top of d3. plot.umd.min.js is 69 kB gzip and needs d3 (92 kB gzip) loaded separately, about 160 kB together. |
| [ZhangAoCanada/RADDet](https://github.com/ZhangAoCanada/RADDet) | **reference** | 12 (2 2 1 3 2 2) | mit | Optional second clear-weather cross-dataset test (most permissive licence of the set) if CARRADA results need confirming on a different radar setup. |
| [nutonomy/nuscenes-devkit](https://github.com/nutonomy/nuscenes-devkit) | **reference** | 12 (1 3 3 1 1 3) | other (Apache-2.0 text) | Cite only as the reason radar point clouds are a poor fit for patch-level Doppler classification. |
| [tudelft-iv/view-of-delft-dataset](https://github.com/tudelft-iv/view-of-delft-dataset) | **reference** | 12 (1 3 3 1 1 3) | other | Cite for real VRU radar statistics (pedestrian/cyclist Doppler per point) in the related-work table. |
| [TUMFTM/truckscenes-devkit](https://github.com/TUMFTM/truckscenes-devkit) | **reference** | 12 (1 3 3 1 1 3) | other (Apache-2.0 text) | Cite as largest 4D radar dataset with condition tags. |
| [ZHOUYI1023/awesome-radar-perception](https://github.com/ZHOUYI1023/awesome-radar-perception) | **reference** | 12 (2 2 2 1 3 2) | none | Cite the review and use its Pre-CFAR dataset table to justify the CARRADA/K-Radar choice. |
| [valeoai/RADIal](https://github.com/valeoai/RADIal) | **reference** | 11 (2 2 2 1 1 3) | none | Cite as the standard raw-ADC HD-radar benchmark in related work; do not reuse code or data until a licence is stated. |
| [kopytjuk/python-fmcw](https://github.com/kopytjuk/python-fmcw) | **reference** | 11 (2 2 1 3 3 0) | mit | Cite it beside the website's FMCW formula panel as a readable derivation of beat frequency and Doppler for chirp-sequence modulation. |
| [astra-vision/rain-rendering](https://github.com/astra-vision/rain-rendering) | **reference** | 11 (2 2 1 2 1 3) | apache-2.0 | Cite Tremblay et al. for the camera-rain panel and borrow the idea that streak length follows drop fall speed times exposure time when drawing rain particles in three.js. |
| [yizhou-wang/RODNet](https://github.com/yizhou-wang/RODNet) | **reference** | 10 (1 2 1 2 1 3) | mit | Cite in related work as cross-modally supervised RA-map detection. |
| [yanglei18/V2X-Radar](https://github.com/yanglei18/V2X-Radar) | **reference** | 10 (1 2 2 1 1 3) | mit | Cite as recent 4D radar dataset with rain; no RD experiment possible. |
| [pmndrs/drei](https://github.com/pmndrs/drei) | **reference** | 10 (1 2 3 3 1 0) | mit | Read drei's shader sources (e.g. Sparkles, Cloud) as recipes when hand-writing rain and fog shaders in vanilla three, with MIT attribution if code is copied. |
| [marcelsheeny/radiate_sdk](https://github.com/marcelsheeny/radiate_sdk) | **reference** | 9 (2 2 1 1 2 1) | mit | Cite as the main real adverse-weather radar dataset and explain that its lack of Doppler rules it out for the RD classifier. |
| [azinke/coloradar](https://github.com/azinke/coloradar) | **reference** | 9 (1 2 1 2 2 1) | mit | Point to it if the MATLAB/Python DSP track needs real cascaded-radar ADC to validate angle FFT code. |
| [velatkilic/LISA](https://github.com/velatkilic/LISA) | **reference** | 9 (3 1 0 1 2 2) | gpl-3.0 | Cite LISA as the basis for driving LiDAR rain attenuation from the same rain-rate slider used for radar (Mie extinction from a drop-size distribution), implemented independently. |
| [mrnabati/CenterFusion](https://github.com/mrnabati/CenterFusion) | **reference** | 9 (1 2 0 3 0 3) | mit | Cite in related work as an example of radar-camera fusion in the fusion explainer scene. |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | **reference** | 9 (1 2 3 1 1 1) | other | Reference only: the site has no React; single effects may be ported to vanilla JS with the notice kept. |
| [TJRadarLab/TJ4DRadSet](https://github.com/TJRadarLab/TJ4DRadSet) | **reference** | 8 (1 2 2 1 0 2) | mit | List in related-work dataset table only. |
| [TUMFTM/RadarGNN](https://github.com/TUMFTM/RadarGNN) | **reference** | 8 (1 2 2 1 0 2) | gpl-3.0 | Cite for the invariance ablation (translation invariance helps) as related evidence on robustness design. |
| [jgiroux8/T_FFTRadNet](https://github.com/jgiroux8/T_FFTRadNet) | **reference** | 4 (1 0 1 0 0 2) | none | Cite the learned complex-DFT front end as an alternative to fixed FFT preprocessing. |
| [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | **watch** | 14 (1 3 3 3 3 1) | mit | glTF 2.0 SDK/CLI: optimise, compress (Draco/Meshopt/KTX2), dedupe, simplify glTF files. |
| [espressif/esp-tflite-micro](https://github.com/espressif/esp-tflite-micro) | **watch** | 13 (2 3 3 3 1 1) | apache-2.0 | If ESP32-S3 work starts, compare a TFLite-Micro int8 build of the CNN against the hand-written int8 kernels for latency and parity. |
| [espressif/esp-dl](https://github.com/espressif/esp-dl) | **watch** | 13 (2 3 3 3 1 1) | mit | If ESP32-S3 deployment starts, export the CNN to ONNX, quantise with ESP-PPQ to w8a8 and check its outputs against the existing int8 parity tests. |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | **watch** | 10 (2 3 1 3 1 0) | mit | TypeScript generator-based animation for explainer videos (mainly 2D canvas), with an editor and frame-exact export. |
| [theatre-js/theatre](https://github.com/theatre-js/theatre) | **watch** | 7 (2 2 0 2 1 0) | apache-2.0 | Motion-design sequencer with a visual keyframe editor and three.js integration; sequence position can be set directly (scrubbable). Maintained? Last public push 2024-08-14, npm @theatre/core and studio 0.7.2 both 2024-05 |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | **reject** | 11 (1 3 3 3 0 1) | mit | React renderer for three.js. Needs React and in practice a JSX build step. |
| [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | **reject** | 9 (0 2 3 2 2 0) | none reported (per-asset) | Sample glTF models for testing glTF features. |
| [tensorflow/tfjs](https://github.com/tensorflow/tfjs) | **reject** | 8 (1 2 1 3 0 1) | apache-2.0 | In-browser ML with WebGL/WASM/WebGPU backends. |
| [snail-radar/dataset_tools](https://github.com/snail-radar/dataset_tools) | **reject** | 7 (0 1 2 2 1 1) | bsd-3-clause | Rosbag/folder converters, visualiser and calibration for the Snail-Radar 4D radar SLAM/localization dataset. |
| [merlresearch/radar-detection-transformer](https://github.com/merlresearch/radar-detection-transformer) | **reject** | 6 (0 2 1 0 0 3) | agpl-3.0 | RETR: DETR-style multi-view radar detector for indoor human perception on the MMVR dataset (Zenodo). |
| [ZF4DRadSet/ZF-4DRadar-Dataset](https://github.com/ZF4DRadSet/ZF-4DRadar-Dataset) | **reject** | 0 (0 0 0 0 0 0) | none | Announcement of 7,000 frames ZF FRGen21 4D radar + camera + lidar, classes Car, Bicycle, Pedestrian, Truck_Bus. |

## Triaged from search metadata only (not read, no verdict)

| Repository | Areas | Stars | Last push | Licence | Note |
|---|---|---|---|---|---|
| junzhang2016/NTU4DRadLM | A | 194 | 2024-03-22 | mit |  |
| jettbrains/-L- | A | 179 | 2021-08-18 | gpl-3.0 |  |
| yizzfz/MiliPoint | AE | 132 | 2024-05-24 | mit |  |
| kaist-avelab/K-Radar_V1 | A | 115 | 2023-01-16 | none | no licence detected (all rights reserved: reference only) |
| phish-tech/mmWave-Heartbeat-Dataset-Preprocessing-Toolbox- | AK | 68 | 2026-04-15 | mit |  |
| aimlab-koreauniv/mmWave-dataset | A | 60 | 2022-02-22 | gpl-2.0 |  |
| radar-lab/autolabelling_radar | AF | 53 | 2022-01-23 | mit |  |
| snail-radar/snail-radar.github.io | A | 40 | 2026-12-13 | mit |  |
| liynjy/FMCW-Radar-Simulator | B | 101 | 2022-02-13 | none | no licence detected (all rights reserved: reference only) |
| IMS-AS-LUH/sar-sim | B | 95 | 2024-03-19 | none | no licence detected (all rights reserved: reference only) |
| dbekaert/RAiDER | B | 93 | 2026-12-15 | apache-2.0 |  |
| pyapril/pyapril | B | 90 | 2023-12-10 | gpl-3.0 |  |
| Tkwer/RadarStream | B | 74 | 2026-09-03 | other |  |
| jman4162/Phased-Array-Antenna-Model | B | 72 | 2026-11-30 | mit |  |
| liynjy/FMCW-2T4R-SIM-MUSIC | B | 58 | 2021-04-28 | none | no licence detected (all rights reserved: reference only) |
| thomaswengerter/FMCW_Radar_Target_Simulator | BK | 50 | 2022-08-18 | mit |  |
| ruslanmasinjila/AWR-1642-CNN-LSTM | B | 43 | 2019-05-08 | none | no licence detected (all rights reserved: reference only) |
| gems-uff/pypofacets | B | 40 | 2026-10-28 | mit |  |
| antsfamily/iprs | B | 36 | 2021-08-21 | none | no licence detected (all rights reserved: reference only) |
| NTIA/p528 | C | 39 | 2026-11-24 | other |  |
| Hongtai-Yuan/WeatherGuard-Go2 | C | 22 | 2026-10-28 | none | no licence detected (all rights reserved: reference only) |
| lyuxianqiang/RainyScape | C | 15 | 2024-08-19 | none | no licence detected (all rights reserved: reference only) |
| LinkClinton/rainbow-renderer | C | 13 | 2022-09-29 | none | fewer than 15 stars; no licence detected (all rights reserved: reference only) |
| NTIA/p528-gui | C | 9 | 2026-11-24 | other | fewer than 15 stars |
| mmohamed28/Clear2Fog | C | 7 | 2026-08-13 | mit | fewer than 15 stars |
| vbruder/RainCL | C | 7 | 2014-04-29 | none | fewer than 15 stars; no licence detected (all rights reserved: reference only) |
| HuxleyW/ITU-R-P.618 | C | 7 | 2025-06-28 | none | fewer than 15 stars; no licence detected (all rights reserved: reference only) |
| NTIA/p2108 | C | 6 | 2026-11-24 | other | fewer than 15 stars |
| KunaCornejo/Rain-Attenuation-Prediction | C | 6 | 2020-10-17 | none | fewer than 15 stars; no licence detected (all rights reserved: reference only) |
| rsamwilson2323-cloud/Rainbow-Neon-tail | C | 5 | 2026-06-16 | mit | fewer than 15 stars |
| lloda/prop-618 | C | 5 | 2024-01-19 | lgpl-3.0 | fewer than 15 stars |
| facebookresearch/denoiser | D | 1893 | 2023-03-14 | other | archived |
| tim-learn/awesome-test-time-adaptation | D | 1335 | 2025-11-14 | mit |  |
| huytransformer/Awesome-Out-Of-Distribution-Detection | D | 1032 | 2026-04-03 | cc0-1.0 |  |
| YuejiangLIU/awesome-source-free-test-time-adaptation | D | 548 | 2024-06-23 | none | no licence detected (all rights reserved: reference only) |
| CHAOZHAO-1/DG-PHM | D | 487 | 2026-09-11 | none | no licence detected (all rights reserved: reference only) |
| DequanWang/tent | D | 472 | 2021-05-20 | mit | archived |
| qinenergy/cotta | D | 328 | 2024-06-17 | other |  |
| Sfedfcv/redesigned-pancake | D | 289 | 2021-05-16 | none | no licence detected (all rights reserved: reference only) |
| uoguelph-mlrg/confidence_estimation | D | 273 | 2018-05-05 | other |  |
| hendrycks/error-detection | D | 236 | 2018-12-27 | mit |  |
| mr-eggplant/SAR | D | 222 | 2023-09-08 | bsd-3-clause |  |
| nesl/RadHAR | E | 246 | 2024-08-23 | bsd-3-clause |  |
| hunterlew/mstar_deeplearning_project | E | 244 | 2018-03-14 | none | no licence detected (all rights reserved: reference only) |
| azpan/RaTrack | E | 226 | 2024-09-03 | mit |  |
| TUMFTM/DPFT | EF | 96 | 2025-01-25 | apache-2.0 |  |
| DJNing/See_beyond_seeing | E | 50 | 2024-10-09 | none | no licence detected (all rights reserved: reference only) |
| liyih/RCTrans | E | 48 | 2025-03-14 | mit |  |
| phatli/TransLoc4D | E | 48 | 2025-08-05 | mit |  |
| TUMFTM/CamRaDepth | E | 43 | 2024-11-23 | gpl-3.0 |  |
| Matnay/Sensor_Fusion_Object_Detection_KPIT | EF | 39 | 2022-04-02 | none | no licence detected (all rights reserved: reference only) |
| Qiong-Hu/RadHAR | E | 35 | 2021-07-07 | none | no licence detected (all rights reserved: reference only) |
| Andrew-Mackay/Adapting-the-WaveNet-Deep-Learning-Model-for-RADAR-Classification | E | 31 | 2019-03-26 | mit |  |
| pykalman/pykalman | F | 1346 | 2026-04-20 | other |  |
| simondlevy/TinyEKF | F | 1227 | 2026-04-09 | other |  |
| balzer82/Kalman | F | 1145 | 2024-04-01 | none | no licence detected (all rights reserved: reference only) |
| Cybrarist/Discount-Bandit | F | 773 | 2026-10-26 | none | no licence detected (all rights reserved: reference only) |
| Unity-Technologies/com.unity.demoteam.mesh-to-sdf | F | 719 | 2024-10-17 | other |  |
| Linzaer/Face-Track-Detect-Extract | F | 622 | 2019-06-01 | mit |  |
| TUMFTM/CameraRadarFusionNet | F | 451 | 2026-08-09 | apache-2.0 |  |
| Radar-Camera-Fusion/Awesome-Radar-Camera-Fusion | FM | 435 | 2025-07-14 | none | no licence detected (all rights reserved: reference only) |
| ewan-xu/pyaec | F | 425 | 2021-11-29 | apache-2.0 |  |
| zziz/kalman-filter | F | 399 | 2022-09-14 | none | no licence detected (all rights reserved: reference only) |
| useflashpunk/FlashPunk | F | 395 | 2016-03-31 | mit |  |
| Stevee87/Tactical-Radar-System-ESP32-P4-elcrow-Display | FJ | 314 | 2026-11-10 | mit |  |
| img2threejs/img2threejs | G | 23295 | 2026-12-16 | apache-2.0 |  |
| bgstaal/multipleWindow3dScene | G | 18892 | 2023-11-29 | mit |  |
| gamedev-skills/awesome-gamedev-agent-skills | GM | 15728 | 2026-12-16 | apache-2.0 |  |
| pandao/editor.md | G | 14307 | 2024-04-26 | mit |  |
| mromidev/claude-animated-shorts | G | 7098 | 2026-11-01 | mit |  |
| WhitestormJS/whs.js | G | 6384 | 2025-01-01 | mit |  |
| moshang-ax/lottery | G | 4595 | 2026-09-04 | mit |  |
| shd101wyy/markdown-preview-enhanced | G | 4463 | 2026-12-04 | other |  |
| alyssaxuu/motionity | GI | 4164 | 2022-09-12 | mit |  |
| sparkjsdev/spark | G | 4088 | 2026-12-16 | mit |  |
| majidmanzarpour/threejs-game-skills | G | 3811 | 2026-12-10 | mit |  |
| Dujltqzv/Some-Many-Books | H | 27396 | 2026-06-18 | none | no licence detected (all rights reserved: reference only) |
| justadudewhohacks/face-api.js | H | 17996 | 2024-01-24 | mit |  |
| tensorflow/tfjs-models | H | 14819 | 2026-06-23 | apache-2.0 |  |
| PeterL1n/RobustVideoMatting | H | 9717 | 2024-04-02 | gpl-3.0 |  |
| infinitered/nsfwjs | H | 9042 | 2026-10-29 | mit |  |
| tensorflow/tfjs-examples | H | 6782 | 2026-09-22 | apache-2.0 |  |
| yeemachine/kalidokit | H | 5741 | 2025-08-18 | mit |  |
| tensorspace-team/tensorspace | H | 5207 | 2022-12-05 | apache-2.0 |  |
| jasonmayes/Real-Time-Person-Removal | H | 5148 | 2021-10-06 | apache-2.0 |  |
| cirosantilli/china-dictatorship | H | 3409 | 2026-02-05 | cc-by-sa-4.0 |  |
| hiukim/mind-ar-js | H | 2779 | 2024-06-11 | mit |  |
| onnx/tensorflow-onnx | H | 2564 | 2026-12-16 | apache-2.0 |  |
| gege-circle/.github | H | 2158 | 2025-10-04 | none | no licence detected (all rights reserved: reference only) |
| nsfw-filter/nsfw-filter | H | 1803 | 2026-12-16 | gpl-3.0 |  |
| reiinakano/arbitrary-image-stylization-tfjs | H | 1205 | 2022-12-03 | apache-2.0 |  |
| stablyai/orca | I | 188239 | 2026-12-16 | mit |  |
| rustdesk/rustdesk | I | 135775 | 2026-12-16 | agpl-3.0 |  |
| OpenMontageInc/OpenMontage | I | 88968 | 2026-12-16 | agpl-3.0 |  |
| ansible/ansible | I | 71756 | 2026-12-15 | gpl-3.0 |  |
| lukasz-madon/awesome-remote-job | I | 56114 | 2026-09-21 | none | no licence detected (all rights reserved: reference only) |
| remoteintech/remote-jobs | I | 41409 | 2026-12-11 | other |  |
| Vincentwei1021/video-shotcraft | I | 27414 | 2026-12-14 | apache-2.0 |  |
| select2/select2 | I | 25890 | 2026-12-16 | mit |  |
| HBAI-Ltd/Toonflow-app | I | 24632 | 2026-12-12 | mit |  |
| Netflix/Hystrix | I | 24476 | 2025-12-17 | none | no licence detected (all rights reserved: reference only) |
| JuneYaooo/rea-video | I | 19575 | 2026-12-16 | apache-2.0 |  |
| NanmiCoder/cc-haha | I | 15860 | 2026-12-14 | other |  |
| fabric/fabric | I | 15538 | 2026-04-10 | bsd-2-clause |  |
| Stevee87/Arduino-ESP32-Radarproject | J | 815 | 2026-12-02 | mit |  |
| ai-techsystems/deepC | J | 604 | 2025-07-22 | apache-2.0 |  |
| Stevee87/Lidar-Radar-combination-Raspberry | FJ | 96 | 2026-07-27 | mit |  |
| eric-rolph/esp32-radar-tracker | J | 38 | 2026-12-14 | mit |  |
| yazhinisenguttuvan16-del/AI-Based-EV-Charging-Optimization | J | 37 | 2026-12-11 | none | no licence detected (all rights reserved: reference only) |
| boochow/TFLite_Micro_MicroSpeech_M5Stack | J | 33 | 2020-12-22 | apache-2.0 |  |
| nhatuan84/tensorflow-lite-esp32-person-detection | J | 33 | 2022-01-09 | none | no licence detected (all rights reserved: reference only) |
| mauriciobarroso/mtcnn_esp32s3 | J | 32 | 2023-04-19 | mit |  |
| Fiooodooor/HLK-LD245X | J | 28 | 2026-05-06 | bsd-3-clause |  |
| PHANzgz/embedded-deep-learning | J | 27 | 2021-05-23 | mit |  |
| briand-hub/Esp32AI | J | 25 | 2023-08-23 | gpl-3.0 |  |
| EliZucker/ESP32CAM-Vehicle-Classifier | J | 25 | 2021-01-14 | other |  |
| 0015/Multi_Sensor_Object_Tracking | J | 21 | 2026-10-18 | mit |  |
| tjaworski997/whisli-sense | J | 20 | 2026-10-30 | none | no licence detected (all rights reserved: reference only) |
| ngageoint/MATLAB_SAR | K | 258 | 2024-11-22 | mit |  |
| RadarBook/software | K | 180 | 2025-08-31 | none | no licence detected (all rights reserved: reference only) |
| davidscmx/radar-target-generation-and-detection | K | 160 | 2024-09-12 | none | no licence detected (all rights reserved: reference only) |
| Marksman007577/Autonomous-Drive | K | 131 | 2026-04-15 | none | no licence detected (all rights reserved: reference only) |
| fzzfbyx/CFAR-radar-algorithm_MATLAB_GUI | K | 121 | 2021-09-13 | mit |  |
| wxy1018/Waveform-Reflection-Design-for-RIS-ISAC | K | 114 | 2023-11-22 | none | no licence detected (all rights reserved: reference only) |
| SARBook/software | K | 108 | 2025-07-16 | none | no licence detected (all rights reserved: reference only) |
| lewsilver/radar_doa | K | 103 | 2024-01-13 | none | no licence detected (all rights reserved: reference only) |
| mathworks/FPGA-Adaptive-Beamforming-and-Radar-Examples | K | 89 | 2023-07-26 | other |  |
| haoyangli16/ROS-SLAM-MATLAB-Moveit2.0 | K | 89 | 2025-12-17 | none | no licence detected (all rights reserved: reference only) |
| lwh521jll/Radar-SAR-simu | K | 88 | 2019-01-17 | mit |  |
| likemoongg/SARbackprojection | K | 87 | 2017-07-10 | none | no licence detected (all rights reserved: reference only) |
| radarmimo/Download-Center | K | 74 | 2026-12-10 | other |  |
| HuddleEng/PhantomCSS | L | 4674 | 2018-12-10 | mit | archived |
| facebookarchive/huxley | L | 4028 | 2021-09-07 | apache-2.0 | archived |
| americanexpress/jest-image-snapshot | L | 3921 | 2026-12-09 | apache-2.0 |  |
| mojoaxel/awesome-regression-testing | L | 2431 | 2026-10-02 | cc-by-sa-4.0 |  |
| GoogleChromeLabs/lighthousebot | L | 2215 | 2020-07-07 | apache-2.0 | archived |
| oblador/loki | L | 1915 | 2026-10-29 | mit |  |
| bamlab/flashlight | L | 1618 | 2026-12-16 | mit |  |
| reg-viz/reg-suit | L | 1312 | 2026-12-09 | mit |  |
| treosh/lighthouse-ci-action | L | 1292 | 2026-12-10 | mit |  |
| juliangruber/review | L | 903 | 2023-01-10 | none | no licence detected (all rights reserved: reference only) |
| Visual-Regression-Tracker/Visual-Regression-Tracker | L | 733 | 2026-11-13 | apache-2.0 |  |
| FormidableLabs/react-native-owl | L | 693 | 2025-01-15 | mit |  |
| cypress-visual-regression/cypress-visual-regression | L | 661 | 2026-11-13 | mit |  |
| NimaSoroush/differencify | L | 637 | 2020-06-02 | mit |  |
| awesome-spectral-indices/awesome-spectral-indices | M | 1224 | 2026-12-01 | mit |  |
| RadarCODE/awesome-sar | M | 1216 | 2025-07-22 | other |  |
| scottstts/Threejs-Awesome-Graphics-Agent-Skills | M | 1123 | 2026-12-04 | mit |  |
| aarsy/GoogleMapsAnimations | M | 813 | 2019-12-31 | none | no licence detected (all rights reserved: reference only) |
| ladunjexa/reactjs18-3d-portfolio | M | 802 | 2024-12-08 | mit |  |
| logicrw/awesome-jev-projects | M | 754 | 2026-12-16 | mit |  |
| radareorg/awesome-radare2 | M | 739 | 2020-04-30 | cc0-1.0 |  |
| hmans/composer-suite | M | 573 | 2026-02-27 | mit |  |
| junkunyuan/Awesome-Domain-Generalization | M | 546 | 2026-11-07 | none | no licence detected (all rights reserved: reference only) |
| adapt-python/adapt | M | 379 | 2025-12-02 | bsd-2-clause |  |
| liuzengyun/Awesome-3D-Detection-with-4D-Radar | M | 268 | 2026-05-21 | none | no licence detected (all rights reserved: reference only) |
| Radar-Camera-Fusion/Awesome-Radar-Perception | M | 189 | 2025-06-04 | none | no licence detected (all rights reserved: reference only) |
