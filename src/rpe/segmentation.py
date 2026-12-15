"""Repetition segmentation and early/late split.

A repetition runs from a standing position (local maximum of pelvis height) through the
bottom of the squat (local minimum) back to standing. Bottoms are detected on the
canonical pelvis height with a prominence threshold relative to the set's robust range.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.signal import find_peaks

from . import config


@dataclass(frozen=True)
class Rep:
    start: int
    bottom: int
    end: int

    @property
    def length(self) -> int:
        return self.end - self.start


def detect_reps(height: np.ndarray, fps: float = config.FPS,
                prominence: float = config.REP_PROMINENCE,
                min_distance_s: float = config.REP_MIN_DISTANCE_S,
                count_cut_last: bool = False) -> list[Rep]:
    """`count_cut_last=True` also counts a final repetition whose ascent is cut off by the end of
    the recording (the default misses it, because its bottom lacks prominence on the right)."""
    h = np.asarray(height, float)
    if len(h) < 3:
        return []
    rng = np.percentile(h, 95) - np.percentile(h, 5)
    if rng <= 0:
        return []
    sig = np.append(h, h.max()) if count_cut_last else h
    bottoms, _ = find_peaks(-sig, prominence=prominence * rng, distance=max(1, int(min_distance_s * fps)))
    if len(bottoms) == 0:
        return []
    # standing points: highest point between consecutive bottoms (and before/after the first/last)
    edges = [0, *bottoms, len(h) - 1]
    tops = [edges[i] + int(np.argmax(h[edges[i]:edges[i + 1] + 1])) for i in range(len(edges) - 1)]
    return [Rep(start=tops[i], bottom=int(b), end=tops[i + 1]) for i, b in enumerate(bottoms)]


def split_early_late(reps: list[Rep], fraction: float = config.EARLY_LATE_FRACTION) -> dict[str, list[Rep]]:
    """Early = first k reps, late = last k reps with k = round(n * fraction), 1 <= k <= n // 2,
    so early and late never overlap."""
    n = len(reps)
    if n < 2:
        return {"early": [], "late": []}
    k = int(np.clip(round(n * fraction), 1, n // 2))
    return {"early": reps[:k], "late": reps[-k:]}


def split_by_time(n_frames: int, fraction: float = config.EARLY_LATE_FRACTION) -> dict[str, tuple[int, int]]:
    """Fallback split for sets where repetitions cannot be detected reliably."""
    k = int(round(n_frames * min(fraction, 0.5)))
    return {"early": (0, k), "late": (n_frames - k, n_frames)}
