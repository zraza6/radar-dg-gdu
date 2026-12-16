"""Optimise the generated media for the website.

Input: the original files as downloaded from the hosted copies listed in docs/assets/media.js
(`RADAR_MEDIA.remote`), saved in one folder with the names below. Output: docs/assets/media/
(AVIF + WebP stills at two widths, MP4 + WebM hero loop) and docs/assets/media.js
(local paths, sizes, 24 px blurred placeholders and the remote fallback URLs).

    python scripts/build_media.py --src /path/to/downloads [--hero h.png] [--sensor s.png]
        [--diorama-remote urls.json]

3D scenes: `diorama-<id>.png` in --src become the scenario card stills (a 3D render of each
scene), and every docs/assets/models/<id>.glb (written by scripts/build_models.mjs) is listed
under `local.models`, so the page knows which scenes can be turned in 3D.
"""
import argparse, base64, io, json, os, subprocess, sys
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs/assets/media")
WIDTHS = [720, 1344]          # source images are 1344 px wide; never upscale


def remote_urls():
    src = open(os.path.join(ROOT, "docs/assets/media.js")).read()
    data = json.loads(src[src.index("{"):src.rindex("}") + 1])
    return data["remote"]


def placeholder(im):
    w = 24; h = max(1, round(im.height * w / im.width))
    small = im.convert("RGB").resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))
    buf = io.BytesIO(); small.save(buf, "WEBP", quality=50)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def still(name, path, widths=None):
    im = Image.open(path).convert("RGB")
    entry = {"w": im.width, "h": im.height, "ph": placeholder(im), "srcset": {}}
    for w in (widths or WIDTHS):
        if w > im.width: continue
        h = round(im.height * w / im.width)
        r = im.resize((w, h), Image.LANCZOS) if w != im.width else im
        for fmt, ext, q in [("AVIF", "avif", 58), ("WEBP", "webp", 80)]:
            fn = f"{name}-{w}.{ext}"
            r.save(os.path.join(OUT, fn), fmt, quality=q)
            entry["srcset"].setdefault(ext, []).append([f"assets/media/{fn}", w])
    return entry


def video(path):
    mp4, webm = os.path.join(OUT, "hero.mp4"), os.path.join(OUT, "hero.webm")
    common = ["-y", "-loglevel", "error", "-i", path, "-an", "-vf", "scale=1280:-2,fps=24"]
    subprocess.run(["ffmpeg", *common, "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], check=True)
    subprocess.run(["ffmpeg", *common, "-c:v", "libvpx-vp9", "-crf", "36", "-b:v", "0", "-row-mt", "1", webm], check=True)
    poster = Image.open(io.BytesIO(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True, check=True).stdout))
    return {"mp4": "assets/media/hero.mp4", "webm": "assets/media/hero.webm", "ph": placeholder(poster),
            "kb": {"mp4": os.path.getsize(mp4) // 1024, "webm": os.path.getsize(webm) // 1024}}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--src", required=True); ap.add_argument("--hero", help="new night-road hero still"); ap.add_argument("--sensor", help="radar sensor render")
    ap.add_argument("--diorama-remote", help="JSON {id: hosted URL} of the diorama originals, merged into remote.dioramas"); a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    remote = remote_urls()
    local = {"scenarios": {}}
    for k in remote["scenarios"]:
        p = os.path.join(a.src, f"scenario-{k}.png")
        if os.path.exists(p): local["scenarios"][k] = still(f"scenario-{k}", p)
    # The first hero video and the hero/concept images show a car styled like a real production
    # model, which the brand rules exclude. They stay listed in `remote` but are not used.
    # A new night-road hero (docs/assets/media/README.md) is added with --hero.
    if a.hero and os.path.exists(a.hero): local["hero"] = still("hero-road", a.hero, [720, 1344, 2400])
    if a.sensor and os.path.exists(a.sensor): local["sensor"] = still("sensor", a.sensor, [720, 1344, 2048])
    if a.diorama_remote: remote.setdefault("dioramas", {}).update(json.load(open(a.diorama_remote)))
    local["dioramas"] = {}
    for k in remote["scenarios"]:
        p = os.path.join(a.src, f"diorama-{k}.png")
        if os.path.exists(p): local["dioramas"][k] = still(f"diorama-{k}", p)
    mdir = os.path.join(ROOT, "docs/assets/models")
    mjson = os.path.join(ROOT, "scripts/models.json")
    views = {k: v.get("azimuth") for k, v in json.load(open(mjson)).items()} if os.path.exists(mjson) else {}
    local["models"] = {}
    for f in (sorted(os.listdir(mdir)) if os.path.isdir(mdir) else []):
        if not f.endswith(".glb"): continue
        k = f[:-4]; local["models"][k] = {"src": f"assets/models/{f}", "kb": os.path.getsize(os.path.join(mdir, f)) // 1024}
        if views.get(k) is not None: local["models"][k]["azimuth"] = views[k]
    body = ("/* GENERATED by scripts/build_media.py. Generated media (Higgsfield): local optimised copies first,\n"
            "   the hosted originals (`remote`) as fallback. */\n"
            "globalThis.RADAR_MEDIA = " + json.dumps({"local": local, "remote": remote}, indent=1) + ";\n")
    open(os.path.join(ROOT, "docs/assets/media.js"), "w").write(body)
    print("media:", len(local["scenarios"]), "scenarios,", len(local["dioramas"]), "dioramas,", len(local["models"]), "3D models")


if __name__ == "__main__":
    sys.exit(main())
