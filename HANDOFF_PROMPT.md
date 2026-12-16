# Handoff prompt: "Seeing through the rain" (zraza6/radar-dg-gdu)

Paste everything below into a new Claude Code session that has the repository `zraza6/radar-dg-gdu` attached.
It describes what exists, what was decided, what was used, and exactly what is left. Read it all before acting.

---

## 0. Who and how to work

- Owner: **Serafim Raza**, 3rd-year student in **Automation (English-taught programme)**, Faculty of Automation and Computer Science, Technical University of Cluj-Napoca (UTCN), graduating 2028. GitHub `zraza6`. Never write "Control Systems Engineering": that wording in older prompts is wrong.
- Answer him in **Romanian**. Write all code, comments, commits, README and site/video text in **English**.
- Purpose: on **Thursday 17 December 2026, 10:00**, Dr. Simon Föll (Senior Expert, AI-based ADAS at Bosch) gives a talk at AIRi@UTCN. Serafim will show this site **on his phone** after the talk. The project is inspired by Föll et al., *Gated Domain Units for Multi-Source Domain Generalization*, TMLR 2023 (arXiv 2206.12444). It is independent and **not affiliated with Bosch**: no Bosch logos, nothing that looks like official Bosch material, no invented quotes from Dr. Föll.
- **Credits are limited and the owner is worried about them.** Never generate anything on Higgsfield or ElevenLabs without first telling him the exact estimated cost and getting an explicit yes in that same conversation. One generation per asset; no batches of variants.
- Commit in small steps with English messages ending with the attribution lines the session gives you. Work on branch `redesign`. Push to `main` only when Serafim says so (he approved the site; `main` already has it).

## 1. Current state (16 Dec 2026, ~06:20 UTC)

| Item | State |
|---|---|
| Live site | https://zraza6.github.io/radar-dg-gdu/ is the **new site** (GitHub Pages, `/docs` on `main`). |
| `main` | `c41cf63`: new site + fixed parity test. CI green. |
| `redesign` | `de5d9b6`: same as main **plus** the video work in progress (not rendered). |
| CI (`.github/workflows/tests.yml`) | pytest (6/6), parity 32/32, tokens/numbers check, link check, font-swap test. All green on `c41cf63`. |
| GitHub e-mail "tests, Attempt #2 failed" | Belonged to the old commit `003fc0b`, where a root `package.json` with `"type": "module"` made Node load `radar.js` as ESM. Fixed in `8444baf` (removed the type) and hardened in `c41cf63` (the test accepts the global). Re-running `003fc0b` will always fail; ignore it. New runs pass. |

## 2. What was built (site)

Built to the "website master prompt" (13,000 words, sections 1 to 10), with the corrections in section 4 below.

**Design system, one source for site and video**
- `brand/tokens.json`: colours, fonts, fluid type scale (360 to 1440 px), spacing, radii (squircle smoothing 0.6, corner-shape factor 1.6), elevation, safe areas (page, panel, image 6% of short side ≥ 16 px, video action 5% / title 10% / vertical 14% top 20% bottom 8% sides), breakpoints 600/900/1280, motion curves and durations.
- `scripts/build_tokens.mjs` writes `docs/assets/tokens.css`, `video/src/tokens.ts`, `video/src/fonts.ts` and copies the fonts to `docs/assets/fonts/` and `video/public/fonts/`. `--check` fails on drift.
- Fonts: **Anybody** (wdth 50–150, wght 100–900) and **Instrument Sans** (wdth 75–100, wght 400–700), from google/fonts on GitHub, subset with `pyftsubset` to Latin + Latin Ext-A (Romanian diacritics), no hinting, woff2, about 119 KB together. Licence notes in `brand/fonts/LICENSE.md`.
- `scripts/build_stats.mjs` writes every project number into `docs/index.html` (`data-stat="…"`) from `docs/assets/results.js`, which `scripts/export_web_results.py` builds from `results/*.json`. It now also exports GDU gate usage, per-model mean/worst summary, seeds and the rain link budget.

**Page (`docs/index.html`, `docs/assets/css/site.css`, ES modules in `docs/assets/js/`)**
- `core.js` (tokens read from CSS, cubic-bezier, mulberry32, fitCanvas, visibility-gated loops, spring 220/26/1, segmented control with sliding pill, range inputs with aria-valuetext, radar `sweep()`, `countUp()`, `odometer()` with carry), `squircle.js` (figma-squircle path, native `corner-shape` where supported, cap of 40 elements).
- `nav.js`: floating desktop bar with spring pill, appears after the hero moment; phone top bar, bottom section pill with progress (hides on scroll down), bottom sheet with swipe-to-close.
- `hero.js`: generated night road through a rainy windshield, one radar sweep clears the blur, headline width axis 72% → 100% (82% on phones), detection box + label kept inside the safe area, seeded rain drops on canvas (60 phone / 140 desktop, 30 fps, paused off-screen). On desktop the stage is pinned (250svh): rain builds with scroll and a readout shows camera/LiDAR/radar range from the link budget. Desktop zoom is computed so the pedestrian never sits under the headline.
- Why it matters: 1.19 million count-up with WHO sources.
- `scenarios.js`: 13 scenarios, world filter (FLIP re-flow), cards with three sensor bars, panel (dialog) that grows from the card, weather presets + rain and fog sliders, stopping-distance ruler drawn on the image, verdict "which sensor sees it in time"; phone = horizontal scroller (84% cards), panel as bottom sheet.
- `how.js` + `sensor.js`: abstract sensor render (pointer parallax ≤ 8 px), 16 orbit frames scrubbed by scroll on desktop, pinned three-step explainer (chirp, range-Doppler map from the real simulator, network).
- `lab.js`: simulator (`radar.js`) + two int8 CNNs (`models.js`, lazy-loaded near the lab, ~339 KB gz), map at 12 fps, Run = sweep, then two verdicts 120 ms apart, session tally, aria-live result.
- `cfar.js`, `results.js` (66 → 93 odometer, grouped bars with sweep / small multiples on phone, data table, confusion matrices, gate table), `physics-view.js` (the `scripts/sensor_weather.py` link budget as an instrument; 25 mm/h → radar 127 m, LiDAR 65 m, 5.1 s vs 2.6 s at 90 km/h), `beyond.js` (vital signs), `tour.js` (60-second voice tour, captions, cues, pause on manual scroll, cuelume UI sounds only during the tour).
- Icons and OG image rendered from the site (`scripts/build_icons.mjs`); `scripts/build_media.py` makes AVIF/WebP + 24 px placeholders, local first with remote fallback.
- Measured: no horizontal overflow and no text closer than the safe margin at 320, 390, 430, 768, 1024, 1280, 1440, 1920 and 844×390 (`scripts/qa_screens.mjs`); first view ≈ 600 KB on a simulated 4G phone, site JS 35 KB gz, CLS ≈ 0.01, no console errors.

## 3. Generated media (already paid for; reuse, do not regenerate)

| Asset | Tool / model | Cost | Where |
|---|---|---|---|
| Hero night road, pedestrian with umbrella in the right third, 2688×1520 | Higgsfield `gpt_image_2_6` (auto), 2k, high, job `15a4bdf5-6386-457f-b59a-bdc44e163264` | 2 credits | `docs/assets/media/hero-road-*` (720/1344/2400, AVIF+WebP) |
| Abstract radar sensor, 2048×1360 | Higgsfield `gpt_image_2_6`, job `7858ac9b-05cc-4767-9e7e-9110c1a75383` | 2 credits | `docs/assets/media/sensor-*` |
| Sensor orbit, 5 s, 1280×720 | Higgsfield `seedance_2_5`, omni_reference with start_image, no audio, job `b37b86ff-b077-4f81-8adc-872716644aa4` | 35 credits | `docs/assets/media/orbit/orbit-00..15.webp`, `video/public/orbit.mp4` |
| Voice-over, 52.2 s, one take | ElevenLabs `eleven_v4`, voice **Valerius** `n2I64xSonfKNx53MHhcF`, flow `TZdKbiRJFFOi7z8Arj2J` | ~359 ElevenLabs credits | `docs/assets/narration.mp3` (loudness −16 LUFS, 80 kbps), word timings in `docs/assets/tour.json` |
| 13 scenario images | Higgsfield (earlier chat) | already paid | `docs/assets/media/scenario-*` |

Hosted originals are listed in `docs/assets/media.js` (`remote`). Remaining balance at the time: Higgsfield ≈ 16,440 credits (Ultra plan), ElevenLabs ≈ 116,000 characters left this month.
**Not used, on purpose:** the old hero video and hero/concept stills (the car looks like a real production model, which the brand rules exclude).

## 4. Corrections made to the master prompt (keep them)

1. Affiliation: "Automation (English-taught programme), UTCN", everywhere (site, footer, README, video outro).
2. WHO: pedestrians **23%** and cyclists **6%** of road deaths (WHO news release, 13 Dec 2023), not 21% and 5%. 1.19 million is from the 2023 Global status report; the current WHO fact sheet says 1.16 million (newer estimate), so the site cites the 2023 report explicitly.
3. Results are the **mean of 3 seeds** (mean ± std), not "one seed per model".
4. Bosch: only "own chirp-sequence modulation" is confirmed on https://www.bosch-mobility.com/en/solutions/sensors/radar-sensor/ (the old URL `/front-radar-sensor/` redirects). "Position, relative speed and direction in one measurement" was not found and is not on the site.
5. Tertiary text colour `#8FA0B0` instead of `#7F8F9F`, which fails AA on raised panels.
6. Camera range in the physics instrument includes an illustrative contrast loss in rain, so the camera does not out-range LiDAR in heavy rain; labelled illustrative. Braking values per vehicle are labelled "assumed".
7. Verified sources (all return 200): arXiv 2206.12444, 2608.07361 (Babu, Coors, Lang, Berkemeyer, Asfour, Foell; 8 of 32 layers, ~5%, 1.33×), 2611.12334 (Bosch Research + Univ. Stuttgart + Univ. Freiburg), 2206.08171, 2405.12736, 2112.08936; MDPI Goodin 2019; ITU-R P.838-3; WHO report and news release.

## 5. Skills and resources used

- Installed into `~/.claude/skills/` (container only, not in the repo): **Emil Kowalski skills** (MIT, github.com/emilkowalski/skills: `mobile-native`, `apple-design`, `animate`, `choreograph`, `animation-performance`, `fix-layout-shift`, `interrupt-ui`, `review-animations`, `break-ui`, `learn-taste`, …) and **Transitions.dev** skills (`transitions-dev`, `transitions-polish`, `transitions-ui-generation`; free to use, **no redistribution**, so never commit them). Reinstall in a new container with `git clone --depth 1` of those repos and copy `skills/*` into `~/.claude/skills/`.
- **Cuelume** (MIT, npm `cuelume` 0.2.10) vendored in `docs/assets/vendor/cuelume/`; UI sounds only during the voice tour.
- beUI, Beautiful UI, Fontshare, SaaS Landing Page: ideas only (React/Tailwind or other fonts; not used in code).
- Playwright is preinstalled globally (do not reinstall); scripts load it with `createRequire`.
- The container's network needed extra hosts (added to the Default environment): `d8j0ntlcm91z4.cloudfront.net` (Higgsfield CDN), `arxiv.org`, `export.arxiv.org`, `www.who.int`, `www.bosch-mobility.com`, `www.mdpi.com`, `www.itu.int`, `alphaxiv.org`, `www.alphaxiv.org`. Node `fetch` needs `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` here. `zraza6.github.io` is blocked in the container (it works in CI).

## 6. What is left

### 6.1 The video (master prompt 8.7), in progress on `redesign`
Done:
- `video/package.json` (Remotion 4.0.550, @remotion/fonts, React 18.3.1) installed; `video/tsconfig.json`; `video/.gitignore` (node_modules, out, public/cap).
- `video/scripts/capture.cjs`: records the site with `page.clock.install()` and 33.333 ms steps, nav/dock hidden, landscape (1440×810 @4/3 → 1920×1080) and vertical (390×693 @1080/390, scaled to 1080×1920). Shots: hero, heroRain, why, chirp, map, net, lab, labVerdict (searches for a rain sample where the standard model is wrong and the physics-trained one is right, then replays it), results, bars, physics (rain slider animated 0 → 60), sc-drone-wire, sc-harbour, sc-warehouse, sc-rail.
- Already captured in `video/public/cap/` (not committed): hero, heroRain, why, chirp, map, net, lab, labVerdict (landscape only). **Missing:** results, bars, physics, the four sc-* shots, and every vertical `v-*` shot. A capture run crashed once with "Target page closed"; run shots in small groups, e.g. `ONLY=results,bars,physics node scripts/capture.cjs`, and check each mp4 with a contact sheet.
- `video/src/Promo.tsx` + `Root.tsx` (compositions `Promo` 1920×1080 and `PromoVertical` 1080×1920, 60 s at 30 fps), `video/src/squircle.ts`. The voice starts at 3.0 s after three orbit cuts; every cut is on a word boundary from `tour.json`; camera moves (push, pull, left, right, rise, fall, arcs) are small and rounded to whole pixels; chapter cuts use the radar sweep (1.4 s, easeSweep); captions are burnt in, two lines max, in the title-safe area; big-number beats "66%" and "93%"; outro with the logo drawing in, wordmark, URL and "Built by Serafim Raza, Automation, UTCN Cluj-Napoca"; small "STR" mark in the corner; `--props='{"debugSafe":true}'` shows the safe guides. It type-checks but has **never been rendered**.

To do:
1. Finish the captures (landscape + vertical) and look at each one.
2. `cp ../docs/assets/narration.mp3 public/` (already there), `npm run tokens`, then preview: `npx remotion still src/index.ts Promo out/f.png --frame=N` for frames across the timeline, checking: no fallback font, nothing outside the title-safe area, no blank frames, captions in sync.
3. Render: `npx remotion render src/index.ts Promo out/promo.mp4 --browser-executable=/opt/pw-browsers/chromium` (and `PromoVertical`). H.264 + AAC, loudness about −16 LUFS.
4. QA: a 1 fps contact sheet against the safe areas, then a full-speed scrub for twitching.
5. Music: none yet. A generation of a 60 s instrumental bed (Higgsfield `elevenlabs_music_v2_5`, `force_instrumental: true`, quoted at **8.72 credits**) was **blocked by the permission system and not run**. Ask Serafim first. Without music the film still works; `Promo.tsx` adds `public/music.mp3` automatically, ducked by 10 dB under the voice, if the file exists. A free alternative is a Mixkit track, but `assets.mixkit.co` is not reachable from the container; Serafim can download one and commit it as `video/public/music.mp3` (check the licence).
6. Replace `docs/assets/promo.mp4` with the new render (keep it under ~8 MB; also add the vertical cut), update the "Promo video" link label and the README section, commit, and push to `main` only after Serafim approves the video.

### 6.2 Smaller site items
- Check on a **real iPhone** (notch, Safari bar, tap feel) and an Android phone before the talk; emulation cannot show these.
- Lighthouse was not run; run it on the live URL (target: Performance ≥ 90, Accessibility 100).
- The first view is ~600 KB on a phone at DPR 3 (largest image picked from the srcset); fine under the 900 KB budget, but the `sizes` attribute of the hero could be tightened.
- `models.js` (~339 KB gz) includes the parity set; the site could load a weights-only file to save ~66 KB (the export script writes `models.json`; the `.js` wrapper was made in an earlier chat).
- Optional: a GitHub Action that runs `scripts/qa_screens.mjs` and uploads the screenshots.

### 6.3 The video spec you must follow (from master prompt 8.7 and 5.4, condensed)
- 1920×1080 at 30 fps, about 60 s, plus a 1080×1920 vertical cut. H.264 + AAC, loudness about −16 LUFS.
- Camera rule from Serafim: the camera never rests on one thing for more than 1–1.5 s. Every shot moves continuously (push in, pull back, lateral drift, rise/fall, short arc), direction changes from shot to shot; average cut about 1.2 s. No static hold except the final logo (2 s). Moves stay small (scale 1.00 → 1.12, translate ≤ 4% of the frame) and are rounded to whole pixels every frame.
- Safe areas: action safe 5%, title safe 10% (all text inside it). Vertical: text between 14% and 80% of the height and 8% from the sides. A `<SafeArea>`-style debug overlay must exist and be invisible in renders.
- Every cut and every on-screen word lands on a word boundary of the voice-over (word timings in `docs/assets/tour.json`). Captions burnt in, two lines max, inside title safe.
- The radar sweep (band 18% wide, easeSweep, 1.4 s) is the transition between the main chapters.
- Music: royalty-free, ducked by 10 dB under the voice. Sound effects only on the sweep and the verdicts, at most 4 in total (optional).
- Anti-jitter: only transform/opacity animate; fonts loaded before the first frame (`fonts.ts` uses delayRender); stills never change resolution inside a shot; no animated grain; captures made on a fixed clock with seeded randomness, so frame N is always identical.
- Content order follows the voice: sensor orbit (0–3 s) → windshield clears ("Rain changes what a car can see") → physics instrument ("LiDAR scatters", "Radar keeps its range") → lab verdict where the standard model is fooled → chirp → map → network → results ("the hard test", 66% then 93%) → scenarios (drone, ship, warehouse robot, train on the matching words) → lab and physics ("Everything runs live in your browser. Try it, break it, and read the code.") → logo, "Seeing through the rain", zraza6.github.io/radar-dg-gdu, "Built by Serafim Raza, Automation, UTCN Cluj-Napoca".

### 6.4 First steps for the new session, in order
1. Clone `zraza6/radar-dg-gdu`, check out `redesign`, read this file and `README.md`.
2. Run `npm test`, `python -m pytest -q tests` and `node tests/test_tokens.mjs`; report the results in Romanian.
3. Reinstall the Emil Kowalski and Transitions.dev skills into `~/.claude/skills/` (section 5).
4. `cd video && npm install`, serve `docs/` on :8765, finish the captures (6.1), render a few stills, show them to Serafim.
5. Before any paid generation (music), give Serafim the cost and wait for his explicit "da".
6. Render both cuts, QA, then ask Serafim before replacing `docs/assets/promo.mp4` and pushing to `main`.

## 7. Commands

```bash
npm run build            # tokens + page numbers
npm run serve            # http://localhost:8765 (python http.server on docs/)
npm test                 # tokens/numbers up to date + parity 32/32
python -m pytest -q tests
npm run test:links       # needs network (see the proxy note above)
node tests/test_font_swap.mjs
node scripts/qa_screens.mjs http://localhost:8765/ qa/screens [--full] [--motion]
node scripts/build_icons.mjs
python scripts/build_media.py --src <downloads> --hero <hero.png> --sensor <sensor.png>
cd video && npm install && npm run tokens && node scripts/capture.cjs
```

## 8. Rules that must keep holding

- Every project number on the page comes from `results/` through `build_stats.mjs`; every external fact has its source link; simulated results say "simulated".
- Only transform/opacity animate on text; snap to whole pixels at rest; seeded randomness only; ambient loops pause off-screen and in hidden tabs; reduced motion shows end states.
- Nothing closer than the safe areas to any edge (page, panel, image, video).
- One brand source: change `brand/tokens.json`, run `npm run tokens`, and both site and video follow.
