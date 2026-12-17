# Changelog

## v2 (in progress, branch `v2`)

### Corrections (2026-12-16)
- Radar ranges in the scenarios no longer lose 3 dB when there is no interference
  (10·log10(1 + 10^0) was applied even with zero interference). Radar ranges rise by about 19%
  in every scenario without interference; the tunnel scenario is unchanged.
- Marine X-band rain attenuation now uses ITU-R P.838-3 (9 GHz, horizontal: k = 0.007535,
  α = 1.3155) instead of coefficients that matched no row of the recommendation.
- Scenario texts with numbers are now computed from the model. Corrected statements: deer
  (52 m to stop on a dry road, not 65 m), rail (579 m, not "about 500 m"), snow (2.2 times the
  dry-road distance, not three times), harbour (66 m at 22 km/h, not "hundreds of metres"),
  tunnel (mitigation recovers about half the lost range, not "most"), fog (61 m of visibility).

- Radar now loses range in fog (ITU-R P.840-9 with a visibility-to-water-content law through the
  recommendation's two typical points; assumed). Fog scenario: radar 250.0 m → 241.7 m. The dusty
  warehouse is excluded (dust is not liquid water).

- Occluded child: radar no longer "sees under parked cars" by default (35 m → 14 m, like camera and
  LiDAR). That multipath effect has no verified source; it is now an opt-in hypothesis in the scene.

- Rail lesson: "Crossings get their own radar that warns the train" had no source and implied every
  crossing has one. It now says some crossings have trackside obstacle detection, not modelled here.

- Drone lesson: "A radar sees a long cable as a strong line reflector" had no source. It now says
  millimetre-wave radar can pick up power lines through the scattering of the stranded conductor,
  with two published sources (Sarabandi and Park 1999; Ma et al. 2011; abstracts read).

- Harbour lesson: "Marine radars use the X-band around 9 GHz" had no source. It now says ship radars
  work in the 3 and 9 GHz bands (ITU-R M.1313-1, read; that edition is listed as withdrawn, so a
  text in force is an open question).

- Warehouse lesson: said cameras lose range in the dust; in the model the camera keeps its indoor
  range at this dust level and only the LiDAR drops (21 m). The lesson now says what the model shows.

- Sources: the Kim fog model (kim-2001; matches the restatement in arXiv:2411.06832 Eq. 6
  exactly), the 2 % visibility definition 3.912/V (two arXiv papers read; Koschmieder's original
  not found) and the automotive radar interference review by Alland et al. 2019 (abstract) are
  now registered; no scene value is left 'pending verification'.

### Added
- Film: a silent 16:9 film of the thirteen scenes (`video/film/`, rendered frame by frame from the scene code with `scripts/render_film.cjs` and ffmpeg; on-screen numbers from the model; speed-ups stated on screen). Label layout now shared between the scene pages and the film (`engine/labels.js`).
- Site: the 13 scenes are now part of the site at `docs/scenes/` (served by GitHub Pages), linked from the home page menu and the scenarios section; `npm run build` copies the font, stylesheet and source register they need into `docs/assets/`.
- Scenes: micro-Doppler arrows on the night pedestrian's feet and hands (velocities from the walking rig; the note gives the fastest limb, the body and the part along the radar's line of sight; Chen et al. 2006 registered); dusty-warehouse scene (high-bay racking, autonomous pallet truck, a worker in hi-vis stepping into the aisle, a dust slider; snowMesh options draw airborne dust); scene index page `design/spike/scenes.html` with thumbnails and model-computed ranges for all 13 scenes; every scene page lists where each value comes from, resolved from the source register; harbour scene (ferry leaving at night in rain with a rotating X-band antenna and navigation lights, a kayak without lights across the channel, breakwaters with lamps and flashing heads, quay with cranes and a lit town; water returns little LiDAR light, assumed; shared `glow()` halo for small lights); drone-in-fog scene (delivery quadcopter over farmland, lattice towers with sagging 2 cm conductors; LiDAR wire returns from a new thin-line test in the scan, tested; the drone pitches back while braking from the tilt of its thrust); level-crossing scene (electrified track, ballast and sleepers, catenary, a two-car regional train with a cab at each end, lowered half barriers and flashing lights, a car stalled across the track; at 100 km/h on snow the train needs 579 m and hits the car at 58 km/h even braking on radar); car-park scene (reversing, child's bike lying behind the car; the roof LiDAR's blind zone is computed from a 360° pattern blocked by the car's own body, new `self` boxes in the scan, and tested over the slider range); deer-at-night scene (roe deer built in code with a standing pose and walk rig, low beams as a wide spread plus a hot spot with inverse-square fall-off, illustrative eyeshine); labels keep the hazard itself clear and try sideways before downwards; low-sun scene (pedestrian against the sun, sky dome and sun glow; glare factor and LiDAR sunlight loss now exported from physics.js as `GLARE`), tunnel scene (interfering radars, mitigation; `MITIGATION_DB` exported), labels no longer stack under the view buttons on phones, snowstorm scene with a cyclist (moving-hazard timeline, snowflakes, pedalling cyclist), occluded child scene (hidden area computed from the windscreen, multipath as hypothesis), night pedestrian scene (speed slider, camera-only braking case), shared engine parts, fog scene, LiDAR returns, rounded car, generic stage page.
- Surface textures generated with Higgsfield (2.25 credits, approved by the owner), made seamless in post.
- `CLAUDE.md`, `research/` (verified source register, validation notes), `design/DECISION.md`.
- Tests: `test_sources.mjs`, `test_itu_p838.py`, `test_itu_p840.py`, `test_scene_texts.mjs`.
- Research: GitHub survey (`research/github_survey.md`) and ranked improvement plan.
