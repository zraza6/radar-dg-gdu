# Design decisions

Each entry: date, decision, options considered, reason, how it will be checked.

## 2026-12-16 — Art direction: A "Instrument"

- **Decision:** the v2 site follows direction A, "Instrument": the site reads as a calm precision
  measuring instrument at night (oscilloscope, spectrum analyser, cockpit display). Very dark
  blue-black ground, a faint engineering grid that appears only near data, scenes lit like a film
  set at night, signal colours that carry meaning only, a technical grotesk for text with a
  tabular or monospaced face for numbers, and measured, damped motion.
- **Options considered:** A "Instrument", B "Field notebook" (warm paper, ink diagrams),
  C "Cinema" (full-bleed documentary scenes), or a mix.
- **Chosen by:** the owner, in conversation on 2026-12-16 ("Direcția A Instrument").
- **Consequence:** the design phase builds one direction board for A (with variants of type and
  palette inside A) instead of three competing boards.
- **Check:** the direction board is shown at 1440×900 and 390×844 before any section is built.

## Carried over from v1 (already decided)

- The research core and its numbers stay; numbers flow from `results/` through generated files.
- WHO figures: 1.19 million road deaths per year (Global status report 2023); pedestrians 23%,
  cyclists 6% (WHO news release, 13 Dec 2023).
- Bosch is cited only for "own chirp-sequence modulation" from its public radar page; no logos,
  no affiliation.
- No generated real people, brands or licence plates.
- The generated dioramas and image-to-3D meshes are rejected; v2 scenes are built in code, to
  scale, animated on a timeline and cited.
- The film is landscape (16:9) only.

## 2026-12-16 — Typeface: STR Sans (a renamed subset of IBM Plex Sans)

- **Decision:** one family, IBM Plex Sans (variable, wdth 75–100, wght 100–700, SIL OFL), used for
  everything. Body at width 100; headlines and every measured value ("readouts") at width 75 with
  tabular figures, so numbers read like an instrument display. This is the direction's one bold element.
- **Options tested:** Archivo (has a width axis, but no Greek letters: α, γ, λ, σ, φ are missing),
  Hanken Grotesk (no Greek, no arrows, no tabular figures), Inter (complete, but the default choice on
  countless sites), IBM Plex Sans (complete except the superscript minus, which is set with `<sup>−</sup>`).
- **Licence care:** the web subset is renamed "STR Sans" because the OFL forbids a modified version
  from using the Reserved Font Name "Plex" (`THIRD_PARTY.md`). 106 kB WOFF2.

## 2026-12-16 — Robust-model colour changed to #B469FF

- **Why:** with the planned #B9A2FF, radar blue and the robust-model violet are almost identical
  under deuteranopia (ΔE 0.7, `design/contrast.md`). A search over saturated colours with AA contrast
  on every surface picked #B469FF: its smallest ΔE to any other signal or ink colour, under normal
  vision and all three simulated deficiencies, is 23.6.
- **Still true:** signal colours are never the only cue; every mark carries a label or a line style.

## 2026-12-16 — Provenance labels: Published, Simulated, Assumed, Exaggerated

- **Decision:** the label for literature values is "Published", not "Measured" as first planned.
- **Why:** many cited values are not measurements. ITU-R P.838-3 coefficients, for example, are
  curve fits to scattering calculations. "Published" says where a value comes from without claiming
  how it was obtained; the source popover says the rest. `sources.json` uses `kind: "published"`.

## 2026-12-16 — Charts: bars start at zero

- A bar's length encodes its value, so bar charts always start at 0 %. If a view needs to zoom into
  small differences, it uses dots with intervals instead of bars.

## 2026-12-16 — Motion libraries: GSAP and Lenis vendored; React Bits as reference

- **Asked by the owner** (links to GSAP, Lenis and React Bits), and the plan wants measured,
  choreographed motion.
- **GSAP 3.15.1** (core, ScrollTrigger): interface motion, camera blends between scene views,
  one scroll-linked reveal per section. Never for physics time.
- **Lenis 1.3.31**: smooth scrolling on desktop; off with reduced motion; native touch scrolling.
- **React Bits**: React-only, and the site has no React or build step; MIT + Commons Clause. Kept as
  a visual reference; single effects may be ported with their notice.
- **Kept for future sessions** as the project skill `.claude/skills/web-motion/` and a CLAUDE.md line.
