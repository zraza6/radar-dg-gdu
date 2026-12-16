---
name: web-motion
description: Add or change motion on this project's pages (interface transitions, scroll-linked reveals, smooth scrolling, camera moves in the 3D scenes) with the vendored GSAP, ScrollTrigger and Lenis. Use whenever a page needs animation, a transition, scroll behaviour or a "make it feel smoother" change; also says how React Bits may and may not be used.
---

# Web motion: GSAP, ScrollTrigger, Lenis (and React Bits as a reference)

## What is installed (vendored, no build step)
- `docs/assets/vendor/gsap/` — GSAP 3.15.1 ES modules: `index.js` (gsap + CSSPlugin), `ScrollTrigger.js`
  (+ `Observer.js`). Licence: GreenSock standard "no charge" licence (see `NOTICE.md`).
- `docs/assets/vendor/lenis/` — Lenis 1.3.31 (`lenis.mjs`, `lenis.css`), MIT.
- React Bits (github.com/DavidHDev/react-bits) is **not** installed: it is React, and this site has
  no React or build step. Use it as a visual reference. If one effect is worth having, port that one
  effect to vanilla JS inside the page that uses it, keep the React Bits copyright notice in the file
  header (MIT + Commons Clause: allowed as part of a website, never redistributed or sold on its own).

## Loading them in a page
Add an import map before the page's module script (paths relative to the page):
```html
<link rel="stylesheet" href="…/docs/assets/vendor/lenis/lenis.css">
<script type="importmap">{ "imports": {
  "gsap": "…/docs/assets/vendor/gsap/index.js",
  "gsap/ScrollTrigger": "…/docs/assets/vendor/gsap/ScrollTrigger.js",
  "lenis": "…/docs/assets/vendor/lenis/lenis.mjs" } }</script>
```
```js
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
gsap.registerPlugin(ScrollTrigger);
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const lenis = new Lenis({ autoRaf: false, lerp: 0.12 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
}
```
Working examples: `design/directions/instrument.js` (Lenis + one ScrollTrigger reveal) and
`design/spike/stage.js` (GSAP blend between camera views).

## Rules (from the project plan; they override taste)
1. **Physics time is never eased.** Scene clocks, vehicle motion, rain and timelines stay linear and
   deterministic. GSAP is for interface motion and camera moves between views only.
2. **Reduced motion:** no Lenis, no reveals; state changes are instant. Test with
   `reducedMotion: "reduce"` in Playwright as well as with motion on.
3. **One orchestrated moment per section, not a fade-up on every block.** Motion answers an action
   or reveals data once (`once: true`). No scroll-jacking: Lenis smooths native scroll, it never pins
   or hijacks it; keep touch scrolling native (Lenis default).
4. **Durations and curves come from the tokens** (`design/tokens-v2.json` motion): 120 / 220 / 380 /
   680 ms; ease-out `cubic-bezier(0.22, 1, 0.36, 1)` ≈ GSAP `power3.out`; camera blends 600–900 ms
   `power2.inOut`.
5. **Deterministic renders:** in `?render=1` mode and in `renderAt(t)` skip tweens (jump to the end)
   so the same time gives the same frame.
6. **Budget:** GSAP core ≈ 29 kB gzip, ScrollTrigger ≈ 19 kB, Lenis ≈ 6 kB. Load them only on pages
   that use them; never on the first view unless the first view needs them.

## Checking a change
- Motion on: sample values during the animation (see the camera sampling in the session history:
  `window.__spike.cameraPosition()` over 1 s) or compare attribute values before/after a scroll.
- Motion off: screenshots with reduced motion must show the final state with no errors.
- Updating a library: `npm pack gsap@x lenis@y`, minify each ES module with esbuild **without
  bundling** (`--minify --format=esm`), keep `NOTICE.md`, update `THIRD_PARTY.md`.
