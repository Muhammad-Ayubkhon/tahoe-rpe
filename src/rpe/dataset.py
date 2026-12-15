"""Build the segment-level dataset: one early and one late segment per set, each linked to
its parent set's single RPE label (proposal §05)."""
from __future__ import annotations

import hashlib
import json
import pickle
from dataclasses import asdict, dataclass

import numpy as np
import pandas as pd

from . import config
from .data import build_manifest, load_skeleton
from .features import (frame_signals, reps_in_window, sequence_tensor, spatial_features,
                       spatiotemporal_features)
from .preprocess import canonicalize
from .segmentation import detect_reps, split_by_time, split_early_late


@dataclass(frozen=True)
class Variant:
    """A preprocessing / segmentation variant. The default is the primary analysis."""
    camera: str = "fused"
    fraction: float = config.EARLY_LATE_FRACTION
    smooth: bool = True
    scale: bool = True
    count_cut_last: bool = False  # also count a final rep cut off by the end of the recording
    inclusion: str = "quality"   # "quality": reps & coverage criteria; "all": time-split fallback

    @property
    def key(self) -> str:
        """Cache key: variant settings + the source code that produces the features."""
        h = hashlib.md5(json.dumps(asdict(self), sort_keys=True).encode())
        for f in ("config.py", "data.py", "preprocess.py", "segmentation.py", "features.py", "dataset.py"):
            h.update((config.ROOT / "src" / "rpe" / f).read_bytes())
        return h.hexdigest()[:10]

    @property
    def label(self) -> str:
        return (f"camera={self.camera}, fraction={self.fraction:.2f}, smooth={self.smooth}, "
                f"scale={self.scale}, count_cut_last={self.count_cut_last}, inclusion={self.inclusion}")


PRIMARY = Variant()


def process_set(subject: str, set_idx: int, variant: Variant) -> dict:
    sk = load_skeleton(subject, set_idx, variant.camera)
    canon = canonicalize(sk.pos, sk.conf, do_smooth=variant.smooth, do_scale=variant.scale)
    sig = frame_signals(canon, sk.fps)
    reps = detect_reps(canon["height"], sk.fps, count_cut_last=variant.count_cut_last)
    return dict(canon=canon, signals=sig, reps=reps, fps=sk.fps)


def build_segments(variant: Variant = PRIMARY, manifest: pd.DataFrame | None = None,
                   use_cache: bool = True, verbose: bool = False) -> tuple[pd.DataFrame, dict]:
    """Returns (table, sequences).

    table: one row per (subject, set, segment) with metadata, `S_*` spatial columns and
           `T_*` spatiotemporal columns.
    sequences: {(subject, set_idx, segment): array (reps, channels, time)}.
    """
    cache = config.CACHE_DIR / f"segments_{variant.key}.pkl"
    if use_cache and cache.exists():
        with open(cache, "rb") as f:
            return pickle.load(f)
    manifest = build_manifest() if manifest is None else manifest
    rows, seqs = [], {}
    for r in manifest.itertuples():
        if np.isnan(r.rpe):
            continue
        try:
            st = process_set(r.subject, r.set_idx, variant)
        except ValueError as e:  # e.g. no tracked body in a single-camera stream
            if verbose:
                print("skip", r.subject, r.set_idx, e)
            continue
        reps, T = st["reps"], len(st["canon"]["height"])
        n_reps = len(reps)
        coverage = getattr(r, "set_coverage", 1.0)
        ok = n_reps >= config.MIN_REPS_PRIMARY and coverage >= config.MIN_COVERAGE
        if not ok and variant.inclusion == "quality":
            continue
        if ok:
            parts = split_early_late(reps, variant.fraction)
            seg_reps = parts
        else:
            windows = split_by_time(T, variant.fraction)
            seg_reps = {k: reps_in_window(st["canon"]["height"], a, b, st["fps"]) for k, (a, b) in windows.items()}
        for seg in ("early", "late"):
            rs = seg_reps[seg]
            frames = np.arange(rs[0].start, rs[-1].end + 1)
            row = dict(subject=r.subject, set_idx=r.set_idx, block=r.block, segment=seg, rpe=r.rpe,
                       n_reps_set=n_reps, set_coverage=coverage, n_reps_segment=len(rs), split_mode="reps" if ok else "time",
                       seg_start=int(frames[0]), seg_end=int(frames[-1]), seg_frames=len(frames),
                       scale_mm=st["canon"]["scale"])
            row.update(spatial_features(st["canon"], st["signals"], frames))
            row.update(spatiotemporal_features(st["signals"], rs, st["fps"]))
            rows.append(row)
            seqs[(r.subject, r.set_idx, seg)] = sequence_tensor(st["signals"], rs)
    table = pd.DataFrame(rows)
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with open(cache, "wb") as f:
        pickle.dump((table, seqs), f)
    return table, seqs


def feature_columns(table: pd.DataFrame, representation: str) -> list[str]:
    prefix = {"spatial": "S_", "spatiotemporal": "T_"}[representation]
    return [c for c in table.columns if c.startswith(prefix)]
