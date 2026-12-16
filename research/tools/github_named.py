"""Check named repositories (Appendix D of the private plan plus survey finds). This session cannot
call the GitHub REST/GraphQL API for repositories it is not attached to, so the check uses the search
endpoint with a `repo:owner/name` qualifier, which returns the same metadata.
Writes research/github_named.json. A repository that does not resolve is recorded as exists=false."""
import json, pathlib, subprocess, time
ROOT = pathlib.Path(__file__).resolve().parents[2]
NAMES = """kaist-avelab/K-Radar valeoai/RADIal valeoai/carrada_dataset ZhangAoCanada/RADDet yizhou-wang/RODNet
nutonomy/nuscenes-devkit tudelft-iv/view-of-delft-dataset dbarnes/radar-robotcar-dataset-sdk marcelsheeny/radiate_sdk
utiasASRL/pyboreas TJRadarLab/TJ4DRadSet Xiangyu-Gao/Raw_ADC_radar_dataset_for_automotive_object_detection
radarsimx/radarsimpy PreSenseRadar/OpenRadar Xiangyu-Gao/mmWave-radar-signal-processing-and-microDoppler-classification
carla-simulator/carla kopytjuk/python-fmcw MartinHahner/LiDAR_fog_sim SysCV/LiDAR_snow_sim MartinHahner/LiDAR_snow_sim
velatkilic/LISA inigodelportillo/ITU-Rpy astra-vision/rain-rendering facebookresearch/DomainBed thuml/Transfer-Learning-Library
KaiyangZhou/Dassl.pytorch jindongwang/transferlearning Jingkang50/OpenOOD kkirchheim/pytorch-ood mrnabati/CenterFusion
dstl/Stone-Soup rlabbe/filterpy rlabbe/Kalman-and-Bayesian-Filters-in-Python mrdoob/three.js pmndrs/react-three-fiber
pmndrs/drei pmndrs/postprocessing gkjohnson/three-mesh-bvh protectwise/troika theatre-js/theatre greensock/GSAP
donmccurdy/glTF-Transform KhronosGroup/glTF-Sample-Assets georgealways/lil-gui pmndrs/leva d3/d3 observablehq/plot
KaTeX/KaTeX microsoft/onnxruntime tensorflow/tfjs remotion-dev/remotion motion-canvas/motion-canvas
espressif/esp-tflite-micro espressif/esp-dl matlab-actions/setup-matlab matlab-actions/run-build
GoogleChrome/lighthouse-ci dequelabs/axe-core Armorhtk/awesome-mmwave-radar-perception Radar-Camera-Fusion/Awesome-Radar-Camera-Fusion
ZHOUYI1023/awesome-radar-perception TUMFTM/truckscenes-devkit""".split()
FIELDS = "fullName,description,stargazersCount,pushedAt,license,isArchived,isFork,language,url"
out = []
for n in NAMES:
    r = subprocess.run(["gh", "search", "repos", f"repo:{n}", "--json", FIELDS], capture_output=True, text=True)
    items = json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else []
    if not items:
        out.append({"query_name": n, "exists": False, "error": (r.stderr or "no result").strip()[:160]})
    else:
        d = items[0]; d["exists"] = True; d["query_name"] = n
        d["redirected"] = d["fullName"].lower() != n.lower()
        out.append(d)
    time.sleep(2.2)
(ROOT / "research/github_named.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
for d in out:
    if not d["exists"]: print("NOT FOUND", d["query_name"]); continue
    lic = (d.get("license") or {}).get("key", "none")
    flag = ("ARCHIVED " if d["isArchived"] else "") + ("-> " + d["fullName"] if d["redirected"] else "")
    print(f"{d['stargazersCount']:>7} {d['pushedAt'][:7]} {lic[:12]:<12} {d['query_name'][:48]:<48} {flag}")
