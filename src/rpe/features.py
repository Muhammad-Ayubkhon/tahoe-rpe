"""Spatial-only and spatiotemporal skeleton representations.

Responsible (proposal §08): Temurbek Maksudov — skeleton feature engineering.

* Spatial-only features summarise the distribution of normalised joint positions and
  joint angles over the frames of a segment. They are permutation-invariant over frames:
  shuffling the frame order leaves them unchanged (verified in tests/test_features.py).
* Spatiotemporal features keep movement order and dynamics: phase-normalised repetition
  trajectories, velocities, accelerations/jerk, phase durations and within-segment trends.
* Sequence tensors (reps x channels x time) feed the compact temporal CNN.
"""
from __future__ import annotations

import numpy as np

from . import config
from .data import J
from .segmentation import Rep, detect_reps

POSE_JOINTS = ["SPINE_NAVEL", "SPINE_CHEST", "NECK", "HEAD", "SHOULDER_LEFT", "SHOULDER_RIGHT",
               "HIP_LEFT", "HIP_RIGHT", "KNEE_LEFT", "KNEE_RIGHT", "ANKLE_LEFT", "ANKLE_RIGHT",
               "FOOT_LEFT", "FOOT_RIGHT"]
STATS = {
    "mean": lambda x: np.mean(x, 0),
    "std": lambda x: np.std(x, 0),
    "p05": lambda x: np.percentile(x, 5, 0),
    "p50": lambda x: np.percentile(x, 50, 0),
    "p95": lambda x: np.percentile(x, 95, 0),
}
TRAJ_SIGNALS = ["height", "height_vel", "knee_mean", "hip_mean", "ankle_mean", "trunk_incl", "knee_width_ratio"]
SEQ_CHANNELS = ["height", "height_vel", "knee_left", "knee_right", "hip_left", "hip_right",
                "ankle_left", "ankle_right", "trunk_incl", "knee_width_ratio"]


def _angle(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Angle at b (degrees) for (T,3) arrays."""
    u, v = a - b, c - b
    cos = np.sum(u * v, -1) / (np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1) + 1e-9)
    return np.degrees(np.arccos(np.clip(cos, -1, 1)))


def frame_signals(canon: dict, fps: float = config.FPS) -> dict[str, np.ndarray]:
    """Per-frame interpretable signals (all length T) from a canonicalised set."""
    p = canon["pos"]
    g = lambda name: p[:, J[name]]  # noqa: E731
    up = np.array([0.0, 1.0, 0.0])
    s = {
        "height": canon["height"],
        "knee_left": _angle(g("HIP_LEFT"), g("KNEE_LEFT"), g("ANKLE_LEFT")),
        "knee_right": _angle(g("HIP_RIGHT"), g("KNEE_RIGHT"), g("ANKLE_RIGHT")),
        "hip_left": _angle(g("SPINE_CHEST"), g("HIP_LEFT"), g("KNEE_LEFT")),
        "hip_right": _angle(g("SPINE_CHEST"), g("HIP_RIGHT"), g("KNEE_RIGHT")),
        "ankle_left": _angle(g("KNEE_LEFT"), g("ANKLE_LEFT"), g("FOOT_LEFT")),
        "ankle_right": _angle(g("KNEE_RIGHT"), g("ANKLE_RIGHT"), g("FOOT_RIGHT")),
        "trunk_incl": _angle(g("NECK"), np.zeros_like(g("NECK")), np.broadcast_to(up, g("NECK").shape)),
        "head_flex": 180 - _angle(g("HEAD"), g("NECK"), g("SPINE_CHEST")),
    }
    trunk = g("NECK")
    s["trunk_lateral"] = np.degrees(np.arctan2(trunk[:, 0], trunk[:, 1]))
    ankle_w = np.abs(g("ANKLE_RIGHT")[:, 0] - g("ANKLE_LEFT")[:, 0])
    knee_w = np.abs(g("KNEE_RIGHT")[:, 0] - g("KNEE_LEFT")[:, 0])
    s["stance_width"] = ankle_w
    s["knee_width_ratio"] = knee_w / (ankle_w + 1e-3)
    mid_ankle = (g("ANKLE_LEFT") + g("ANKLE_RIGHT")) / 2
    s["pelvis_over_ankle_lat"] = -mid_ankle[:, 0]   # pelvis is the origin of each frame
    s["pelvis_over_ankle_fwd"] = -mid_ankle[:, 2]
    s["knee_mean"] = (s["knee_left"] + s["knee_right"]) / 2
    s["hip_mean"] = (s["hip_left"] + s["hip_right"]) / 2
    s["ankle_mean"] = (s["ankle_left"] + s["ankle_right"]) / 2
    s["knee_asym"] = s["knee_left"] - s["knee_right"]
    s["hip_asym"] = s["hip_left"] - s["hip_right"]
    s["height_vel"] = np.gradient(s["height"]) * fps
    return s


# ------------------------------------------------------------------ spatial-only
SPATIAL_SIGNALS = ["height", "knee_left", "knee_right", "hip_left", "hip_right", "ankle_left", "ankle_right",
                   "trunk_incl", "head_flex", "trunk_lateral", "stance_width", "knee_width_ratio",
                   "pelvis_over_ankle_lat", "pelvis_over_ankle_fwd", "knee_asym", "hip_asym"]


def spatial_features(canon: dict, signals: dict, frames: np.ndarray) -> dict[str, float]:
    """Order-invariant distribution statistics over the frames of a segment."""
    out = {}
    pose = canon["pos"][frames][:, [J[j] for j in POSE_JOINTS]]          # (n, 14, 3)
    for stat, fn in STATS.items():
        v = fn(pose)
        for ji, jn in enumerate(POSE_JOINTS):
            for ai, ax in enumerate("xyz"):
                out[f"S_pose_{jn}_{ax}_{stat}"] = float(v[ji, ai])
        for name in SPATIAL_SIGNALS:
            out[f"S_{name}_{stat}"] = float(fn(signals[name][frames]))
    return out


# ------------------------------------------------------------------ spatiotemporal
def _resample(x: np.ndarray, n: int) -> np.ndarray:
    t = np.linspace(0, 1, len(x))
    return np.interp(np.linspace(0, 1, n), t, x)


def _rep_descriptors(sig: dict, rep: Rep, fps: float) -> dict[str, float]:
    sl = slice(rep.start, rep.end + 1)
    h, v = sig["height"][sl], sig["height_vel"][sl]
    acc = np.gradient(v) * fps
    jerk = np.gradient(acc) * fps
    b = rep.bottom - rep.start
    desc_v, asc_v = v[: b + 1], v[b:]
    knee_v = np.gradient(sig["knee_mean"][sl]) * fps
    hip_v = np.gradient(sig["hip_mean"][sl]) * fps
    dur = (rep.end - rep.start) / fps
    t_desc, t_asc = b / fps, (rep.end - rep.bottom) / fps
    still = np.abs(v) < 0.1 * (np.abs(v).max() + 1e-9)
    near_bottom = still[max(0, b - int(0.5 * fps)): b + int(0.5 * fps)]
    return {
        "duration": dur,
        "t_descent": t_desc,
        "t_ascent": t_asc,
        "asc_desc_ratio": t_asc / max(t_desc, 1 / fps),
        "depth": float(-h.min()),
        "knee_rom": float(np.ptp(sig["knee_mean"][sl])),
        "hip_rom": float(np.ptp(sig["hip_mean"][sl])),
        "trunk_rom": float(np.ptp(sig["trunk_incl"][sl])),
        "peak_desc_vel": float(-desc_v.min()) if len(desc_v) else 0.0,
        "peak_asc_vel": float(asc_v.max()) if len(asc_v) else 0.0,
        "mean_asc_vel": float(asc_v.mean()) if len(asc_v) else 0.0,
        "time_to_peak_asc": float(np.argmax(asc_v) / max(len(asc_v) - 1, 1)) if len(asc_v) else 0.0,
        "peak_knee_ext_vel": float(knee_v.max()),
        "peak_knee_flex_vel": float(-knee_v.min()),
        "peak_hip_ext_vel": float(hip_v.max()),
        "peak_acc": float(np.abs(acc).max()),
        "jerk_rms": float(np.sqrt(np.mean(jerk ** 2))),
        "bottom_pause": float(near_bottom.mean()) if len(near_bottom) else 0.0,
    }


def spatiotemporal_features(signals: dict, reps: list[Rep], fps: float = config.FPS) -> dict[str, float]:
    out: dict[str, float] = {}
    per_rep = [_rep_descriptors(signals, r, fps) for r in reps]
    keys = per_rep[0].keys()
    idx = np.arange(len(reps))
    for k in keys:
        vals = np.array([d[k] for d in per_rep])
        out[f"T_{k}_mean"] = float(vals.mean())
        out[f"T_{k}_cv"] = float(vals.std() / (abs(vals.mean()) + 1e-9))
        out[f"T_{k}_slope"] = float(np.polyfit(idx, vals, 1)[0]) if len(vals) > 1 else 0.0
    # phase-normalised mean repetition trajectory (keeps movement order)
    for name in TRAJ_SIGNALS:
        curves = np.stack([_resample(signals[name][r.start:r.end + 1], config.REP_RESAMPLE) for r in reps])
        mean_curve = curves.mean(0)
        phases = mean_curve.reshape(config.TRAJ_PHASES, -1).mean(1)
        for i, val in enumerate(phases):
            out[f"T_traj_{name}_ph{i}"] = float(val)
        out[f"T_traj_{name}_rep_var"] = float(curves.std(0).mean())
    seg_dur = (reps[-1].end - reps[0].start) / fps
    out["T_cadence"] = len(reps) / max(seg_dur, 1e-6)
    return out


def sequence_tensor(signals: dict, reps: list[Rep], n: int = config.REP_RESAMPLE) -> np.ndarray:
    """(n_reps, channels, n) time-normalised repetitions for the temporal CNN."""
    return np.stack([
        np.stack([_resample(signals[c][r.start:r.end + 1], n) for c in SEQ_CHANNELS]) for r in reps
    ]).astype(np.float32)


def reps_in_window(height: np.ndarray, start: int, end: int, fps: float = config.FPS) -> list[Rep]:
    """Repetitions inside a frame window (time-based fallback). If none can be detected,
    the whole window is treated as a single movement cycle."""
    local = detect_reps(height[start:end], fps)
    if local:
        return [Rep(r.start + start, r.bottom + start, r.end + start) for r in local]
    return [Rep(start, start + int(np.argmin(height[start:end])), end - 1)]
