# Generated media

All stills here were generated with Higgsfield and optimised by `scripts/build_media.py`
(AVIF + WebP at 720 and 1344 px, plus a 24 px blurred placeholder inlined in `../media.js`).
The hosted originals stay listed in `../media.js` under `remote` and are used as a fallback.

| File stem | Source (hosted original) |
|---|---|
| `scenario-<id>` (13 files) | `RADAR_MEDIA.remote.scenarios[<id>]` in `../media.js` |

Not used on the site: the first hero video and the hero/concept stills. They show a car styled
like a real production model, which the brand rules exclude.

To rebuild after downloading the originals into one folder (`scenario-<id>.png`):

```bash
python scripts/build_media.py --src ~/Downloads/radar-media [--hero night-road.png]
```
