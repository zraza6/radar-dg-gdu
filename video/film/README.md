# Film (16:9): the thirteen scenes

A silent landscape film (1920 × 1080, 24 fps, about 94 s) made from the site's own 3D scenes. No
generated footage, voice or music: every frame is rendered from `docs/assets/scenes/` by
`film.html`, and every number on screen comes from the scene's plan or the model (physics.js).

- `film.js` holds the shot list (`SHOTS`): each scene shot shows the last `dur × speed` seconds of
  the scene's timeline at a constant rate; when the rate is not 1× the film says so on screen.
  Cuts dip to black for 0.35 s (presentation only; the scene clock is never eased).
- Labels use the same layout code as the scene pages (`docs/assets/scenes/engine/labels.js`).

Render (needs Playwright with Chromium and ffmpeg):

    python3 -m http.server 8766 &            # from the repository root
    node scripts/render_film.cjs /tmp/film-frames docs/assets/media/film-scenes.mp4

`render_film.cjs <frames> <out> <first> <last>` renders a range of frames, for checking a shot.
