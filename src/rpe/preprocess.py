"""Skeleton preprocessing: smoothing, body-centred canonical frame and size normalisation.

The canonical frame makes features independent of camera placement (so the same code
runs on the fused stream and on each single camera for the view-sensitivity analysis)
and removes body size, which would otherwise act as a participant fingerprint.

Canonical axes:  x = lateral (left hip -> right hip), y = up (against gravity),
                 z = forward (completes a right-handed frame).
Units: leg lengths (median hip-knee + knee-ankle distance, averaged over both legs).
"""
from __future__ import annotations

import warnings

import numpy as np
from scipy.signal import savgol_filter

from . import config
from .data import J

# numpy 2.0 + macOS Accelerate emits spurious matmul RuntimeWarnings; results are correct.
warnings.filterwarnings("ignore", message=".*encountered in matmul", category=RuntimeWarning)


def smooth(pos: np.ndarray, window: int = config.SMOOTH_WINDOW, order: int = config.SMOOTH_ORDER) -> np.ndarray:
    if len(pos) <= window:
        return pos.copy()
    return savgol_filter(pos, window, order, axis=0)


def interpolate_missing(pos: np.ndarray, conf: np.ndarray | None) -> np.ndarray:
    """Linearly interpolate joints whose Azure confidence is 0 (not tracked)."""
    if conf is None:
        return pos
    pos = pos.copy()
    t = np.arange(len(pos))
    for j in range(pos.shape[1]):
        bad = conf[:, j] <= 0
        if bad.all() or not bad.any():
            continue
        for a in range(3):
            pos[bad, j, a] = np.interp(t[bad], t[~bad], pos[~bad, j, a])
    return pos


def up_vector(pos: np.ndarray) -> np.ndarray:
    """Vertical axis = dominant direction of pelvis motion (squats move the pelvis
    vertically), oriented from pelvis towards the neck. Falls back to the mean
    pelvis->neck direction if the pelvis trajectory is not dominated by one axis."""
    pelvis = pos[:, J["PELVIS"]]
    trunk = (pos[:, J["NECK"]] - pelvis).mean(0)
    centred = pelvis - pelvis.mean(0)
    _, s, vt = np.linalg.svd(centred, full_matrices=False)
    explained = s[0] ** 2 / max((s ** 2).sum(), 1e-12)
    up = vt[0] if explained > 0.6 else trunk
    up = up / np.linalg.norm(up)
    if np.dot(up, trunk) < 0:
        up = -up
    return up


def canonical_rotation(pos: np.ndarray) -> np.ndarray:
    """3x3 matrix whose rows are the canonical (lateral, up, forward) axes."""
    up = up_vector(pos)
    lat = (pos[:, J["HIP_RIGHT"]] - pos[:, J["HIP_LEFT"]]).mean(0)
    lat = lat - np.dot(lat, up) * up
    lat /= np.linalg.norm(lat)
    fwd = np.cross(lat, up)
    return np.stack([lat, up, fwd])


def leg_length(pos: np.ndarray) -> float:
    def seg(a, b):
        return np.median(np.linalg.norm(pos[:, J[a]] - pos[:, J[b]], axis=1))
    left = seg("HIP_LEFT", "KNEE_LEFT") + seg("KNEE_LEFT", "ANKLE_LEFT")
    right = seg("HIP_RIGHT", "KNEE_RIGHT") + seg("KNEE_RIGHT", "ANKLE_RIGHT")
    return float((left + right) / 2)


def canonicalize(pos: np.ndarray, conf: np.ndarray | None = None, *, do_smooth: bool = True,
                 do_scale: bool = True) -> dict:
    """Return the canonicalised skeleton of one set.

    Output dict:
        pos      (T, 32, 3) joints in canonical axes, pelvis-relative per frame, scaled
        height   (T,)       pelvis height relative to its 95th percentile (standing ~ 0)
        scale    float      leg length in mm used for normalisation
        R        (3, 3)     rotation (rows = canonical axes in input coordinates)
    """
    pos = interpolate_missing(np.asarray(pos, float), conf)
    if do_smooth:
        pos = smooth(pos)
    R = canonical_rotation(pos)
    scale = leg_length(pos) if do_scale else 1000.0
    rot = pos @ R.T                                   # (T, 32, 3) in canonical axes, mm
    pelvis = rot[:, J["PELVIS"]]
    rel = (rot - pelvis[:, None, :]) / scale
    h = pelvis[:, 1] / scale
    height = h - np.percentile(h, 95)
    return dict(pos=rel, height=height, scale=scale, R=R)
