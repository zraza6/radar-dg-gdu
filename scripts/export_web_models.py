"""Train the two classifiers used by the website and export them for in-browser inference.

Both are trained on A_clear, C_hires, D_interf, E_urban; the rain domain is held out.
  - standard : ERM on clean source data
  - robust   : ERM on source data with physics-informed weather randomisation
BatchNorm is folded into the convolutions, weights are quantised to int8 (per output
channel) and written to docs/assets/models.json together with a small parity set of
simulator spectra and their PyTorch logits, used by tests/test_web_parity.mjs.

usage: python scripts/export_web_models.py
"""
import base64, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import torch
import torch.nn as nn
from radar_dg.sim import CLASSES
from radar_dg.train import load_domains, train_one, evaluate


def b64(a, dtype):
    return base64.b64encode(np.ascontiguousarray(a, dtype=dtype).tobytes()).decode()


def fold(conv, bn):
    w = conv.weight.detach().numpy(); b = conv.bias.detach().numpy()
    g = bn.weight.detach().numpy(); be = bn.bias.detach().numpy()
    mu = bn.running_mean.numpy(); var = bn.running_var.numpy(); s = g / np.sqrt(var + bn.eps)
    return w * s[:, None, None, None], (b - mu) * s + be


def quant(w):
    """int8 per output channel."""
    flat = w.reshape(w.shape[0], -1)
    sc = np.abs(flat).max(1) / 127 + 1e-12
    q = np.round(flat / sc[:, None]).clip(-127, 127).astype(np.int8)
    return q, sc.astype(np.float32)


def export(model):
    layers = []
    seq = model.backbone.net
    for blk in seq:
        mods = list(blk)
        for conv, bn in [(mods[0], mods[1]), (mods[3], mods[4])]:
            w, b = fold(conv, bn); q, sc = quant(w)
            layers.append({"type": "conv3x3_relu", "cin": int(w.shape[1]), "cout": int(w.shape[0]),
                           "w": b64(q, np.int8), "scale": b64(sc, np.float32), "b": b64(b, np.float32)})
        layers.append({"type": "maxpool2"})
    lin = model.backbone.proj[1]
    w = lin.weight.detach().numpy(); q, sc = quant(w)
    layers.append({"type": "dense_relu", "in": int(w.shape[1]), "out": int(w.shape[0]),
                   "w": b64(q, np.int8), "scale": b64(sc, np.float32), "b": b64(lin.bias.detach().numpy(), np.float32)})
    w = model.head.weight.detach().numpy(); q, sc = quant(w)
    layers.append({"type": "dense", "in": int(w.shape[1]), "out": int(w.shape[0]),
                   "w": b64(q, np.int8), "scale": b64(sc, np.float32), "b": b64(model.head.bias.detach().numpy(), np.float32)})
    return layers


if __name__ == "__main__":
    data = load_domains(300, seed=0, randomized=True)
    out = {"classes": CLASSES, "input": [1, 32, 32], "trained_without": "B_rain", "models": {}}
    accs = {}
    for name, key in [("standard", "erm"), ("robust", "erm+rand")]:
        r, model, _ = train_one(key, data, "B_rain", seed=0, epochs=15)
        model.eval()
        out["models"][name] = export(model)
        accs[name] = {"rain_acc": r["target_acc"], "src_val_acc": r["src_val_acc"]}
        print(name, accs[name], flush=True)
        if name == "standard":
            std_model = model
        else:
            rob_model = model
    out["accuracy"] = accs
    # parity set: 8 rain + 8 clear spectra, with float logits from PyTorch
    X = torch.cat([data["B_rain"][0][::150], data["A_clear"][0][::150]])
    with torch.no_grad():
        out["parity"] = {"x": b64(X.numpy(), np.float32), "n": int(len(X)),
                         "standard_logits": std_model(X)[0].numpy().round(4).tolist(),
                         "robust_logits": rob_model(X)[0].numpy().round(4).tolist()}
    os.makedirs("docs/assets", exist_ok=True)
    json.dump(out, open("docs/assets/models.json", "w"))
    print("size KB", os.path.getsize("docs/assets/models.json") / 1024)
