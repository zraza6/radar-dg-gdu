"""
Lightweight FMCW chirp-sequence radar simulator.

Each sample is a small region of interest (ROI) around one object:
N fast-time samples x M chirps -> 2D FFT -> range-Doppler spectrum (N x M).

Objects are modelled as sets of point scatterers. Micro-Doppler (pedestrian
limbs, bicycle wheels) is produced by letting a scatterer's radial velocity
change from chirp to chirp, which is how it shows up in a real chirp-sequence
radar.

"Domains" emulate the things that change between sensors and deployments:
noise floor, windowing, resolution (chirp configuration), rain, mutual
interference from other radars and multipath ghosts. The point of the project
is that a network trained on some domains has to work on an unseen one.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import numpy as np

CLASSES = ["car", "pedestrian", "cyclist", "static"]
N_FAST = 32   # fast-time samples per chirp  -> range bins
M_SLOW = 32   # chirps per frame             -> Doppler bins


@dataclass
class Domain:
    name: str
    description: str
    snr_db: float = 20.0          # SNR of a 0 dBsm reference target
    range_res: float = 0.30       # m per range bin
    vel_res: float = 0.40         # m/s per Doppler bin
    window: str = "hann"          # fast/slow-time window
    rain_scatterers: int = 0      # number of weak random rain/spray scatterers
    rain_atten_db: float = 0.0    # two-way attenuation due to rain
    interference_prob: float = 0.0
    interference_db: float = 0.0  # interference power relative to noise
    multipath: float = 0.0        # amplitude of a delayed ghost copy (0..1)
    phase_noise: float = 0.0      # chirp-to-chirp phase jitter (rad, std)
    extra: dict = field(default_factory=dict)


DOMAINS = [
    Domain("A_clear", "Reference sensor, clear weather, highway/rural",
           snr_db=22, range_res=0.30, vel_res=0.40, window="hann"),
    Domain("B_rain", "Same sensor, heavy rain: attenuation + spray clutter",
           snr_db=22, range_res=0.30, vel_res=0.40, window="hann",
           rain_scatterers=30, rain_atten_db=5),
    Domain("C_hires", "Different sensor generation: finer resolution, Blackman window",
           snr_db=18, range_res=0.20, vel_res=0.25, window="blackman"),
    Domain("D_interf", "Dense traffic: mutual interference from other radars",
           snr_db=22, range_res=0.30, vel_res=0.40, window="hann",
           interference_prob=0.8, interference_db=12),
    Domain("E_urban", "Urban canyon: multipath ghosts, oscillator phase noise, low-cost sensor",
           snr_db=16, range_res=0.40, vel_res=0.50, window="hamming",
           multipath=0.6, phase_noise=0.25),
]
DOMAIN_BY_NAME = {d.name: d for d in DOMAINS}


# ----------------------------------------------------------------------------
# object models: return list of (range_m, vel_profile[M], amplitude)
# ----------------------------------------------------------------------------
def _t_axis(dom: Domain) -> np.ndarray:
    """Slow time in 'Doppler-bin periods': a constant velocity v gives a
    phase ramp of 2*pi*(v/vel_res)*m/M over the frame."""
    return np.arange(M_SLOW)


def _car(rng, dom):
    v0 = rng.uniform(-8, 8)
    length = rng.uniform(3.8, 5.0)
    n = rng.integers(6, 12)
    r = rng.uniform(0, length, n)
    a = rng.rayleigh(1.0, n) * 3.0              # ~ +10 dBsm, strong
    a[np.argmin(r)] *= 2.0                       # bumper/plate is a strong reflector
    vel = np.tile(v0, (n, M_SLOW)) + rng.normal(0, 0.02, (n, 1))
    # wheels: small micro-Doppler
    for _ in range(2):
        rw = rng.uniform(0.6, length - 0.6)
        phase = rng.uniform(0, 2 * np.pi)
        t = _t_axis(dom)
        vw = v0 + 0.6 * abs(v0) * np.sin(2 * np.pi * t / M_SLOW * rng.uniform(1, 3) + phase)
        r = np.append(r, rw); a = np.append(a, 0.5); vel = np.vstack([vel, vw])
    return r, vel, a


def _pedestrian(rng, dom):
    v0 = rng.uniform(-2.0, 2.0)
    t = _t_axis(dom)
    f_gait = rng.uniform(0.8, 2.2)  # strides per frame
    ph = rng.uniform(0, 2 * np.pi)
    rs, vs, amps = [], [], []
    # torso
    rs.append(0.0); vs.append(v0 + 0.15 * v0 * np.sin(2 * np.pi * f_gait * t / M_SLOW * 2 + ph)); amps.append(1.0)
    # arms and legs swing in anti-phase, amplitude grows with walking speed
    for k, (amp_v, a) in enumerate([(1.2, 0.35), (1.2, 0.35), (2.0, 0.45), (2.0, 0.45)]):
        sign = 1 if k % 2 == 0 else -1
        swing = (abs(v0) + 0.6) * amp_v * 0.5
        vs.append(v0 + sign * swing * np.sin(2 * np.pi * f_gait * t / M_SLOW + ph))
        rs.append(rng.uniform(-0.2, 0.3)); amps.append(a)
    return np.array(rs), np.array(vs), np.array(amps) * rng.uniform(0.6, 1.2)


def _cyclist(rng, dom):
    v0 = rng.choice([-1, 1]) * rng.uniform(2.5, 7.0)
    t = _t_axis(dom)
    rs, vs, amps = [], [], []
    # rider + frame
    for _ in range(4):
        rs.append(rng.uniform(0, 1.7)); vs.append(np.full(M_SLOW, v0) + rng.normal(0, 0.05)); amps.append(0.9)
    # pedalling legs
    f_ped = rng.uniform(0.5, 1.5)
    for s in (1, -1):
        rs.append(rng.uniform(0.6, 1.0))
        vs.append(v0 + s * 0.9 * np.sin(2 * np.pi * f_ped * t / M_SLOW + rng.uniform(0, 6.28)))
        amps.append(0.4)
    # spokes: points on the wheel rim/spokes move between 0 and 2*v0 (rolling without slip)
    for wheel_r in (0.15, 1.55):
        for _ in range(5):
            rho = rng.uniform(0.2, 1.0)
            th0 = rng.uniform(0, 2 * np.pi)
            w_rot = rng.uniform(0.5, 2.0)
            vs.append(v0 * (1 + rho * np.cos(th0 + 2 * np.pi * w_rot * t / M_SLOW)))
            rs.append(wheel_r + rng.normal(0, 0.1)); amps.append(0.18)
    return np.array(rs), np.array(vs), np.array(amps) * rng.uniform(0.7, 1.3)


def _static(rng, dom):
    """Guardrail / pole / parked object seen from a moving ego vehicle:
    extended in range, single (ego-motion) Doppler line, no micro-Doppler."""
    v_ego = -rng.uniform(0, 8)
    kind = rng.integers(0, 2)
    if kind == 0:   # guard rail: many weak scatterers spread over range, slight Doppler spread
        n = rng.integers(10, 20)
        r = rng.uniform(0, rng.uniform(4, 8), n)
        # angle changes along the rail -> radial velocity varies slightly with range
        vel = v_ego * np.cos(np.deg2rad(rng.uniform(0, 25, (n, 1)))) * np.ones((n, M_SLOW))
        a = rng.rayleigh(0.4, n)
    else:           # pole / sign
        n = rng.integers(1, 4)
        r = rng.uniform(0, 0.4, n)
        vel = np.full((n, M_SLOW), v_ego)
        a = rng.rayleigh(1.5, n)
    return r, vel, a


OBJECTS = {"car": _car, "pedestrian": _pedestrian, "cyclist": _cyclist, "static": _static}


# ----------------------------------------------------------------------------
# signal model
# ----------------------------------------------------------------------------
def _window(name, n):
    return {"hann": np.hanning, "hamming": np.hamming, "blackman": np.blackman,
            "rect": np.ones}[name](n)


@dataclass
class Randomization:
    """Physics-informed domain randomisation of *weather-like clutter*.

    Instead of collecting data in every weather, we inject the generic physics
    of precipitation into the *source* domains with random parameters:
    many weak, distributed scatterers with a random Doppler spread, plus random
    two-way attenuation of the object. The held-out rain domain is never seen;
    its exact parameters are just one point inside these ranges.
    """
    prob: float = 0.5
    n_scatterers: tuple = (5, 60)
    vel_std: tuple = (0.3, 3.0)        # m/s
    amp: tuple = (0.03, 0.15)
    atten_db: tuple = (0.0, 8.0)


def synth_frame(cls: str, dom: Domain, rng: np.random.Generator, return_complex=False,
                randomize: "Randomization | None" = None):
    r, vel, amp = OBJECTS[cls](rng, dom)
    aug = randomize is not None and rng.random() < randomize.prob
    r = np.asarray(r, float); vel = np.atleast_2d(vel); amp = np.asarray(amp, float)

    # place the object inside the ROI (range offset), random carrier phase per scatterer
    # ROI is centred on the object's bulk Doppler (as after a detector + tracker),
    # so the patch shows velocity *relative* to the object +- one bin of jitter
    v_bulk = np.median(vel[:, 0])
    vel = vel - v_bulk + rng.uniform(-1, 1) * dom.vel_res
    ext = (r.max() - r.min()) / dom.range_res
    r = r - r.min() + dom.range_res * rng.uniform(2, max(2.5, N_FAST - ext - 3))
    phi0 = rng.uniform(0, 2 * np.pi, len(r))

    # free-space: keep amplitudes ROI-relative; apply rain attenuation
    amp = amp * 10 ** (-dom.rain_atten_db / 20)
    if aug:
        amp = amp * 10 ** (-rng.uniform(*randomize.atten_db) / 20)

    n = np.arange(N_FAST)[None, :, None]            # fast time
    # Doppler phase: integrate velocity over chirps (micro-Doppler aware)
    dphi = 2 * np.pi * (vel / dom.vel_res) / M_SLOW  # rad per chirp, per scatterer
    phase_slow = np.cumsum(dphi, axis=1)              # (K, M)
    fr = (r / dom.range_res) / N_FAST                 # cycles per fast-time sample

    sig = np.exp(1j * (2 * np.pi * fr[:, None, None] * n + phase_slow[:, None, :] + phi0[:, None, None]))
    x = np.tensordot(amp, sig, axes=1)                # (N, M)

    # rain / spray: many weak, small-velocity scatterers anywhere in the ROI
    if dom.rain_scatterers:
        k = dom.rain_scatterers
        rr = rng.uniform(0, N_FAST * dom.range_res, k)
        vv = rng.normal(0, 1.5, k)
        aa = rng.rayleigh(0.09, k)
        x += (aa[:, None, None] * np.exp(1j * (2 * np.pi * (rr / dom.range_res / N_FAST)[:, None, None] * n[0][None]
              + 2 * np.pi * (vv / dom.vel_res / M_SLOW)[:, None, None] * np.arange(M_SLOW)[None, None, :]))).sum(0)

    # randomised precipitation-like clutter (training-time only)
    if aug:
        k = int(rng.integers(*randomize.n_scatterers))
        rr = rng.uniform(0, N_FAST * dom.range_res, k)
        vv = rng.normal(0, rng.uniform(*randomize.vel_std), k)
        aa = rng.rayleigh(rng.uniform(*randomize.amp), k)
        x += (aa[:, None, None] * np.exp(1j * (2 * np.pi * (rr / dom.range_res / N_FAST)[:, None, None] * n[0][None]
              + 2 * np.pi * (vv / dom.vel_res / M_SLOW)[:, None, None] * np.arange(M_SLOW)[None, None, :]
              + rng.uniform(0, 2 * np.pi, k)[:, None, None]))).sum(0)

    # multipath ghost: delayed (longer path) and attenuated copy
    if dom.multipath > 0:
        extra = rng.uniform(1.0, 3.0)  # m of extra path
        shift = np.exp(1j * 2 * np.pi * (extra / dom.range_res / N_FAST) * np.arange(N_FAST))[:, None]
        x = x + dom.multipath * rng.uniform(0.5, 1.0) * x * shift * np.exp(1j * rng.uniform(0, 6.28))

    # oscillator phase noise: random phase per chirp
    if dom.phase_noise > 0:
        x = x * np.exp(1j * rng.normal(0, dom.phase_noise, M_SLOW))[None, :]

    # thermal noise
    noise_pow = 10 ** (-dom.snr_db / 10) * N_FAST
    x = x + np.sqrt(noise_pow / 2) * (rng.standard_normal(x.shape) + 1j * rng.standard_normal(x.shape))

    # mutual interference: a few chirps hit by a wideband burst
    if dom.interference_prob and rng.random() < dom.interference_prob:
        hit = rng.random(M_SLOW) < rng.uniform(0.1, 0.35)
        p = noise_pow * 10 ** (dom.interference_db / 10)
        burst = np.sqrt(p / 2) * (rng.standard_normal((N_FAST, hit.sum())) + 1j * rng.standard_normal((N_FAST, hit.sum())))
        burst *= np.hanning(N_FAST)[:, None] * rng.uniform(0.5, 1.5, hit.sum())[None, :]
        x[:, hit] += burst

    if return_complex:
        return x
    return range_doppler(x, dom.window)


def range_doppler(x: np.ndarray, window: str = "hann") -> np.ndarray:
    """Windowed 2D FFT -> log-magnitude range-Doppler map (dB), Doppler centred."""
    w = _window(window, N_FAST)[:, None] * _window(window, M_SLOW)[None, :]
    rd = np.fft.fft2(x * w)
    rd = np.fft.fftshift(rd, axes=1)
    return 20 * np.log10(np.abs(rd) + 1e-6).astype(np.float32)


def make_dataset(domain: Domain, n_per_class: int, seed: int = 0, randomize: "Randomization | None" = None):
    rng = np.random.default_rng(seed)
    X, y = [], []
    for ci, c in enumerate(CLASSES):
        for _ in range(n_per_class):
            X.append(synth_frame(c, domain, rng, randomize=randomize)); y.append(ci)
    X = np.stack(X)[:, None]  # (B, 1, N, M)
    return X, np.array(y, dtype=np.int64)


def normalize(X: np.ndarray) -> np.ndarray:
    """Per-sample normalisation: subtract the median (noise floor) and scale.
    A sensor-agnostic first step; the network still has to learn the rest."""
    med = np.median(X, axis=(1, 2, 3), keepdims=True)
    Xn = (X - med) / 20.0
    return np.clip(Xn, -1.0, 4.0).astype(np.float32)
