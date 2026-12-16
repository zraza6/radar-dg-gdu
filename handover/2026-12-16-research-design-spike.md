# Handover — 2026-12-16 — research, design board, engine spike
Branch: v2 (see git log). main untouched.
Done:
- Fixed eight number issues on v2 (interference loss, X-band coefficients, six scenario texts);
  scenario texts are now generated from the model; radar fog term from ITU-R P.840-9.
- GitHub survey and ranked improvement plan (research/).
- Direction A board (design/directions/instrument.html), tokens v2, STR Sans, contrast report.
- Engine spike: highway scene in three.js, deterministic, with timeline, views, labels (design/spike/).
Verified how: pytest 11 passed; npm test; test_sources, test_scene_texts, test_scene_physics,
test_rain; Playwright screenshots at 1440 and 390 px; determinism check in SwiftShader.
Open / uncertain: Marshall–Palmer and Atlas citations (doi.org blocked); LiDAR anchor weak;
braking values assumed; GDU's TMLR venue not re-verified; ITU P.676 page not opened.
Credits spent: none.
Next: improve the scene's detail (car, beam, labels), LiDAR points, then the remaining scenes;
validations 14.12.3–14.12.6; benchmarks.
Questions for Serafim: allow doi.org and api.crossref.org? GPU laptop for film renders?
Read first: CLAUDE.md, this note, research/SUMMARY.md, scenes/ENGINE.md, design/DECISION.md.
