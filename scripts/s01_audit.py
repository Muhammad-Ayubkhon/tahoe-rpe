"""Stage 1 — data audit, set/RPE alignment checks, camera-view quality, repetition counts.

Proposal milestones "Dataset access and audit" and "Reproduce and preprocess".
Outputs: results/tables/{manifest, alignment_checks, camera_quality, camera_quality_summary,
segmentation_summary}.csv and figures 01–04.
"""
import _bootstrap  # noqa: F401
import numpy as np
import pandas as pd

from rpe import config, viz
from rpe.data import build_manifest, camera_quality, load_skeleton
from rpe.preprocess import canonicalize
from rpe.segmentation import detect_reps, split_early_late
from rpe.utils import save_table, write_run_info


def main():
    m = build_manifest()
    save_table(m.drop(columns=["fused_file", "master_file", "sub_file"]), "manifest")

    # ---------------- alignment checks
    checks = []
    for s, d in m.groupby("subject"):
        checks.append(dict(
            subject=s, sets_with_skeleton=len(d), rpe_labels=int(d.n_rpe_labels.iloc[0]),
            set_times=int(d.n_set_times.iloc[0]),
            labels_match_sets=bool(d.n_rpe_labels.iloc[0] == len(d)),
            rpe_in_borg_range=bool(d.rpe.between(6, 20).all()),
            frame_interval_ms=round(float(d.median_dt_ms.median()), 3),
            max_abs_start_offset_s=round(float(d.start_offset_s.abs().max()), 3),
            min_set_coverage=round(float(d.set_coverage.min()), 2),
            min_set_duration_s=round(float(d.duration_s.min()), 1),
            max_set_duration_s=round(float(d.duration_s.max()), 1)))
    checks = pd.DataFrame(checks)
    save_table(checks, "alignment_checks")

    # ---------------- per-camera quality
    q = camera_quality(m)
    save_table(q, "camera_quality", md=False)
    qs = q.groupby("camera")[["frames_without_body", "distinct_bodies", "conf_none_all", "conf_low_all",
                               "conf_none_lower", "conf_low_lower"]].mean().reset_index()
    save_table(qs, "camera_quality_summary")

    # ---------------- repetition detection on every set
    seg_rows = []
    for r in m.itertuples():
        sk = load_skeleton(r.subject, r.set_idx)
        c = canonicalize(sk.pos)
        reps = detect_reps(c["height"])
        durs = [rp.length / config.FPS for rp in reps]
        seg_rows.append(dict(subject=r.subject, set_idx=r.set_idx, rpe=r.rpe, n_frames=r.n_frames,
                             n_reps=len(reps), mean_rep_s=np.mean(durs) if durs else np.nan,
                             depth_range=float(np.ptp(c["height"])), scale_mm=c["scale"],
                             set_coverage=r.set_coverage,
                             primary_included=len(reps) >= config.MIN_REPS_PRIMARY
                             and r.set_coverage >= config.MIN_COVERAGE))
    seg = pd.DataFrame(seg_rows)
    save_table(seg, "segmentation_summary", md=False)
    excl = seg[~seg.primary_included]
    save_table(excl, "excluded_sets")
    print(seg.n_reps.value_counts().sort_index().to_string())
    print(f"\n{len(seg)} sets, {seg.primary_included.sum()} included in primary analysis, "
          f"{len(excl)} excluded (< {config.MIN_REPS_PRIMARY} reps or coverage < {config.MIN_COVERAGE}):")
    print(excl[["subject", "set_idx", "n_reps", "n_frames", "set_coverage"]].to_string(index=False))

    # ---------------- figures
    viz.rpe_by_set(m)
    viz.quality_heatmap(q)
    sk = load_skeleton("subject_03", 7)
    c = canonicalize(sk.pos)
    reps = detect_reps(c["height"])
    viz.segmentation_example(c["height"], reps, split_early_late(reps),
                             "Repetition segmentation and early/late thirds (subject_03, set 7)")
    viz.skeleton_poses(c, {"standing": reps[2].start, "bottom": reps[2].bottom})
    write_run_info("audit", dict(n_sets=len(m), n_included=int(seg.primary_included.sum())))


if __name__ == "__main__":
    main()
