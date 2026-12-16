# Handover — 2026-12-16 — all thirteen scenes
Branch: v2 (see git log). main untouched: merging needs Serafim's explicit "da" for main.
Done:
- A 3D scene for every scenario (13): highway rain, fog, night pedestrian, occluded child, snow,
  low sun, tunnel, car park, deer, drone in fog, harbour, warehouse, level crossing. All built in
  code, to scale, deterministic, with timeline, views, labels and a source manifest.
- Index page design/spike/scenes.html; each scene page shows where every value comes from.
- Engine additions: self boxes (own body blocks LiDAR rays), thin-line wire test, 360° LiDAR,
  range walls backwards/at height, glow sprites, snow/dust particles with options.
- Text corrections: lessons for rail, drone, harbour and warehouse now say only what a source or
  the model supports. New sources: Sarabandi & Park 1999, Ma et al. 2011 (abstracts), ITU-R
  M.1313-1 (read; listed as withdrawn). GLARE and MITIGATION_DB exported from physics.js.
Verified how: pytest 11 passed; npm test (parity 32/32); test_sources (27 entries),
test_scene_texts, test_scene_physics, test_rain, test_lidar (incl. car-park blind zone and thin
wire); every scene rendered in SwiftShader at 1440 and 390 px with no page errors, deterministic.
Open / uncertain: Koschmieder and Kim sources still pending; snow attenuation is a stand-in;
braking values assumed; ITU-R M.1313-1 withdrawn (find the text in force); the two power-line
papers read from abstracts only; the model's camera range in fog/dust is only capped by visibility.
Credits spent this session: Higgsfield 2.25 (textures, approved). None since.
Next: integrate the scenes into the v2 site pages (direction A), the film, microdoppler arrows,
validations; ask Serafim before merging v2 into main.
Read first: CLAUDE.md, this note, scenes/ENGINE.md, research/SUMMARY.md, design/DECISION.md.
