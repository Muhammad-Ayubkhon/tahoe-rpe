"""Numpy/scipy-only part of the live pipeline: MediaPipe landmarks -> features -> condition models.

Shared by the local server (sklearn models) and the static web build, where it runs in the browser
under Pyodide with the models exported to JSON. It must not import pandas, sklearn or torch.
"""
from __future__ import annotations

import numpy as np

from . import config
from .data import JOINTS
from .features import _rep_descriptors, frame_signals, spatial_features, spatiotemporal_features
from .preprocess import canonicalize
from .segmentation import detect_reps, split_early_late

# MediaPipe Pose landmark indices (33 landmarks)
MP = dict(NOSE=0, EYE_LEFT=2, EYE_RIGHT=5, EAR_LEFT=7, EAR_RIGHT=8,
          SHOULDER_LEFT=11, SHOULDER_RIGHT=12, ELBOW_LEFT=13, ELBOW_RIGHT=14,
          WRIST_LEFT=15, WRIST_RIGHT=16, INDEX_LEFT=19, INDEX_RIGHT=20, THUMB_LEFT=21, THUMB_RIGHT=22,
          HIP_LEFT=23, HIP_RIGHT=24, KNEE_LEFT=25, KNEE_RIGHT=26, ANKLE_LEFT=27, ANKLE_RIGHT=28,
          FOOT_LEFT=31, FOOT_RIGHT=32)
VIS_THRESHOLD = 0.5


def mediapipe_to_kinect(lm: np.ndarray, vis: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(T,33,3) landmarks + (T,33) visibility -> (T,32,3) Kinect-order joints + (T,32) confidence
    (2 = visible, 0 = missing, so preprocessing interpolates it like an untracked Azure joint)."""
    T = len(lm)
    out = np.zeros((T, len(JOINTS), 3))
    conf = np.zeros((T, len(JOINTS)))
    g = lambda n: lm[:, MP[n]]                     # noqa: E731
    v = lambda *ns: np.min([vis[:, MP[n]] for n in ns], axis=0)  # noqa: E731
    pelvis = (g("HIP_LEFT") + g("HIP_RIGHT")) / 2
    neck = (g("SHOULDER_LEFT") + g("SHOULDER_RIGHT")) / 2
    trunk_v = v("HIP_LEFT", "HIP_RIGHT", "SHOULDER_LEFT", "SHOULDER_RIGHT")
    derived = {
        "PELVIS": (pelvis, v("HIP_LEFT", "HIP_RIGHT")),
        "SPINE_NAVEL": (pelvis + 0.35 * (neck - pelvis), trunk_v),
        "SPINE_CHEST": (pelvis + 0.70 * (neck - pelvis), trunk_v),
        "NECK": (neck, v("SHOULDER_LEFT", "SHOULDER_RIGHT")),
        "CLAVICLE_LEFT": ((neck + g("SHOULDER_LEFT")) / 2, v("SHOULDER_LEFT", "SHOULDER_RIGHT")),
        "CLAVICLE_RIGHT": ((neck + g("SHOULDER_RIGHT")) / 2, v("SHOULDER_LEFT", "SHOULDER_RIGHT")),
        "HEAD": ((g("EAR_LEFT") + g("EAR_RIGHT")) / 2, v("EAR_LEFT", "EAR_RIGHT")),
        "HAND_LEFT": (g("INDEX_LEFT"), v("INDEX_LEFT")), "HAND_RIGHT": (g("INDEX_RIGHT"), v("INDEX_RIGHT")),
        "HANDTIP_LEFT": (g("INDEX_LEFT"), v("INDEX_LEFT")), "HANDTIP_RIGHT": (g("INDEX_RIGHT"), v("INDEX_RIGHT")),
    }
    for j, name in enumerate(JOINTS):
        if name in derived:
            p, c = derived[name]
        else:
            p, c = g(name), v(name)
        out[:, j] = p
        conf[:, j] = np.where(c >= VIS_THRESHOLD, 2.0, 0.0)
    return out, conf


def resample(times: np.ndarray, pos: np.ndarray, conf: np.ndarray, fps: float = config.FPS):
    """Resample an irregularly timed recording to a fixed frame rate (as in PERSIST)."""
    times = np.asarray(times, float) - times[0]
    t_new = np.arange(0, times[-1], 1 / fps)
    flat = pos.reshape(len(pos), -1)
    p = np.stack([np.interp(t_new, times, flat[:, k]) for k in range(flat.shape[1])], 1)
    c = np.stack([np.interp(t_new, times, conf[:, k]) for k in range(conf.shape[1])], 1)
    return p.reshape(len(t_new), *pos.shape[1:]), np.where(c >= 1.0, 2.0, 0.0)


def rep_metrics(sig: dict, reps: list, parts: dict, fps: float = config.FPS) -> list[dict]:
    """Per-repetition tempo and depth (the same descriptors the spatiotemporal features use)."""
    early = {(r.start, r.end) for r in parts.get("early", [])}
    late = {(r.start, r.end) for r in parts.get("late", [])}
    out = []
    for i, r in enumerate(reps, 1):
        d = _rep_descriptors(sig, r, fps)
        seg = "early" if (r.start, r.end) in early else "late" if (r.start, r.end) in late else "middle"
        out.append(dict(rep=i, segment=seg, duration=d["duration"], t_descent=d["t_descent"],
                        t_ascent=d["t_ascent"], depth=d["depth"], knee_rom=d["knee_rom"],
                        hip_rom=d["hip_rom"], peak_asc_vel=d["peak_asc_vel"]))
    return out


def fatigue_summary(per_rep: list[dict]) -> dict:
    """Late vs early repetitions of the set: the within-set change seen in PERSIST (exploratory)."""
    e = [r for r in per_rep if r["segment"] == "early"]
    l_ = [r for r in per_rep if r["segment"] == "late"]
    if not e or not l_:
        return {}
    m = lambda rs, k: float(np.mean([r[k] for r in rs]))  # noqa: E731

    def pct(k):
        a, b = m(e, k), m(l_, k)
        return 100 * (b - a) / a if abs(a) > 1e-9 else 0.0
    return dict(ascent_time_change_pct=pct("t_ascent"), peak_speed_change_pct=pct("peak_asc_vel"),
                depth_change_pct=pct("depth"), early_ascent_s=m(e, "t_ascent"), late_ascent_s=m(l_, "t_ascent"))


def set_features(pos: np.ndarray, conf: np.ndarray | None, fps: float = config.FPS) -> tuple[dict, dict]:
    """Canonical frame, repetitions, early/late thirds and the features of each third."""
    canon = canonicalize(pos, conf)
    sig = frame_signals(canon, fps)
    reps = detect_reps(canon["height"], fps)
    info = dict(n_reps=len(reps), seconds=len(pos) / fps, canon=canon, reps=reps)
    if len(reps) < 2:
        raise ValueError(f"only {len(reps)} squat(s) detected; do at least 6 full squats")
    parts = split_early_late(reps)
    info["parts"] = parts
    feats = {}
    for seg, rs in parts.items():
        frames = np.arange(rs[0].start, rs[-1].end + 1)
        f = spatial_features(canon, sig, frames)
        f.update(spatiotemporal_features(sig, rs, fps))
        feats[seg] = f
    info["per_rep"] = rep_metrics(sig, reps, parts, fps)
    return feats, info


def row(feats: dict, cols: list) -> np.ndarray:
    """One feature row in the model's column order; a feature the set lacks becomes NaN (imputed)."""
    return np.array([[feats.get(c, np.nan) for c in cols]], float)


CONDITION_LABELS = {("early", "spatial"): "Ранние · поза", ("late", "spatial"): "Поздние · поза",
                    ("early", "spatiotemporal"): "Ранние · движение", ("late", "spatiotemporal"): "Поздние · движение"}


def analyse_payload(payload: dict, predict, train_mean: float) -> dict:
    """The web app's analysis of one recorded set. `predict(seg, rep, feats) -> float` runs one
    condition model; the server passes the sklearn models, the browser build their JSON export."""
    if not isinstance(payload, dict) or not {"times", "lm", "vis"} <= payload.keys():
        raise ValueError("malformed request: times, lm and vis are required")
    times = np.asarray(payload["times"], float)
    lm = np.asarray(payload["lm"], float)            # (T, 33, 3) normalised image coordinates
    vis = np.asarray(payload["vis"], float)          # (T, 33)
    w, h = float(payload.get("width", 1280)), float(payload.get("height", 720))
    if lm.ndim != 3 or lm.shape[1:] != (33, 3) or len(lm) != len(times) or len(vis) != len(lm):
        raise ValueError("malformed landmarks")
    if len(lm) < 2 * config.FPS:
        raise ValueError("Слишком короткая запись: нужно хотя бы несколько секунд с человеком в кадре.")
    order = np.argsort(times)
    times, lm, vis = times[order], lm[order], vis[order]
    keep = np.r_[True, np.diff(times) > 1e-4]
    times, lm, vis = times[keep], lm[keep], vis[keep]
    img = np.stack([lm[..., 0] * w, lm[..., 1] * h, lm[..., 2] * w], -1)
    pos, conf = mediapipe_to_kinect(img, vis)
    pos, conf = resample(times, pos, conf, config.FPS)
    try:
        feats, info = set_features(pos, conf, config.FPS)
    except ValueError as e:
        msg = str(e)
        if "squat" in msg:
            msg = "Найдено меньше двух приседаний. Проверьте, что ноги и таз видны целиком, и приседайте глубже."
        raise ValueError(msg) from e
    preds = [dict(segment=seg, representation=rep, label=CONDITION_LABELS[(seg, rep)],
                  rpe=round(float(predict(seg, rep, feats[seg])), 2), reps_used=len(info["parts"][seg]))
             for seg, rep in config.CONDITIONS]
    warnings = []
    if info["n_reps"] < config.MIN_REPS_PRIMARY:
        warnings.append(f"В обучающих данных были подходы минимум из {config.MIN_REPS_PRIMARY} приседаний.")
    lower = [23, 24, 25, 26, 27, 28]
    lost = float((vis[:, lower] < 0.5).mean())
    if lost > 0.2:
        warnings.append(f"Ноги плохо видны в {lost:.0%} кадров: встаньте дальше или под углом 45°.")
    return dict(n_reps=info["n_reps"], seconds=round(info["seconds"], 1), predictions=preds,
                model_mean=round(float(np.mean([p["rpe"] for p in preds])), 2),
                train_mean=round(float(train_mean), 2),
                reps=[{k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items()} for r in info["per_rep"]],
                fatigue={k: round(v, 2) for k, v in fatigue_summary(info["per_rep"]).items()},
                warnings=warnings)
