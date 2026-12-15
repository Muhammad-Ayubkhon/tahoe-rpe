"""PERSIST loading, manifest construction and set/RPE alignment.

Responsible (proposal §08): Muhammad Ayubkhon Sharipkhonov — data audit, skeleton/timestamp
loading, set/RPE alignment.

Only the Azure Kinect skeleton streams and the JSON metadata are used. IMU (physilog),
ECG/HRV (faros) and flywheel files are outside the primary skeleton-only experiment.
"""
from __future__ import annotations

import json
import re
import zipfile
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from . import config

# Azure Kinect Body Tracking SDK joint order (32 joints)
JOINTS = [
    "PELVIS", "SPINE_NAVEL", "SPINE_CHEST", "NECK",
    "CLAVICLE_LEFT", "SHOULDER_LEFT", "ELBOW_LEFT", "WRIST_LEFT", "HAND_LEFT", "HANDTIP_LEFT", "THUMB_LEFT",
    "CLAVICLE_RIGHT", "SHOULDER_RIGHT", "ELBOW_RIGHT", "WRIST_RIGHT", "HAND_RIGHT", "HANDTIP_RIGHT", "THUMB_RIGHT",
    "HIP_LEFT", "KNEE_LEFT", "ANKLE_LEFT", "FOOT_LEFT",
    "HIP_RIGHT", "KNEE_RIGHT", "ANKLE_RIGHT", "FOOT_RIGHT",
    "HEAD", "NOSE", "EYE_LEFT", "EAR_LEFT", "EYE_RIGHT", "EAR_RIGHT",
]
J = {name: i for i, name in enumerate(JOINTS)}

BONES = [
    ("PELVIS", "SPINE_NAVEL"), ("SPINE_NAVEL", "SPINE_CHEST"), ("SPINE_CHEST", "NECK"), ("NECK", "HEAD"),
    ("SPINE_CHEST", "CLAVICLE_LEFT"), ("CLAVICLE_LEFT", "SHOULDER_LEFT"), ("SHOULDER_LEFT", "ELBOW_LEFT"),
    ("ELBOW_LEFT", "WRIST_LEFT"), ("WRIST_LEFT", "HAND_LEFT"),
    ("SPINE_CHEST", "CLAVICLE_RIGHT"), ("CLAVICLE_RIGHT", "SHOULDER_RIGHT"), ("SHOULDER_RIGHT", "ELBOW_RIGHT"),
    ("ELBOW_RIGHT", "WRIST_RIGHT"), ("WRIST_RIGHT", "HAND_RIGHT"),
    ("PELVIS", "HIP_LEFT"), ("HIP_LEFT", "KNEE_LEFT"), ("KNEE_LEFT", "ANKLE_LEFT"), ("ANKLE_LEFT", "FOOT_LEFT"),
    ("PELVIS", "HIP_RIGHT"), ("HIP_RIGHT", "KNEE_RIGHT"), ("KNEE_RIGHT", "ANKLE_RIGHT"), ("ANKLE_RIGHT", "FOOT_RIGHT"),
]

CAMERAS = ("fused", "master", "sub")

# Members extracted from the archive: skeletons + metadata only (no IMU/ECG/flywheel).
_ZIP_KEEP = re.compile(r"^PERSIST/subject_\d+/(azure/.*|flywheel/kmeter\.json|rpe_ratings\.json|time_selection\.json)$")


def extract_from_zip(zip_path: Path = config.DATA_ZIP, out_dir: Path = config.DATA_DIR.parent) -> int:
    """Extract only the skeleton streams and set/RPE metadata from PERSIST.zip."""
    n = 0
    with zipfile.ZipFile(zip_path) as zf:
        for m in zf.infolist():
            if _ZIP_KEEP.match(m.filename) and not m.is_dir():
                target = out_dir / m.filename
                if not target.exists() or target.stat().st_size != m.file_size:
                    zf.extract(m, out_dir)
                n += 1
    return n


def subjects(data_dir: Path = config.DATA_DIR) -> list[str]:
    return sorted(p.name for p in data_dir.glob("subject_*") if p.is_dir())


def _hms_to_s(t: str) -> float:
    h, m, s = t.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def build_manifest(data_dir: Path = config.DATA_DIR) -> pd.DataFrame:
    """One row per (participant, set): RPE label, file paths, timing and frame counts."""
    rows = []
    for subj in subjects(data_dir):
        p = data_dir / subj
        rpe = json.loads((p / "rpe_ratings.json").read_text())["rpe_ratings"]
        ts = json.loads((p / "time_selection.json").read_text())["non_truncated_selection"]
        set_times = ts["set_times"]
        fused_files = sorted((p / "azure").glob("azure_*.csv"), key=lambda f: int(f.stem.split("_")[1]))
        for f in fused_files:
            k = int(f.stem.split("_")[1])
            ts_col = pd.read_csv(f, usecols=["timestamp"])["timestamp"]
            t = pd.to_datetime(ts_col)
            row = dict(
                subject=subj,
                set_idx=k,
                block=(k - 1) // 3 + 1,
                rpe=rpe[k - 1] if k - 1 < len(rpe) else np.nan,
                n_rpe_labels=len(rpe),
                n_set_times=len(set_times),
                n_frames=len(t),
                duration_s=(t.iloc[-1] - t.iloc[0]).total_seconds(),
                median_dt_ms=t.diff().dt.total_seconds().median() * 1000,
                fused_file=str(f.relative_to(config.ROOT)),
                master_file=str((p / "azure" / f"master_{k}" / "positions_3d.csv").relative_to(config.ROOT)),
                sub_file=str((p / "azure" / f"sub_{k}" / "positions_3d.csv").relative_to(config.ROOT)),
            )
            if k - 1 < len(set_times):
                st = set_times[k - 1]
                row["set_start_s"] = _hms_to_s(st["start"])
                row["set_end_s"] = _hms_to_s(st["end"])
                row["first_frame_s"] = (t.iloc[0] - t.iloc[0].normalize()).total_seconds()
                row["start_offset_s"] = row["first_frame_s"] - row["set_start_s"]
                row["set_coverage"] = row["duration_s"] / (row["set_end_s"] - row["set_start_s"])
            rows.append(row)
    return pd.DataFrame(rows)


@dataclass
class Skeleton:
    pos: np.ndarray            # (T, 32, 3) millimetres, camera / fused coordinates
    conf: np.ndarray | None    # (T, 32) Azure confidence: 0 none, 1 low, 2 medium; None for fused
    fps: float = config.FPS


@lru_cache(maxsize=512)
def load_skeleton(subject: str, set_idx: int, camera: str = "fused",
                  data_dir: Path = config.DATA_DIR) -> Skeleton:
    base = data_dir / subject / "azure"
    if camera == "fused":
        d = pd.read_csv(base / f"azure_{set_idx}.csv")
        cols = [f"{j} ({a})" for j in JOINTS for a in "xyz"]
        pos = d[cols].to_numpy(float).reshape(len(d), 32, 3)
        return Skeleton(pos=pos, conf=None)
    if camera not in ("master", "sub"):
        raise ValueError(camera)
    d = pd.read_csv(base / f"{camera}_{set_idx}" / "positions_3d.csv", sep=";")
    # body_idx == -1 marks a frame without a tracked body; keep the dominant body otherwise
    valid = d[d["body_idx"] >= 0]
    if valid.empty:
        raise ValueError(f"no tracked body in {subject} set {set_idx} ({camera})")
    dominant = valid["body_idx"].mode().iloc[0]
    d = d[d["body_idx"] == dominant]
    cols = [f"{j} ({a})" for j in JOINTS for a in "xyz"]
    pos = d[cols].to_numpy(float).reshape(len(d), 32, 3)
    conf = d[[f"{j} (c)" for j in JOINTS]].to_numpy(float)
    return Skeleton(pos=pos, conf=conf)


def camera_quality(manifest: pd.DataFrame) -> pd.DataFrame:
    """Per-set, per-camera tracking quality from the raw Azure confidence values."""
    lower = [J[j] for j in ("PELVIS", "HIP_LEFT", "HIP_RIGHT", "KNEE_LEFT", "KNEE_RIGHT",
                            "ANKLE_LEFT", "ANKLE_RIGHT", "FOOT_LEFT", "FOOT_RIGHT")]
    rows = []
    for r in manifest.itertuples():
        for cam in ("master", "sub"):
            raw = pd.read_csv(config.ROOT / getattr(r, f"{cam}_file"), sep=";", usecols=["body_idx"])
            n_total = len(raw)
            n_nobody = int((raw["body_idx"] < 0).sum())
            n_bodies = int(raw.loc[raw["body_idx"] >= 0, "body_idx"].nunique())
            sk = load_skeleton(r.subject, r.set_idx, cam)
            c = sk.conf
            rows.append(dict(
                subject=r.subject, set_idx=r.set_idx, camera=cam,
                frames=n_total, frames_without_body=n_nobody, distinct_bodies=n_bodies,
                frames_vs_fused=n_total / r.n_frames,
                conf_none_all=float((c == 0).mean()), conf_low_all=float((c == 1).mean()),
                conf_none_lower=float((c[:, lower] == 0).mean()),
                conf_low_lower=float((c[:, lower] == 1).mean()),
            ))
    return pd.DataFrame(rows)
