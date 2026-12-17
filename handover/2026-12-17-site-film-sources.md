# Handover — 2026-12-17 — scenes on the site, film, sources, micro-Doppler
Branch: v2. On 2026-12-17 Serafim said "da" and main was fast-forwarded to v2 at eb98ab8 (no force);
the CI tests and the Pages deployment for that commit succeeded. Later changes need a new "da".
Done:
- Sources verified and registered: Kim et al. 2001 fog model (matches arXiv:2411.06832 Eq. 6
  exactly), the 2 % visibility definition 3.912/V (two arXiv papers read), Alland et al. 2019
  (radar interference, abstract), Chen et al. 2006 (micro-Doppler, abstract). No scene value is
  left "pending verification". Register: 31 entries.
- Night pedestrian: micro-Doppler arrows on feet and hands (velocities from the walking rig; the
  note gives limb, body and line-of-sight speeds).
- The 13 scenes are part of the site: docs/scenes/ (index + scene.html?scene=<id>), linked from the
  home page menu and the scenarios section; npm run build copies the font, stylesheet and source
  register they need (scripts/build_scenes.mjs). design/spike pages redirect there.
- Film: silent 16:9, 1920 x 1080, 24 fps, about 94 s, rendered from the scene code
  (video/film/, scripts/render_film.cjs); file docs/assets/media/film-scenes.mp4, shown on the
  scene index.
Verified how: pytest 11 passed; npm test (parity 32/32); test_sources, test_scene_texts,
test_scene_physics, test_rain, test_lidar; scene pages loaded with docs/ as the server root (no
failed requests); every scene rendered at 1440 and 390 px; test_links: only the github.io host
itself is unreachable from the sandbox (also before this session's changes).
Open / uncertain: Koschmieder's 1924 paper and the Kim, Alland, Chen papers read only through
secondary sources or abstracts; ITU-R M.1313-1 withdrawn; snow attenuation is a stand-in; braking
values assumed; the v1 home page still uses the older diorama images, which v2 is meant to replace.
Not done (needs Serafim): voice and music for the film (paid generation needs a quote and "da"),
the remaining questions from the brief (name, photos, GPU laptop, MATLAB).
Read first: CLAUDE.md, this note, scenes/ENGINE.md, video/film/README.md, research/SUMMARY.md.
