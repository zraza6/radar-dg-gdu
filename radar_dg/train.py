"""Leave-one-domain-out training / evaluation."""
from __future__ import annotations

import time
import numpy as np
import torch
import torch.nn.functional as F

from .sim import DOMAINS, CLASSES, make_dataset, normalize, Randomization
from .models import build

torch.set_num_threads(2)


def load_domains(n_per_class: int, seed: int = 0, randomized: bool = False):
    """Clean data for every domain. With randomized=True, also an augmented
    copy of every domain (key suffix '+rand'), used only when that domain is a
    *source* domain."""
    data = {}
    for i, d in enumerate(DOMAINS):
        X, y = make_dataset(d, n_per_class, seed=1000 * seed + i)
        data[d.name] = (torch.from_numpy(normalize(X)), torch.from_numpy(y))
        if randomized:
            X, y = make_dataset(d, n_per_class, seed=1000 * seed + i + 500, randomize=Randomization())
            data[d.name + "+rand"] = (torch.from_numpy(normalize(X)), torch.from_numpy(y))
    return data


def evaluate(model, X, y, bs=512):
    model.eval()
    preds, ws = [], []
    with torch.no_grad():
        for i in range(0, len(X), bs):
            out, aux = model(X[i:i + bs])
            preds.append(out.argmax(1))
            if "w" in aux:
                ws.append(aux["w"])
    p = torch.cat(preds)
    acc = (p == y).float().mean().item()
    cm = np.zeros((len(CLASSES), len(CLASSES)), int)
    for t, q in zip(y.numpy(), p.numpy()):
        cm[t, q] += 1
    w = torch.cat(ws).numpy() if ws else None
    return acc, cm, w


def train_one(model_name, data, test_domain, seed=0, epochs=20, bs=128, lr=1e-3, verbose=False):
    """model_name: 'erm' | 'gdu', optionally with suffix '+rand' to train on the
    randomised copies of the source domains instead of the clean ones."""
    torch.manual_seed(seed); np.random.seed(seed)
    rand = model_name.endswith("+rand")
    arch = model_name.replace("+rand", "")
    domains = [k for k in data if "+" not in k]
    src = [k + ("+rand" if rand else "") for k in domains if k != test_domain]
    Xs = torch.cat([data[k][0] for k in src]); ys = torch.cat([data[k][1] for k in src])
    # 85/15 split of *source* data for training-domain validation (no peeking at the target)
    g = torch.Generator().manual_seed(seed)
    perm = torch.randperm(len(Xs), generator=g)
    n_val = int(0.15 * len(Xs))
    vi, ti = perm[:n_val], perm[n_val:]
    Xtr, ytr, Xva, yva = Xs[ti], ys[ti], Xs[vi], ys[vi]

    model = build(arch, len(CLASSES))
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    best = (-1, None)
    t0 = time.time()
    for ep in range(epochs):
        model.train()
        perm = torch.randperm(len(Xtr), generator=g)
        for i in range(0, len(Xtr), bs):
            idx = perm[i:i + bs]
            out, aux = model(Xtr[idx])
            loss = F.cross_entropy(out, ytr[idx]) + model.reg_loss(aux)
            opt.zero_grad(); loss.backward(); opt.step()
        sched.step()
        if ep == 0 and hasattr(model, "gdu"):
            model.eval()
            with torch.no_grad():
                z = model.backbone(Xtr[:4000])
            model.gdu.init_from_features(z, seed=seed)
        va, _, _ = evaluate(model, Xva, yva)
        if va > best[0]:
            best = (va, {k: v.clone() for k, v in model.state_dict().items()})
        if verbose:
            print(f"  ep{ep:02d} loss={loss.item():.3f} src_val={va:.3f}")
    model.load_state_dict(best[1])
    te_acc, cm, w = evaluate(model, *data[test_domain])
    return {"model": model_name, "test_domain": test_domain, "seed": seed,
            "src_val_acc": best[0], "target_acc": te_acc, "confusion": cm.tolist(),
            "train_time_s": time.time() - t0,
            "gate_usage": (w.mean(0).tolist() if w is not None else None)}, model, w
