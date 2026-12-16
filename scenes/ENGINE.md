# 3D engine — decisions from the spike (2026-12-16)

**Stack: vanilla three.js r171 as ES modules, no build step.** React Three Fiber was rejected in
the GitHub survey (it needs React and a build step). The spike shows that the plain stack is
enough: one scene module, one physics module, a small page script.

**Structure (in `docs/assets/scenes/`):**
- `physics/timeline.js` — when each sensor detects, when braking starts, stop or impact.
  Closed-form motion, so any time t is exact. Tested against the braking formula
  (`tests/test_scene_physics.mjs`: 13 scenarios × 5 distances × 3 braking sensors).
- `physics/rain.js` — Marshall–Palmer drop sizes, Atlas fall speeds, a drawn fraction that is
  stated on screen (`tests/test_rain.mjs`). Both references are registered (bibliographic details verified via Crossref);
  their coefficients are still to be read in the original articles.
- `assets/library.js` — road, barrier, guard rail, gantry and a generic car, built in code at
  typical dimensions (`typical-dimensions` in the source register).
- `scenes/highway-rain.js` — the first scenario scene: `setParams`, `setTime(t)`, `labels(t)`,
  `views(t)`, `footnote()`, and a source manifest.

**Measured in the spike** (headless Chromium, SwiftShader, i.e. CPU rendering):
- one frame of the highway scene at 1440×900 with 60 000 rain streaks: about 0.3 s (0.7 s for the
  first frame). On a real GPU this is far below a frame budget; it matters for film rendering in
  the cloud (about 3 hours for 3 minutes at 30 fps), so final film frames should be rendered on a GPU.
- determinism: rendering t = 2.0 s, then 5.0 s, then 2.0 s again gives identical pixels (desktop
  and phone).

**Open items for the next iteration:**
- the car is recognisable but blocky; add bevelled panels, wheel arches and a window line;
- the radar beam cone reads as a dark wedge on the road in the driver view: try a lobe that stays
  above the road surface and a fresnel-style edge;
- labels: leader lines when a label is pushed away from its anchor; phone short forms;
- spray behind vehicles, wet-road reflections of lights, LiDAR points (three-mesh-bvh), camera inset;
- quality tiers measured on the owner's phone; a performance test with CPU throttling.
