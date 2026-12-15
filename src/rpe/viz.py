"""Figures for the report (static matplotlib, consistent palette)."""
from __future__ import annotations

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from . import config  # noqa: E402
from .data import BONES, J  # noqa: E402

INK, INK2, MUTED, GRID, SURFACE = "#0b0b0b", "#52514e", "#8a8984", "#e6e5e0", "#fcfcfb"
COLORS = {"spatial": "#2a78d6", "spatiotemporal": "#eb6834", "temporal_cnn": "#1baf7a",
          "dummy": "#8a8984", "set_index": "#6250d6"}
LABELS = {"spatial": "Spatial-only", "spatiotemporal": "Spatiotemporal (features)",
          "temporal_cnn": "Spatiotemporal (1D-CNN)", "dummy": "Mean baseline", "set_index": "Set-index reference"}

plt.rcParams.update({
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
    "axes.edgecolor": MUTED, "axes.labelcolor": INK2, "xtick.color": INK2, "ytick.color": INK2,
    "text.color": INK, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8,
    "axes.spines.top": False, "axes.spines.right": False, "font.size": 10,
    "axes.titlesize": 11, "axes.titleweight": "bold", "legend.frameon": False,
})


def save(fig, name: str):
    config.FIG_DIR.mkdir(parents=True, exist_ok=True)
    fig.savefig(config.FIG_DIR / f"{name}.png", dpi=160, bbox_inches="tight")
    plt.close(fig)


def rpe_by_set(manifest: pd.DataFrame):
    fig, ax = plt.subplots(figsize=(7, 3.6))
    for s, d in manifest.groupby("subject"):
        ax.plot(d.set_idx, d.rpe, color=MUTED, lw=1, alpha=0.6)
    m = manifest.groupby("set_idx").rpe.mean()
    ax.plot(m.index, m.values, color=COLORS["spatial"], lw=2.2, marker="o", ms=5, label="Mean over participants")
    ax.set(xlabel="Set (1–12; blocks of 3 sets)", ylabel="Borg RPE (6–20)", xticks=range(1, 13),
           title="Reported RPE rises across sets; offsets differ strongly between participants")
    ax.legend(loc="lower right")
    save(fig, "01_rpe_by_set")


def segmentation_example(height, reps, parts, title, name="02_segmentation_example"):
    t = np.arange(len(height)) / config.FPS
    fig, ax = plt.subplots(figsize=(9, 3))
    for seg, col in (("early", COLORS["spatial"]), ("late", COLORS["spatiotemporal"])):
        rs = parts[seg]
        ax.axvspan(rs[0].start / config.FPS, rs[-1].end / config.FPS, color=col, alpha=0.13, lw=0)
        ax.text((rs[0].start + rs[-1].end) / 2 / config.FPS, 0.05, f"{seg} ({len(rs)} reps)",
                ha="center", color=INK2, fontsize=9)
    ax.plot(t, height, color=INK, lw=1.4)
    ax.plot([r.bottom / config.FPS for r in reps], height[[r.bottom for r in reps]], "v", color=INK2, ms=6,
            label="detected bottom")
    for r in reps:
        ax.axvline(r.start / config.FPS, color=GRID, lw=0.8, zorder=0)
    ax.set(xlabel="time in set (s)", ylabel="pelvis height (leg lengths)", title=title)
    ax.legend(loc="lower right")
    save(fig, name)


def skeleton_poses(canon: dict, frames: dict[str, int], name="03_canonical_skeleton"):
    fig, axes = plt.subplots(1, 2, figsize=(7, 4))
    for ax, view, (a, b) in zip(axes, ("front (x–y)", "side (z–y)"), ((0, 1), (2, 1))):
        for (label, f), col in zip(frames.items(), (COLORS["spatial"], COLORS["spatiotemporal"])):
            p = canon["pos"][f].copy()
            p[:, 1] += canon["height"][f]
            for u, v in BONES:
                ax.plot(p[[J[u], J[v]], a], p[[J[u], J[v]], b], color=col, lw=2)
            ax.plot([], [], color=col, lw=2, label=label)
        ax.set_aspect("equal")
        ax.set_title(view)
        ax.set_xlabel("leg lengths")
    axes[0].legend(loc="upper right", fontsize=8)
    fig.suptitle("Canonical body frame: standing vs bottom of squat", fontweight="bold")
    save(fig, name)


def quality_heatmap(q: pd.DataFrame, name="04_camera_quality"):
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.6), sharey=True)
    for ax, cam in zip(axes, ("master", "sub")):
        m = q[q.camera == cam].pivot(index="subject", columns="set_idx", values="conf_none_lower") * 100
        im = ax.imshow(m.values, cmap="Blues", vmin=0, vmax=max(30, np.nanmax(m.values)), aspect="auto")
        ax.set_xticks(range(m.shape[1]), m.columns)
        ax.set_yticks(range(m.shape[0]), [s.replace("subject_", "S") for s in m.index])
        ax.set_title(f"{cam} camera")
        ax.set_xlabel("set")
        ax.grid(False)
    fig.colorbar(im, ax=axes, label="% lower-body joints not tracked")
    fig.suptitle("Per-camera tracking gaps (lower body, Azure confidence = 0)", fontweight="bold", x=0.45)
    save(fig, name)


def condition_bars(ct: pd.DataFrame, baselines: dict[str, float], name="05_condition_mae"):
    fig, ax = plt.subplots(figsize=(7.5, 3.8))
    reps = [r for r in ("spatial", "spatiotemporal", "temporal_cnn") if any(ct.condition.str.endswith(r))]
    w = 0.8 / len(reps)
    for i, rep in enumerate(reps):
        for j, seg in enumerate(("early", "late")):
            row = ct[ct.condition == f"{seg}/{rep}"]
            if row.empty:
                continue
            r = row.iloc[0]
            x = j + (i - (len(reps) - 1) / 2) * w
            ax.bar(x, r.MAE, w * 0.92, color=COLORS[rep], label=LABELS[rep] if j == 0 else None)
            ax.errorbar(x, r.MAE, yerr=[[r.MAE - r.MAE_ci_low], [r.MAE_ci_high - r.MAE]], color=INK, capsize=3, lw=1)
            ax.text(x, r.MAE_ci_high + 0.05, f"{r.MAE:.2f}", ha="center", fontsize=8, color=INK2)
    for k, v in baselines.items():
        ax.axhline(v, ls="--", lw=1.2, color=COLORS[k])
        ax.text(1.5, v, f" {LABELS[k]} {v:.2f}", va="center", fontsize=8, color=INK2)
    ax.set(xticks=[0, 1], xticklabels=["Early-set segment", "Late-set segment"], ylabel="MAE (Borg points)",
           title="Participant-held-out MAE per condition (95% participant-bootstrap CI)", xlim=(-0.6, 2.1))
    ax.legend(loc="upper left", fontsize=8, ncol=1, bbox_to_anchor=(0, -0.12))
    save(fig, name)


def paired_participants(pp: pd.DataFrame, name="06_paired_participants"):
    reps = [r for r in ("spatial", "spatiotemporal", "temporal_cnn") if any(pp.condition.str.endswith(r))]
    fig, axes = plt.subplots(1, len(reps), figsize=(3.2 * len(reps), 3.6), sharey=True)
    for ax, rep in zip(np.atleast_1d(axes), reps):
        m = pp[pp.condition.str.endswith(rep)].pivot(index="subject", columns="condition", values="MAE")
        e, l = m[f"early/{rep}"], m[f"late/{rep}"]
        for s in m.index:
            ax.plot([0, 1], [e[s], l[s]], color=COLORS[rep] if l[s] < e[s] else MUTED, lw=1.2, marker="o", ms=4)
        ax.plot([0, 1], [e.mean(), l.mean()], color=INK, lw=2.5, marker="o", ms=6)
        ax.set(xticks=[0, 1], xticklabels=["early", "late"], title=LABELS[rep], xlim=(-0.3, 1.3))
    np.atleast_1d(axes)[0].set_ylabel("per-participant MAE")
    fig.suptitle("Paired early vs late error per held-out participant (coloured = late better)", fontweight="bold")
    save(fig, name)


def contrast_forest(con: pd.DataFrame, name="07_contrasts"):
    fig, ax = plt.subplots(figsize=(8, 3.6))
    y = np.arange(len(con))[::-1]
    for yi, r in zip(y, con.itertuples()):
        col = {"H1": COLORS["spatial"], "H2": COLORS["spatiotemporal"], "H3": COLORS["temporal_cnn"]}[r.hypothesis]
        ax.plot([r.ci_low, r.ci_high], [yi, yi], color=col, lw=2)
        ax.plot(r.estimate, yi, "o", color=col, ms=7)
    ax.axvline(0, color=INK, lw=1)
    for v in (-config.MEANINGFUL_DIFF, config.MEANINGFUL_DIFF):
        ax.axvline(v, color=MUTED, lw=1, ls=":")
    ax.set_yticks(y, [f"{r.hypothesis}: {r.contrast}" for r in con.itertuples()], fontsize=8)
    ax.set(xlabel="Δ MAE (Borg points); negative = first term better",
           title="Paired contrasts with 95% participant-bootstrap CIs (dotted = ±0.5 meaningful threshold)")
    save(fig, name)


def pred_vs_true(preds: pd.DataFrame, name="08_pred_vs_true"):
    conds = ["early/spatial", "late/spatial", "early/spatiotemporal", "late/spatiotemporal"]
    fig, axes = plt.subplots(1, 4, figsize=(13, 3.4), sharex=True, sharey=True)
    for ax, c in zip(axes, conds):
        d = preds[preds.condition == c]
        jitter = np.random.default_rng(0).uniform(-0.2, 0.2, len(d))
        ax.scatter(d.y_true + jitter, d.y_pred, s=14, color=COLORS[c.split("/")[1]], alpha=0.75, lw=0)
        ax.plot([10, 20], [10, 20], color=INK, lw=1)
        ax.set(title=c, xlabel="reported RPE")
    axes[0].set_ylabel("predicted RPE")
    save(fig, name)


def sensitivity_plot(sens: pd.DataFrame, name="09_sensitivity"):
    variants = list(dict.fromkeys(sens.variant))
    fig, ax = plt.subplots(figsize=(8.5, 0.45 * len(variants) * 2 + 1))
    y0 = np.arange(len(variants))[::-1] * 2.2
    offs = {"early/spatial": 0.6, "late/spatial": 0.2, "early/spatiotemporal": -0.2, "late/spatiotemporal": -0.6}
    for c, off in offs.items():
        d = sens[sens.condition == c].set_index("variant").reindex(variants)
        rep = c.split("/")[1]
        ax.errorbar(d.MAE, y0 + off, xerr=[d.MAE - d.MAE_ci_low, d.MAE_ci_high - d.MAE], fmt="o" if "early" in c else "s",
                    color=COLORS[rep], ms=5, lw=1.2, capsize=2, label=c)
    ax.set_yticks(y0, variants, fontsize=8)
    ax.set(xlabel="MAE (Borg points)", title="Sensitivity: MAE per condition across preprocessing variants")
    ax.legend(fontsize=8, loc="lower right", ncol=2)
    save(fig, name)


def feature_shift(df: pd.DataFrame, name="10_early_late_kinematics"):
    fig, ax = plt.subplots(figsize=(7.5, 0.32 * len(df) + 1))
    y = np.arange(len(df))[::-1]
    col = [COLORS["spatiotemporal"] if p < 0.05 else MUTED for p in df.p_holm]
    ax.barh(y, df.effect_dz, color=col, height=0.7)
    ax.axvline(0, color=INK, lw=1)
    ax.set_yticks(y, df.feature, fontsize=8)
    ax.set(xlabel="paired effect size dz (late − early, participant means)",
           title="How movement changes from early to late repetitions (orange = Holm p < .05)")
    save(fig, name)


def learning_curves(lc: pd.DataFrame, name="11_cnn_learning_curves"):
    """Mean (± fold range) train / validation MAE per epoch of the temporal CNN."""
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.4), sharey=True)
    for ax, seg in zip(axes, ("early", "late")):
        d = lc[lc.segment == seg]
        for col, c, lab in (("train_mae", COLORS["spatial"], "train participants"),
                            ("val_mae", COLORS["spatiotemporal"], "validation participants")):
            g = d.groupby("epoch")[col]
            ax.fill_between(g.mean().index, g.quantile(0.1), g.quantile(0.9), color=c, alpha=0.15, lw=0)
            ax.plot(g.mean().index, g.mean(), color=c, lw=2, label=lab)
        sel = d.groupby("fold").selected_epochs.first()
        ax.axvline(sel.median(), color=INK, lw=1, ls="--")
        ax.text(sel.median() + 2, ax.get_ylim()[1] * 0.97, f"selected ≈ {sel.median():.0f} epochs",
                fontsize=8, color=INK2, va="top")
        ax.set(title=f"{seg}-set segments", xlabel="epoch")
    axes[0].set_ylabel("MAE (Borg points)")
    axes[0].legend(loc="lower left", fontsize=8)
    fig.suptitle("Temporal CNN learning curves inside the training participants (mean, 10–90% over folds)",
                 fontweight="bold")
    save(fig, name)


def participant_offset(pp_bias: pd.DataFrame, name="12_failure_participant_offset"):
    """Mean signed error per participant vs the participant's mean RPE (failure-case analysis)."""
    fig, ax = plt.subplots(figsize=(6.5, 4))
    for rep in ("spatial", "spatiotemporal"):
        d = pp_bias[pp_bias.representation == rep]
        ax.scatter(d.mean_rpe, d.mean_error, s=36, color=COLORS[rep], label=LABELS[rep], zorder=3,
                   edgecolor=SURFACE, lw=1)
    d = pp_bias.groupby("subject")[["mean_rpe", "mean_error"]].mean()
    k, b = np.polyfit(d.mean_rpe, d.mean_error, 1)
    xs = np.linspace(d.mean_rpe.min() - 0.3, d.mean_rpe.max() + 0.3, 10)
    ax.plot(xs, k * xs + b, color=INK, lw=1.2, ls="--")
    for s, r in d.iterrows():
        ax.annotate(s.replace("subject_", "S"), (r.mean_rpe, r.mean_error), xytext=(4, 4),
                    textcoords="offset points", fontsize=8, color=INK2)
    ax.axhline(0, color=MUTED, lw=1)
    ax.set(xlabel="participant's mean reported RPE", ylabel="mean signed error (pred − true)",
           title=f"Errors are driven by the participant's RPE level (slope {k:.2f})")
    ax.legend(fontsize=8, loc="upper right")
    save(fig, name)
