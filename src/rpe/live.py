"""Webcam demo support: MediaPipe Pose -> Azure-Kinect-style skeleton -> the same pipeline.

This is a *demonstration* of the pipeline on new input, not a validation of the models:
* MediaPipe estimates 3D from a single RGB camera; PERSIST used two depth cameras.
* Joints that MediaPipe lacks (pelvis, spine, neck, clavicles) are interpolated.
* PERSIST used flywheel squats; a webcam user does ordinary squats.
* The models themselves predict close to the training average for unseen people (main result).
"""
from __future__ import annotations

import pickle

import numpy as np
import pandas as pd

from . import config
from .dataset import PRIMARY, build_segments, feature_columns
from .live_core import (MP, VIS_THRESHOLD, fatigue_summary, mediapipe_to_kinect, rep_metrics,  # noqa: F401
                        resample, row, set_features)
from .models import fit_selected
from .preprocess import canonicalize
from .segmentation import detect_reps


def count_reps(pos: np.ndarray, conf: np.ndarray | None, fps: float = config.FPS) -> int:
    if len(pos) < int(2 * fps):
        return 0
    try:
        canon = canonicalize(pos, conf)
    except (ValueError, np.linalg.LinAlgError, FloatingPointError):
        return 0
    return len(detect_reps(canon["height"], fps))


def train_models(fast: bool = False) -> dict:
    """The four condition models trained on all 12 PERSIST participants (cached)."""
    cache = config.CACHE_DIR / f"webcam_models_{PRIMARY.key}_{'fast' if fast else 'full'}.pkl"
    if cache.exists():
        with open(cache, "rb") as f:
            return pickle.load(f)
    table, _ = build_segments(PRIMARY)
    models = {}
    for seg, rep in config.CONDITIONS:
        d = table[table.segment == seg]
        cols = feature_columns(d, rep)
        model, desc = fit_selected(d[cols].to_numpy(float), d.rpe.to_numpy(float), d.subject.to_numpy(), fast=fast)
        models[(seg, rep)] = (model, cols, desc)
    models["train_mean"] = float(table[table.segment == "early"].rpe.mean())
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with open(cache, "wb") as f:
        pickle.dump(models, f)
    return models


def predict_recording(pos: np.ndarray, conf: np.ndarray | None, models: dict,
                      fps: float = config.FPS) -> tuple[pd.DataFrame, dict]:
    """Run one recorded set through the primary pipeline and the four condition models."""
    feats, info = set_features(pos, conf, fps)
    rows = []
    for seg, rep in config.CONDITIONS:
        model, cols, desc = models[(seg, rep)]
        rows.append(dict(segment=seg, representation=rep, predicted_rpe=float(model.predict(row(feats[seg], cols))[0]),
                         reps_used=len(info["parts"][seg]), model=desc))
    return pd.DataFrame(rows), info
