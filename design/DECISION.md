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
