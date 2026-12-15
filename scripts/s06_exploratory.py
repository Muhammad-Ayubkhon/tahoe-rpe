"""Stage 6 — exploratory analyses, clearly separated from the confirmatory 2 x 2 result.

(a) Does movement actually change from early to late repetitions? Paired participant-level
    comparison of interpretable kinematic features (late − early), Wilcoxon + Holm.
(b) Which features track RPE *within* a participant? Mean within-participant Spearman
    correlation between each feature and RPE.
(c) Participant-baseline normalisation: subtract each participant's own first included set
    (same segment type) from all of their feature vectors. Uses only the test participant's
    unlabelled movement, never their RPE, so LOSO remains leakage-free. This is a deviation
    from the proposal's representation definitions and is reported as exploratory only.
"""
import _bootstrap  # noqa: F401
import numpy as np
import pandas as pd
from scipy import stats

from rpe import config, viz
from rpe.dataset import PRIMARY, build_segments, feature_columns
from rpe.evaluation import cluster_bootstrap, condition_table, contrasts, run_condition
from rpe.utils import save_table, write_run_info

KINEMATICS = {
    "T_duration_mean": "repetition duration (s)",
    "T_t_descent_mean": "descent duration (s)",
    "T_t_ascent_mean": "ascent duration (s)",
    "T_asc_desc_ratio_mean": "ascent / descent time",
    "T_peak_asc_vel_mean": "peak ascent velocity (leg lengths/s)",
    "T_mean_asc_vel_mean": "mean ascent velocity",
    "T_peak_desc_vel_mean": "peak descent velocity",
    "T_peak_knee_ext_vel_mean": "peak knee extension velocity (°/s)",
    "T_depth_mean": "squat depth (leg lengths)",
    "T_knee_rom_mean": "knee range of motion (°)",
    "T_hip_rom_mean": "hip range of motion (°)",
    "T_trunk_rom_mean": "trunk inclination range (°)",
    "T_jerk_rms_mean": "jerk RMS (smoothness)",
    "T_bottom_pause_mean": "pause at bottom (fraction)",
    "T_duration_cv": "rep-to-rep duration variability (CV)",
    "S_trunk_incl_p95": "max trunk inclination (°, p95)",
    "S_knee_left_p05": "deepest knee angle, left (°, p5)",
    "S_knee_width_ratio_p05": "knee/ankle width ratio (p5, valgus proxy)",
    "S_head_flex_mean": "head flexion (°)",
    "S_trunk_lateral_std": "lateral trunk sway (° SD)",
}


def early_late_shift(table: pd.DataFrame) -> pd.DataFrame:
    m = table.groupby(["subject", "segment"])[list(KINEMATICS)].mean()
    e, l = m.xs("early", level="segment"), m.xs("late", level="segment")
    rows = []
    for f, label in KINEMATICS.items():
        d = (l[f] - e[f]).dropna()
        rows.append(dict(feature=label, column=f, early_mean=e[f].mean(), late_mean=l[f].mean(),
                         diff_mean=d.mean(), effect_dz=d.mean() / (d.std(ddof=1) + 1e-12),
                         participants_increase=int((d > 0).sum()), n=len(d),
                         p=stats.wilcoxon(d).pvalue))
    out = pd.DataFrame(rows)
    order = np.argsort(out.p.to_numpy())
    adj, run = np.empty(len(out)), 0.0
    for rank, i in enumerate(order):
        run = max(run, min(1.0, (len(out) - rank) * out.p.iloc[i]))
        adj[i] = run
    out["p_holm"] = adj
    return out.sort_values("effect_dz", key=np.abs, ascending=False).reset_index(drop=True)


def startup_check() -> pd.DataFrame:
    """Is the early->late change just the flywheel spinning up? Skip the first m repetitions."""
    from rpe.dataset import process_set
    from rpe.features import _rep_descriptors
    table, _ = build_segments(PRIMARY)
    reps = []
    for s, k in table[["subject", "set_idx"]].drop_duplicates().itertuples(index=False):
        st = process_set(s, k, PRIMARY)
        reps += [dict(subject=s, i=i, n=len(st["reps"]), **_rep_descriptors(st["signals"], r, st["fps"]))
                 for i, r in enumerate(st["reps"])]
    reps, rows = pd.DataFrame(reps), []
    for m in (0, 1, 2, 3):
        for c in ("asc_desc_ratio", "peak_asc_vel", "hip_rom", "t_ascent"):
            e = reps[(reps.i >= m) & (reps.i < m + 3)].groupby("subject")[c].mean()
            d = reps[reps.i >= reps.n - 4].groupby("subject")[c].mean() - e
            rows.append(dict(skipped_first_reps=m, feature=c, late_minus_early=d.mean(),
                             dz=d.mean() / d.std(ddof=1), participants_increase=int((d > 0).sum()),
                             wilcoxon_p=stats.wilcoxon(d).pvalue))
    return pd.DataFrame(rows)


def within_participant_correlations(table: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for seg in ("early", "late"):
        d = table[table.segment == seg]
        for rep in ("spatial", "spatiotemporal"):
            for f in feature_columns(d, rep):
                rs = [stats.spearmanr(x[f], x.rpe).correlation for _, x in d.groupby("subject")
                      if x[f].std() > 0 and x.rpe.std() > 0]
                rows.append(dict(segment=seg, representation=rep, feature=f, mean_within_rho=np.nanmean(rs),
                                 participants_positive=int(np.sum(np.array(rs) > 0)), n=len(rs)))
    out = pd.DataFrame(rows)
    out["abs_rho"] = out.mean_within_rho.abs()
    return (out.sort_values("abs_rho", ascending=False).groupby(["segment", "representation"]).head(5)
            .drop(columns="abs_rho").reset_index(drop=True))


def baseline_normalised(table: pd.DataFrame) -> pd.DataFrame:
    feats = [c for c in table.columns if c.startswith(("S_", "T_"))]
    out = table.copy()
    for (s, seg), d in table.groupby(["subject", "segment"]):
        first = d.sort_values("set_idx").iloc[0]
        out.loc[d.index, feats] = d[feats].to_numpy() - first[feats].to_numpy(float)
    return out


def main():
    table, _ = build_segments(PRIMARY)
    shift = early_late_shift(table)
    save_table(shift, "exploratory_early_late_kinematics")
    viz.feature_shift(shift)
    print(shift[["feature", "early_mean", "late_mean", "effect_dz", "participants_increase", "p_holm"]]
          .round(3).to_string(index=False))

    su = startup_check()
    save_table(su, "exploratory_startup_check")
    print("\n", su.round(3).to_string(index=False))

    corr = within_participant_correlations(table)
    save_table(corr, "exploratory_within_participant_correlations")
    print("\n", corr.round(3).to_string(index=False))

    norm = baseline_normalised(table)
    preds = pd.concat([run_condition(norm, seg, rep) for seg, rep in config.CONDITIONS], ignore_index=True)
    preds["condition"] = preds.segment + "/" + preds.representation
    preds.to_csv(config.RESULTS_DIR / "predictions_exploratory_baseline_norm.csv", index=False)
    boot = cluster_bootstrap(preds, n_boot=2000)
    ct = condition_table(preds, boot)
    save_table(ct, "exploratory_baseline_norm_conditions")
    save_table(contrasts(preds, boot), "exploratory_baseline_norm_contrasts")
    print("\n", ct[["condition", "MAE", "MAE_ci_low", "MAE_ci_high", "Spearman", "Spearman_within"]]
          .round(3).to_string(index=False))
    write_run_info("exploratory")


if __name__ == "__main__":
    main()
