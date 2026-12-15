"""Exploratory: an objective fatigue target from the flywheel, and how well the skeleton predicts it.

The Borg rating is *perceived* exertion. PERSIST also logged every repetition on the flywheel
(kMeter: concentric power, peak speed). Mechanical fatigue within a set = loss of concentric power:

    flywheel power loss (%) = 100 * (1 - mean(3 reps before the last) / max(reps 3-5))

Repetitions 1-2 are left out of the reference because the flywheel is still spinning up
(see exploratory_startup_check.md); the final repetition is left out because it is the braking
repetition (median 65 % of peak power vs ~80 % for its neighbours). The same definition on the skeleton's pelvis peak ascent
speed gives the camera's velocity loss, which the web app already shows.

Analyses (all participant-level: bootstrap over people, leave-one-subject-out):
  A. Agreement: camera velocity loss vs flywheel power loss (pooled and within person).
  B. Prediction of flywheel power loss from skeleton change features (LOSO, inner GroupKFold),
     against guessing the training mean and against the single camera velocity-loss feature.
  C. Detection of a fatigued set (power loss >= 20 %, a common velocity-based-training cut-off).
  D. Accumulated fatigue across sets: set power relative to the person's first set, from the camera.
  E. Does mechanical fatigue relate to the Borg rating (within person)?

Outputs: results/tables/fatigue_model.md (aggregates only), results/figures/fatigue_camera_vs_flywheel.png.
Per-set values stay in data/cache (restricted data). Never prints participant names.

    .venv/bin/python scripts/s08_fatigue_model.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import pearsonr, spearmanr
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GridSearchCV, GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from rpe import config  # noqa: E402
from rpe.data import build_manifest  # noqa: E402
from rpe.dataset import PRIMARY, build_segments, process_set  # noqa: E402
from rpe.features import _rep_descriptors  # noqa: E402

RNG = np.random.default_rng(config.SEED)
REF = slice(2, 5)            # repetitions 3-5: reference after the flywheel spin-up
LAST = 3                     # last three repetitions
FATIGUED = 20.0              # % loss that counts as a fatigued set
DESCRIPTORS = ["peak_asc_vel", "mean_asc_vel", "t_ascent", "t_descent", "duration", "depth", "knee_rom",
               "hip_rom", "trunk_rom", "peak_knee_ext_vel", "peak_hip_ext_vel", "jerk_rms"]
TOL_S = 25.0                 # flywheel set time vs skeleton set start, after the best constant offset


def loss(values: list[float]) -> float:
    v = np.asarray(values, float)
    if len(v) < 7:
        return np.nan
    ref = np.max(v[REF])
    return 100 * (1 - np.mean(v[-LAST - 1:-1]) / ref) if ref > 0 else np.nan


# ---------------------------------------------------------------- flywheel, aligned to the skeleton sets
def flywheel_sets(subject: str, manifest: pd.DataFrame) -> dict[int, list[dict]]:
    f = config.DATA_DIR / subject / "flywheel" / "kmeter.json"
    recs = [r for r in json.loads(f.read_text()) if r.get("exercise") == "Squat" and r.get("training_rep")]
    fw_t = np.array([pd.Timestamp(r["set_date"]).value / 1e9 for r in recs])
    m = manifest[manifest.subject == subject]
    az_t = {int(r.set_idx): float(r.first_frame_s) for r in m.itertuples() if pd.notna(getattr(r, "first_frame_s", np.nan))}
    # the two clocks differ by a constant: take the offset that matches the most sets
    best, best_n = 0.0, -1
    for t in fw_t:
        for a in az_t.values():
            off = t - a
            n = sum(np.min(np.abs(fw_t - (b + off))) < TOL_S for b in az_t.values())
            if n > best_n:
                best, best_n = off, n
    out = {}
    for k, a in az_t.items():
        d = np.abs(fw_t - (a + best))
        i = int(np.argmin(d))
        if d[i] < TOL_S:
            out[k] = recs[i]["training_rep"]
    return out


def cluster_boot(df: pd.DataFrame, stat, n=config.N_BOOTSTRAP) -> tuple[float, float]:
    subs = df.subject.unique()
    vals = []
    for _ in range(n):
        pick = RNG.choice(subs, len(subs), replace=True)
        b = pd.concat([df[df.subject == s] for s in pick])
        try:
            vals.append(stat(b))
        except ValueError:
            continue
    lo, hi = np.nanpercentile(vals, [2.5, 97.5])
    return float(lo), float(hi)


def within_r(df: pd.DataFrame, x: str, y: str) -> float:
    rs = [spearmanr(g[x], g[y]).statistic for _, g in df.groupby("subject") if len(g) >= 4 and g[x].nunique() > 1 and g[y].nunique() > 1]
    return float(np.nanmean(rs))


# ---------------------------------------------------------------- per-set table
def build_table() -> pd.DataFrame:
    cache = config.CACHE_DIR / "fatigue_sets.pkl"
    if cache.exists():
        return pd.read_pickle(cache)
    manifest = build_manifest()
    seg, _ = build_segments(PRIMARY)
    kept = seg[seg.segment == "early"][["subject", "set_idx", "rpe"]]
    rows = []
    for subject in sorted(kept.subject.unique()):
        fw = flywheel_sets(subject, manifest)
        for r in kept[kept.subject == subject].itertuples():
            reps_fw = fw.get(int(r.set_idx))
            st = process_set(subject, int(r.set_idx), PRIMARY)
            desc = [_rep_descriptors(st["signals"], rep, st["fps"]) for rep in st["reps"]]
            row = dict(subject=subject, set_idx=int(r.set_idx), rpe=r.rpe, n_reps_cam=len(desc),
                       n_reps_fw=len(reps_fw) if reps_fw else 0)
            if reps_fw:
                pw = [x.get("powerCon") or 0 for x in reps_fw]
                row.update(fw_loss=loss(pw), fw_power=float(np.mean(pw[2:])) if len(pw) > 2 else np.nan,
                           fw_speed_loss=loss([x.get("peakSpeed") or 0 for x in reps_fw]))
            if len(desc) >= 7:
                row["cam_vel_loss"] = loss([d["peak_asc_vel"] for d in desc])
                row["cam_vel"] = float(np.mean([d["peak_asc_vel"] for d in desc[2:]]))
                for k in DESCRIPTORS:
                    v = np.array([d[k] for d in desc])
                    ref, late = v[REF].mean(), v[-LAST - 1:-1].mean()
                    row[f"chg_{k}"] = (late - ref) / abs(ref) if abs(ref) > 1e-9 else np.nan
                    row[f"slope_{k}"] = np.polyfit(np.arange(len(v) - 2), v[2:], 1)[0] / (abs(v[2:].mean()) + 1e-9)
            rows.append(row)
    df = pd.DataFrame(rows)
    # accumulated fatigue: set power / speed relative to the same person's first included set
    df = df.sort_values(["subject", "set_idx"])
    df["fw_rel"] = df.groupby("subject").fw_power.transform(lambda s: 100 * (s / s.dropna().iloc[0] - 1) if s.notna().any() else s)
    df["cam_rel"] = df.groupby("subject").cam_vel.transform(lambda s: 100 * (s / s.dropna().iloc[0] - 1) if s.notna().any() else s)
    df.to_pickle(cache)
    return df


# ---------------------------------------------------------------- LOSO prediction
def loso(df: pd.DataFrame, cols: list[str], target: str, model: str) -> np.ndarray:
    pred = np.full(len(df), np.nan)
    X, y, g = df[cols].to_numpy(float), df[target].to_numpy(float), df.subject.to_numpy()
    for s in np.unique(g):
        tr, te = g != s, g == s
        if model == "mean":
            pred[te] = y[tr].mean()
        elif model == "single":
            pred[te] = LinearRegression().fit(X[tr], y[tr]).predict(X[te])
        else:
            search = GridSearchCV(make_pipeline(StandardScaler(), Ridge()), {"ridge__alpha": list(np.logspace(-2, 3, 11))},
                                  cv=GroupKFold(n_splits=5), scoring="neg_mean_absolute_error")
            search.fit(X[tr], y[tr], groups=g[tr])
            pred[te] = search.predict(X[te])
    return pred


def main():
    df = build_table()
    print(f"sets: {len(df)} · with flywheel: {df.fw_loss.notna().sum()} · people: {df.subject.nunique()}")
    d = df.dropna(subset=["fw_loss", "cam_vel_loss"]).copy()
    feats = [c for c in d.columns if c.startswith(("chg_", "slope_"))]
    d = d.dropna(subset=feats).reset_index(drop=True)
    lines = ["# Exploratory: predicting mechanical fatigue (flywheel power loss) from the skeleton", "",
             f"Sets with both flywheel and skeleton repetitions: **{len(d)}** from **{d.subject.nunique()}** people. "
             "Power loss = 1 − mean of the 3 repetitions before the last / best of repetitions 3–5 (concentric power; the last, braking repetition and the spin-up repetitions 1–2 are excluded). "
             "Intervals: 95 % bootstrap over people. Exploratory, not pre-registered.", ""]

    # A. agreement
    r_p = pearsonr(d.cam_vel_loss, d.fw_loss).statistic
    ci_p = cluster_boot(d, lambda b: pearsonr(b.cam_vel_loss, b.fw_loss).statistic)
    r_w = within_r(d, "cam_vel_loss", "fw_loss")
    ci_w = cluster_boot(d, lambda b: within_r(b, "cam_vel_loss", "fw_loss"))
    lines += ["## A. Camera velocity loss vs flywheel power loss", "",
              "| | value | 95 % CI |", "|---|---|---|",
              f"| flywheel power loss, mean (SD) | {d.fw_loss.mean():.1f} % ({d.fw_loss.std():.1f}) | |",
              f"| camera velocity loss, mean (SD) | {d.cam_vel_loss.mean():.1f} % ({d.cam_vel_loss.std():.1f}) | |",
              f"| Pearson r, all sets | {r_p:.2f} | {ci_p[0]:.2f} to {ci_p[1]:.2f} |",
              f"| Spearman r within person (mean) | {r_w:.2f} | {ci_w[0]:.2f} to {ci_w[1]:.2f} |", ""]

    # B. LOSO prediction
    res = {}
    for name, cols, kind in [("Guess the training mean", ["cam_vel_loss"], "mean"),
                             ("Camera velocity loss only (linear)", ["cam_vel_loss"], "single"),
                             (f"Ridge on {len(feats)} skeleton change features", feats, "ridge"),
                             ("Ridge, features + camera velocity loss", feats + ["cam_vel_loss"], "ridge")]:
        p = loso(d, cols, "fw_loss", kind)
        res[name] = p
    base = np.abs(res["Guess the training mean"] - d.fw_loss)
    lines += ["## B. Predicting flywheel power loss (leave one subject out)", "",
              "| model | MAE, % points | Δ vs mean, 95 % CI | Spearman r |", "|---|---|---|---|"]
    for name, p in res.items():
        err = np.abs(p - d.fw_loss)
        tmp = d.assign(e=err, b=base)
        ci = cluster_boot(tmp, lambda b: b.e.mean() - b.b.mean(), n=2000) if name != "Guess the training mean" else None
        rho = spearmanr(p, d.fw_loss).statistic if np.nanstd(p) > 0 else float("nan")
        lines.append(f"| {name} | {err.mean():.1f} | {'—' if ci is None else f'{err.mean() - base.mean():+.1f} ({ci[0]:+.1f} to {ci[1]:+.1f})'} | "
                     f"{'—' if np.isnan(rho) else f'{rho:.2f}'} |")
    lines.append("")

    # C. detection of a fatigued set
    yb = (d.fw_loss >= FATIGUED).astype(int)
    lines += [f"## C. Detecting a fatigued set (flywheel power loss ≥ {FATIGUED:.0f} %)", "",
              f"Fatigued sets: {yb.sum()} of {len(yb)}.", ""]
    if 0 < yb.sum() < len(yb):
        auc = roc_auc_score(yb, d.cam_vel_loss)
        ci = cluster_boot(d.assign(yb=yb), lambda b: roc_auc_score(b.yb, b.cam_vel_loss), n=2000)
        auc_r = roc_auc_score(yb, res["Ridge, features + camera velocity loss"])
        lines += ["| score | AUC | 95 % CI |", "|---|---|---|",
                  f"| camera velocity loss | {auc:.2f} | {ci[0]:.2f} to {ci[1]:.2f} |",
                  f"| LOSO ridge prediction | {auc_r:.2f} | |", ""]
        for thr in (10, 15, 20, 25):
            pos = d.cam_vel_loss >= thr
            sens = (pos & (yb == 1)).sum() / max(yb.sum(), 1)
            spec = (~pos & (yb == 0)).sum() / max((yb == 0).sum(), 1)
            lines.append(f"- camera threshold {thr} %: sensitivity {sens:.2f}, specificity {spec:.2f}")
        lines.append("")

    # D. accumulated fatigue across sets
    a = df.dropna(subset=["fw_rel", "cam_rel"])
    a = a[a.groupby("subject").set_idx.transform("min") != a.set_idx]
    if len(a) > 10:
        r_a = within_r(a, "cam_rel", "fw_rel")
        ci_a = cluster_boot(a, lambda b: within_r(b, "cam_rel", "fw_rel"), n=2000)
        lines += ["## D. Accumulated fatigue across sets", "",
                  "Set power and camera ascent speed (repetitions 3+) relative to the same person's first set.", "",
                  f"- flywheel power vs first set: mean {a.fw_rel.mean():+.1f} % (SD {a.fw_rel.std():.1f})",
                  f"- camera speed vs first set: mean {a.cam_rel.mean():+.1f} % (SD {a.cam_rel.std():.1f})",
                  f"- Spearman r within person: {r_a:.2f} (95 % CI {ci_a[0]:.2f} to {ci_a[1]:.2f})", ""]

    # E. relation to the Borg rating
    e = df.dropna(subset=["fw_loss", "rpe"])
    lines += ["## E. Mechanical fatigue and the Borg rating", "",
              f"- within person, Spearman r (flywheel power loss, Borg): {within_r(e, 'fw_loss', 'rpe'):.2f}",
              f"- within person, Spearman r (set number, Borg): {within_r(df, 'set_idx', 'rpe'):.2f}",
              f"- within person, Spearman r (camera velocity loss, Borg): {within_r(d, 'cam_vel_loss', 'rpe'):.2f}", ""]

    out = config.TABLE_DIR / "fatigue_model.md"
    out.write_text("\n".join(lines) + "\n")
    print("\n".join(lines))

    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(5.2, 4.2), dpi=160)
        for s, g in d.groupby("subject"):
            ax.scatter(g.cam_vel_loss, g.fw_loss, s=16, alpha=0.75)
        ax.axhline(FATIGUED, ls="--", lw=0.8, c="grey")
        ax.set_xlabel("camera: pelvis velocity loss, %")
        ax.set_ylabel("flywheel: concentric power loss, %")
        ax.set_title(f"Within-set fatigue, {len(d)} sets, colour = person", fontsize=9)
        fig.tight_layout()
        fig.savefig(config.FIG_DIR / "fatigue_camera_vs_flywheel.png")
        print("figure:", config.FIG_DIR / "fatigue_camera_vs_flywheel.png")
    except Exception as ex:  # noqa: BLE001
        print("figure skipped:", ex)


if __name__ == "__main__":
    main()
