# Research summary

_Last updated 2026-12-16._

- **Decision:** art direction A "Instrument" (`design/DECISION.md`).
- **Source register:** 13 entries re-verified (`sources.json`). Four still have open questions:
  the TMLR venue of GDU, where arXiv 2405.12736 supports the radar-vs-LiDAR nuance, where the
  survey gives 35 dB/km, and the units of Goodin's coefficient.
- **Validation 1 (ITU-R P.838-3):** 77 GHz matches exactly; X-band now uses the 9 GHz row (`validation/itu_p838.md`).
- **v1 number audit:** eight issues found and fixed on v2 (`notes/v1-number-audit.md`); scenario texts
  with numbers are now filled from the model. Not yet on the live site.
- **Validation 2 (fog, gases):** ITU-R P.840-9 implemented and matched to ITU-Rpy; radar fog term
  added (`validation/itu_p840.md`). Gas absorption is negligible at these ranges.
- **GitHub survey:** 80 queries, 1631 results, 64 evaluated, 157 triaged (`github_survey.md`);
  ranked plan in `improvement_plan.md`. Best real-data path: CARRADA (clear weather), then K-Radar.
- **Weak points found:** the LiDAR 35 dB/km anchor (secondary source, fog/smoke references);
  Goodin's coefficient units; Marshall–Palmer and Atlas verified bibliographically via Crossref; their coefficients confirmed in arXiv papers that quote them (2204.03151, 1901.02163; 2304.01477 for the fall speed). The originals have no open-access copy and the publishers block automated reads.
- **Next:** remaining validations (official stopping table, WHO cross-check, FMCW conventions),
  website benchmarks, then P-02 (test-time adaptation) and P-03 (OOD).
