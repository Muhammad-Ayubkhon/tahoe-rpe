"""Stage 2 — segment the sets, extract spatial-only and spatiotemporal features.

Outputs: data/cache/segments_<key>.pkl, results/tables/{segments_overview, feature_dictionary}.csv
"""
import _bootstrap  # noqa: F401
import pandas as pd

from rpe.dataset import PRIMARY, build_segments, feature_columns
from rpe.utils import save_table, write_run_info

DESCRIPTIONS = {
    "S_pose": "normalised joint coordinate (pelvis-relative, canonical axes, leg lengths)",
    "S_": "distribution statistic of a per-frame angle / position signal (order-invariant)",
    "T_traj": "phase-normalised mean repetition trajectory (10 phases) or inter-rep variability",
    "T_cadence": "repetitions per second within the segment",
    "T_": "per-repetition kinematic descriptor aggregated over the segment's reps (mean / CV / slope)",
}


def describe(col: str) -> str:
    for k, v in DESCRIPTIONS.items():
        if col.startswith(k):
            return v
    return ""


def main():
    table, seqs = build_segments(PRIMARY, use_cache=False)
    ov = table.groupby("segment").agg(segments=("rpe", "size"), participants=("subject", "nunique"),
                                      reps_per_segment=("n_reps_segment", "mean"),
                                      frames_per_segment=("seg_frames", "mean"), rpe_mean=("rpe", "mean"))
    save_table(ov.reset_index(), "segments_overview")
    rows = []
    for rep in ("spatial", "spatiotemporal"):
        for c in feature_columns(table, rep):
            rows.append(dict(representation=rep, feature=c, description=describe(c)))
    fd = pd.DataFrame(rows)
    save_table(fd, "feature_dictionary", md=False)
    print(ov.to_string())
    print(fd.groupby("representation").size().to_string())
    print("sequence tensor example:", next(iter(seqs.values())).shape, "(reps, channels, time)")
    write_run_info("features", dict(variant=PRIMARY.label, n_segments=len(table)))


if __name__ == "__main__":
    main()
