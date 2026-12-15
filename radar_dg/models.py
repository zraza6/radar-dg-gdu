"""
Models: a small CNN backbone for range-Doppler patches, a plain ERM head and a
Gated Domain Units (GDU) layer.

GDU follows the idea of Föll, Dubatovka et al., "Gated Domain Units for
Multi-source Domain Generalization" (TMLR 2023): real data is assumed to be a
mixture of latent *invariant elementary distributions* (I.E.D.). Each GDU keeps
a small set of learnable basis vectors whose kernel mean embedding represents
one elementary distribution. For an input with feature z, the similarity to
every elementary distribution gates a weighted ensemble of per-unit learners.
No domain labels are needed.

This is a compact re-implementation written for this project, not the
authors' code. Simplifications vs. the paper are listed in the README.
"""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


class Backbone(nn.Module):
    def __init__(self, feat_dim: int = 64):
        super().__init__()
        def block(cin, cout):
            return nn.Sequential(nn.Conv2d(cin, cout, 3, padding=1), nn.BatchNorm2d(cout), nn.ReLU(),
                                 nn.Conv2d(cout, cout, 3, padding=1), nn.BatchNorm2d(cout), nn.ReLU(),
                                 nn.MaxPool2d(2))
        self.net = nn.Sequential(block(1, 16), block(16, 32), block(32, 64))  # 32 -> 4
        self.proj = nn.Sequential(nn.Flatten(), nn.Linear(64 * 4 * 4, feat_dim), nn.ReLU())
        self.feat_dim = feat_dim

    def forward(self, x):
        return self.proj(self.net(x))


class ERM(nn.Module):
    def __init__(self, n_classes: int, feat_dim: int = 64):
        super().__init__()
        self.backbone = Backbone(feat_dim)
        self.head = nn.Linear(feat_dim, n_classes)

    def forward(self, x):
        return self.head(self.backbone(x)), {}

    def reg_loss(self, aux):
        return torch.zeros(())


class GDULayer(nn.Module):
    """K Gated Domain Units.

    unit k:  basis V_k in R^{m x d}  ->  mean embedding mu_k = 1/m sum_j phi(v_kj)
    gate:    beta_k(z) = <phi(z), mu_k>_H = 1/m sum_j k(z, v_kj)   (RBF kernel)
    output:  y(z) = sum_k  w_k(z) * f_k(z),   w = beta / sum(beta)
    """

    def __init__(self, feat_dim: int, n_classes: int, n_units: int = 5, m_basis: int = 10,
                 sigma: float | None = None):
        super().__init__()
        self.K, self.m = n_units, m_basis
        self.V = nn.Parameter(torch.randn(n_units, m_basis, feat_dim) * 0.5 + 0.5)
        self.log_sigma = nn.Parameter(torch.tensor(float(sigma or 1.0)).log())
        self.heads = nn.ModuleList([nn.Linear(feat_dim, n_classes) for _ in range(n_units)])

    def kernel(self, a, b):
        # a: (..., d), b: (..., d) -> RBF
        d2 = ((a - b) ** 2).sum(-1)
        s = self.log_sigma.exp()
        return torch.exp(-d2 / (2 * s * s * a.shape[-1]))

    def forward(self, z):
        # z: (B, d)
        kz = self.kernel(z[:, None, None, :], self.V[None])        # (B, K, m)
        beta = kz.mean(-1)                                           # (B, K)
        w = beta / (beta.sum(-1, keepdim=True) + 1e-8)
        logits = torch.stack([h(z) for h in self.heads], 1)         # (B, K, C)
        out = (w[..., None] * logits).sum(1)
        return out, {"w": w, "beta": beta}

    @torch.no_grad()
    def init_from_features(self, z: torch.Tensor, iters: int = 20, seed: int = 0):
        """Data-driven initialisation: k-means on backbone features, each unit's
        basis vectors are drawn from one cluster; kernel bandwidth from the
        median heuristic. Called once after a warm-up epoch."""
        g = torch.Generator().manual_seed(seed)
        C = z[torch.randperm(len(z), generator=g)[: self.K]].clone()
        for _ in range(iters):
            a = torch.cdist(z, C).argmin(1)
            for k in range(self.K):
                if (a == k).any():
                    C[k] = z[a == k].mean(0)
        a = torch.cdist(z, C).argmin(1)
        for k in range(self.K):
            pool = z[a == k] if (a == k).sum() >= self.m else z
            idx = torch.randint(len(pool), (self.m,), generator=g)
            self.V[k] = pool[idx]
        d2 = torch.cdist(z[:512], z[:512]).pow(2) / z.shape[1]
        self.log_sigma.fill_(0.5 * d2[d2 > 0].median().sqrt().log())

    def diversity_loss(self):
        """Cosine similarity between the units' mean embeddings in the RKHS:
        pushes elementary distributions apart so units specialise."""
        V = self.V
        kVV = self.kernel(V[:, None, :, None, :], V[None, :, None, :, :])  # (K, K, m, m)
        G = kVV.mean((-1, -2))                                             # <mu_k, mu_l>
        d = G.diagonal().sqrt()
        C = G / (d[:, None] * d[None, :] + 1e-8)
        off = C - torch.eye(self.K, device=V.device)
        return off.clamp(min=0).sum() / (self.K * (self.K - 1))


class GDUNet(nn.Module):
    def __init__(self, n_classes: int, feat_dim: int = 64, n_units: int = 5, m_basis: int = 10,
                 lam_div: float = 0.1, lam_ent: float = 0.01):
        super().__init__()
        self.backbone = Backbone(feat_dim)
        self.gdu = GDULayer(feat_dim, n_classes, n_units, m_basis)
        self.lam_div, self.lam_ent = lam_div, lam_ent

    def forward(self, x):
        return self.gdu(self.backbone(x))

    def reg_loss(self, aux):
        w = aux["w"]
        # batch-level balance: avoid all samples collapsing onto one unit
        p = w.mean(0)
        balance = (p * (p + 1e-8).log()).sum() + torch.log(torch.tensor(float(len(p))))
        return self.lam_div * self.gdu.diversity_loss() + self.lam_ent * balance


def build(name: str, n_classes: int) -> nn.Module:
    if name == "erm":
        return ERM(n_classes)
    if name == "gdu":
        return GDUNet(n_classes)
    raise ValueError(name)
