# 3D engine — decisions from the spike (2026-12-16)

**Stack: vanilla three.js r171 as ES modules, no build step.** React Three Fiber was rejected in
the GitHub survey (it needs React and a build step). The spike shows that the plain stack is
enough: one scene module, one physics module, a small page script.

**Structure (in `docs/assets/scenes/`):**
- `physics/timeline.js` also plans a hazard moving ahead (cyclist): closest approach when the car
  has slowed to its speed, impact as closing speed; tested against the relative-motion formula.
- `physics/timeline.js` — when each sensor detects, when braking starts, stop or impact.
  Closed-form motion, so any time t is exact. Tested against the braking formula
  (`tests/test_scene_physics.mjs`: 13 scenarios × 5 distances × 3 braking sensors).
- `physics/rain.js` — Marshall–Palmer drop sizes, Atlas fall speeds, a drawn fraction that is
  stated on screen (`tests/test_rain.mjs`). Both references are registered (bibliographic details verified via Crossref);
  their coefficients are still to be read in the original articles.
- `physics/lidar.js` — a 32-channel pattern (−16°…+15°, 0.2° steps over a 120° sector, typical)
  cast against the ground and axis-aligned boxes; a return is kept only if it clears the site's
  LiDAR link budget for that surface (reflectivity and incidence scale the clear-air range by
  √(ρ·cos i)). `tests/test_lidar.mjs` checks that a ray straight at the car hits it up to exactly the
  first-order LiDAR range and not 0.5 m beyond, at 0–80 mm/h. Near-range rain returns are
  illustrative. Analytic ray–box tests were enough here; three-mesh-bvh is kept for scenes with
  complex meshes.
- `assets/library.js` — road, barrier, guard rail, gantry and a generic car, built in code at
  typical dimensions (`typical-dimensions` in the source register).
- `scenes/night-pedestrian.js` — city street at night: buildings with windows drawn in code, six
  real lamp lights moved to the lamps nearest the car, a low-beam spot light, an articulated
  pedestrian with a sinusoidal walk cycle; speed and braking-sensor choices (90 km/h with camera
  braking hits at 37 km/h, checked by hand and by test).
- `scenes/warehouse.js` — dusty high-bay warehouse (library `warehouse()`, `palletRobot()`). Dust
  is fog for light (visibility slider); radar has no dust term. The worker walks out of the
  cross-aisle from t = 0 and stops in the path, so the picture matches the model's obstacle.
- Pages (served by GitHub Pages): `docs/scenes/index.html` (cards, thumbnails in `docs/scenes/thumbs/`,
  numbers from physics.js) and `docs/scenes/scene.html?scene=<id>` (the stage). The stage lists each
  scene's `sources` manifest, resolved from `docs/assets/register/sources.json`, which
  `scripts/build_scenes.mjs` copies from `research/sources.json` with the font and instrument.css.
  `design/spike/stage.html` and `scenes.html` now redirect there.
- `scenes/harbour.js` — ferry at night in 12 mm/h rain (library `harbour()`, `ferry()`, `kayak()`,
  `glow()`). The ship's own hull is a `self` box for the bow LiDAR; the water uses a low ground
  reflectivity (`groundRho`, assumed). At 22 km/h the ferry needs 66 m; braking on the camera
  (56 m at night) hits the kayak at 9 km/h, on the X-band radar (347 m) it stops 234 m short.
- `scenes/drone-wire.js` — delivery drone in fog (library `farmland()`, `powerLine()`,
  `deliveryDrone()`). Wires are not boxes: `scan(..., { lines })` intersects each ray with the line's
  vertical plane and hits if it passes within the wire radius, so a 2 cm wire gets few returns
  except close up (tested: 600 returns level with a channel, 24 at 0.5 m off). The drone flies at
  the middle conductor's height where its path crosses the line.
- `scenes/rail.js` — level crossing at dusk in snow (library `railLine()`, `levelCrossing()`,
  `train()`, `RAIL_TOP`). The stalled car stands across the track; the "Stopping distance" label
  rides ahead of the train until the brakes come on. The top view thins the fog so a kilometre of
  line is readable (declared in the scene's sources).
- `scenes/parking.js` — underground car park (library `carPark()`, `kidsBike()`), reversing. The
  roof LiDAR scans 360° (`lidarCloud(scene, { hFov: 360, hStep: 0.4 })`) and the car's own body is a
  `self` box: it blocks rays and gives no return. The blind zone behind the bumper is computed in the
  scene (8.5 m with the box body) and `tests/test_lidar.mjs` checks the bike is unseen at 1–8 m, the
  slider range, which matches `lidarBlind` in the scenario. Rear camera and rear radar brake in time.
- `scenes/deer.js` — rural road through woods at night, light mist from the scenario. A roe deer
  (library `deer()`, 0.7 m at the shoulder, assumed) stands side-on in the lane; a second one grazes
  at the forest edge (scenery). Low beams: two inverse-square spot lights. 90 km/h with camera
  braking stops 8 m before the deer; 110 km/h hits at 53 km/h.
- `scenes/tunnel.js` — one-direction road tunnel (vault, LED strips, walkways), a stopped queue and
  passing cars whose radars are drawn as interferers (illustrative). Interference level, mitigation
  (`MITIGATION_DB`), speed, queue distance. Radar is the weakest sensor here: 88 m at 18 dB.
- `scenes/glare.js` — suburban street into a low sun: sky dome shader, additive sun disc and halo,
  low warm directional light. The sun's height is visual only; the physics uses `GLARE` (camera at
  15 % of its range, LiDAR −1.5 dB, both assumed). 50 km/h with camera braking hits at 23 km/h.
- `scenes/fog.js` — country road in fog (see the screenshots in design/spike/shots).
- `scenes/highway-rain.js` — the first scenario scene: `setParams`, `setTime(t)`, `labels(t)`,
  `views(t)`, `footnote()`, and a source manifest.

**Measured in the spike** (headless Chromium, SwiftShader, i.e. CPU rendering):
- one frame of the highway scene at 1440×900 with 60 000 rain streaks: about 0.3 s (0.7 s for the
  first frame). On a real GPU this is far below a frame budget; it matters for film rendering in
  the cloud (about 3 hours for 3 minutes at 30 fps), so final film frames should be rendered on a GPU.
- determinism: rendering t = 2.0 s, then 5.0 s, then 2.0 s again gives identical pixels (desktop
  and phone).

**Open items for the next iteration:**
- the car now has a rounded profile, wheel arches, a continuous glass band and mirrors; next: wheel detail and lights that light the road at night;
- the radar beam now fades along its length with brighter edges; still to try a lobe shape;
- labels: leader lines when a label is pushed away from its anchor; phone short forms;
- spray behind vehicles, wet-road reflections of lights, camera inset;
- quality tiers measured on the owner's phone; a performance test with CPU throttling.
