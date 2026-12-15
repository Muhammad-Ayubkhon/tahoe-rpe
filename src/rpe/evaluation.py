"""Participant-independent evaluation, metrics, uncertainty and hypothesis tests.

Responsible (proposal §08): Temurbek Muxammadiyev — LOSO split implementation, primary
metrics, statistical comparison.

Leakage rules (proposal §07):
* the participant is the independent unit; all sets of a participant are in one fold;
* the same leave-one-subject-out folds are used for every condition;
* imputation, scaling, feature filtering, model family and hyper-parameters are fitted on
  training participants only (inside `models.fit_selected`).
"""
from __future__ import annotations

from typing import Callable

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.model_selection import LeaveOneGroupOut

from . import config
from .dataset import feature_columns
from .models import TemporalCNNRegressor, fit_dummy, fit_selected


def loso_folds(subjects: np.ndarray) -> list[tuple[str, np.ndarray, np.ndarray]]:
    logo = LeaveOneGroupOut()
    out = []
    for tr, te in logo.split(subjects, groups=subjects):
        held = np.unique(subjects[te])
        assert len(held) == 1 and held[0] not in set(subjects[tr]), "participant leakage"
        out.append((held[0], tr, te))
    return out


def split_manifest(table: pd.DataFrame) -> pd.DataFrame:
    """Which participant is test in which fold, and how many sets each side has."""
    rows = []
    subs = table["subject"].to_numpy()
    for fold, (held, tr, te) in enumerate(loso_folds(subs)):
        rows.append(dict(fold=fold, test_subject=held,
                         train_subjects=" ".join(sorted(set(subs[tr]))),
                         n_train_segments=len(tr), n_test_segments=len(te)))
    return pd.DataFrame(rows)


def run_condition(table: pd.DataFrame, segment: str, representation: str,
                  fitter: Callable = fit_selected, fast: bool = False) -> pd.DataFrame:
    """LOSO predictions for one cell of the 2x2 design."""
    d = table[table["segment"] == segment].reset_index(drop=True)
    cols = feature_columns(d, representation)
    X, y, g = d[cols].to_numpy(float), d["rpe"].to_numpy(float), d["subject"].to_numpy()
    out = []
    for fold, (held, tr, te) in enumerate(loso_folds(g)):
        model, desc = fitter(X[tr], y[tr], g[tr], fast=fast)
        pred = model.predict(X[te])
        out.append(pd.DataFrame(dict(subject=held, set_idx=d.loc[te, "set_idx"].to_numpy(), fold=fold,
                                     segment=segment, representation=representation,
                                     y_true=y[te], y_pred=pred, model=desc)))
    return pd.concat(out, ignore_index=True)


def run_temporal_cnn(table: pd.DataFrame, seqs: dict, segment: str,
                     curves: list | None = None) -> pd.DataFrame:
    """LOSO predictions of the temporal CNN. If `curves` is a list, per-fold learning curves
    (train / validation MAE per epoch, on training participants only) are appended to it."""
    d = table[table["segment"] == segment].reset_index(drop=True)
    S = [seqs[(r.subject, r.set_idx, segment)] for r in d.itertuples()]
    y, g = d["rpe"].to_numpy(float), d["subject"].to_numpy()
    out = []
    for fold, (held, tr, te) in enumerate(loso_folds(g)):
        m = TemporalCNNRegressor().fit([S[i] for i in tr], y[tr], g[tr])
        pred = m.predict([S[i] for i in te])
        if curves is not None:
            curves.append(pd.DataFrame(dict(segment=segment, fold=fold, test_subject=held,
                                            epoch=np.arange(1, len(m.val_curve_) + 1),
                                            train_mae=m.train_curve_, val_mae=m.val_curve_,
                                            selected_epochs=m.epochs_)))
        out.append(pd.DataFrame(dict(subject=held, set_idx=d.loc[te, "set_idx"].to_numpy(), fold=fold,
                                     segment=segment, representation="temporal_cnn",
                                     y_true=y[te], y_pred=pred, model=f"RepCNN(epochs={m.epochs_})")))
    return pd.concat(out, ignore_index=True)


# --------------------------------------------------------------------- metrics
def _spearman(a, b) -> float:
    a, b = np.asarray(a, float), np.asarray(b, float)
    if len(a) < 3 or np.ptp(a) < 1e-9 or np.ptp(b) < 1e-9:
        return np.nan
    return float(stats.spearmanr(a, b).correlation)


def metrics(df: pd.DataFrame) -> dict:
    e = df["y_pred"] - df["y_true"]
    within = [_spearman(x["y_true"], x["y_pred"]) for _, x in df.groupby("subject")]
    return dict(MAE=float(np.abs(e).mean()), RMSE=float(np.sqrt((e ** 2).mean())),
                Spearman=_spearman(df["y_true"], df["y_pred"]),
                Spearman_within=float(np.nanmean(within)) if np.isfinite(within).any() else np.nan, bias=float(e.mean()), n=len(df))


def per_participant(preds: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for (cond, subj), d in preds.groupby(["condition", "subject"]):
        m = metrics(d)
        rows.append(dict(condition=cond, subject=subj, MAE=m["MAE"], RMSE=m["RMSE"],
                         Spearman=m["Spearman"], n=m["n"]))
    return pd.DataFrame(rows)


# --------------------------------------------------------------------- uncertainty
def cluster_bootstrap(preds: pd.DataFrame, n_boot: int = config.N_BOOTSTRAP, seed: int = config.SEED) -> pd.DataFrame:
    """Participant-level bootstrap of pooled MAE/RMSE per condition (columns = conditions)."""
    subs = np.array(sorted(preds["subject"].unique()))
    conds = sorted(preds["condition"].unique())
    # per participant/condition: sum of |e|, sum of e^2, count -> fast pooled metrics
    agg = preds.assign(ae=(preds.y_pred - preds.y_true).abs(), se=(preds.y_pred - preds.y_true) ** 2)
    tab = agg.groupby(["subject", "condition"])[["ae", "se"]].agg(["sum", "count"])
    ae = tab[("ae", "sum")].unstack().reindex(index=subs, columns=conds).to_numpy()
    se = tab[("se", "sum")].unstack().reindex(index=subs, columns=conds).to_numpy()
    cnt = tab[("ae", "count")].unstack().reindex(index=subs, columns=conds).to_numpy()
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(subs), size=(n_boot, len(subs)))
    mae = ae[idx].sum(1) / cnt[idx].sum(1)
    rmse = np.sqrt(se[idx].sum(1) / cnt[idx].sum(1))
    return pd.concat({"MAE": pd.DataFrame(mae, columns=conds), "RMSE": pd.DataFrame(rmse, columns=conds)}, axis=1)


def ci(x: np.ndarray, level: float = config.CI_LEVEL) -> tuple[float, float]:
    a = (1 - level) / 2
    return float(np.percentile(x, 100 * a)), float(np.percentile(x, 100 * (1 - a)))


def cond(seg: str, rep: str) -> str:
    return f"{seg}/{rep}"


def contrasts(preds: pd.DataFrame, boot: pd.DataFrame, metric: str = "MAE",
              spatial: str = "spatial", temporal: str = "spatiotemporal") -> pd.DataFrame:
    """Paired early-vs-late, temporal-vs-spatial and difference-in-differences contrasts with
    cluster-bootstrap CIs and participant-level Wilcoxon signed-rank tests."""
    pp = per_participant(preds).pivot(index="subject", columns="condition", values=metric)
    point = {c: metrics(d)[metric] for c, d in preds.groupby("condition")}
    B = boot[metric]
    defs = {
        f"late − early ({spatial})": ({cond('late', spatial): 1, cond('early', spatial): -1}, "H1"),
        f"late − early ({temporal})": ({cond('late', temporal): 1, cond('early', temporal): -1}, "H1"),
        "late − early (both representations)": ({cond('late', spatial): .5, cond('late', temporal): .5,
                                                 cond('early', spatial): -.5, cond('early', temporal): -.5}, "H1"),
        f"{temporal} − {spatial} (early)": ({cond('early', temporal): 1, cond('early', spatial): -1}, "H2"),
        f"{temporal} − {spatial} (late)": ({cond('late', temporal): 1, cond('late', spatial): -1}, "H2"),
        f"{temporal} − {spatial} (both segments)": ({cond('early', temporal): .5, cond('late', temporal): .5,
                                                    cond('early', spatial): -.5, cond('late', spatial): -.5}, "H2"),
        "DiD: (late−early)temporal − (late−early)spatial": ({cond('late', temporal): 1, cond('early', temporal): -1,
                                                              cond('late', spatial): -1, cond('early', spatial): 1}, "H3"),
    }
    rows = []
    for name, (w, hyp) in defs.items():
        est = sum(wt * point[c] for c, wt in w.items())
        bs = sum(wt * B[c].to_numpy() for c, wt in w.items())
        lo, hi = ci(bs)
        d_pp = sum(wt * pp[c] for c, wt in w.items()).dropna()
        p = stats.wilcoxon(d_pp).pvalue if (d_pp != 0).any() else 1.0
        rows.append(dict(hypothesis=hyp, contrast=name, metric=metric, estimate=est, ci_low=lo, ci_high=hi,
                         p_boot_two_sided=float(2 * min((bs <= 0).mean(), (bs >= 0).mean())),
                         wilcoxon_p=float(p), n_participants=len(d_pp),
                         participants_negative=int((d_pp < 0).sum()), participants_positive=int((d_pp > 0).sum()),
                         ci_excludes_0=bool(lo > 0 or hi < 0),
                         practically_meaningful=bool(abs(est) >= config.MEANINGFUL_DIFF)))
    out = pd.DataFrame(rows)
    # Holm correction over the participant-level Wilcoxon tests
    order = np.argsort(out["wilcoxon_p"].to_numpy())
    m = len(out)
    adj = np.empty(m)
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (m - rank) * out.loc[i, "wilcoxon_p"]))
        adj[i] = running
    out["wilcoxon_p_holm"] = adj
    return out


def condition_table(preds: pd.DataFrame, boot: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for c, d in preds.groupby("condition"):
        m = metrics(d)
        lo, hi = ci(boot["MAE"][c]) if c in boot["MAE"] else (np.nan, np.nan)
        rlo, rhi = ci(boot["RMSE"][c]) if c in boot["RMSE"] else (np.nan, np.nan)
        rows.append(dict(condition=c, MAE=m["MAE"], MAE_ci_low=lo, MAE_ci_high=hi,
                         RMSE=m["RMSE"], RMSE_ci_low=rlo, RMSE_ci_high=rhi,
                         Spearman=m["Spearman"], Spearman_within=m["Spearman_within"], bias=m["bias"], n=m["n"],
                         models_selected="; ".join(f"{k}×{v}" for k, v in d.groupby("model")["fold"].nunique()
                                                  .sort_values(ascending=False).items())))
    return pd.DataFrame(rows)


def hypothesis_verdicts(con: pd.DataFrame) -> pd.DataFrame:
    """Apply the proposal's support/refutation criteria (§07) to the contrasts."""
    def verdict(rows: pd.DataFrame, direction: str | None = None) -> str:
        sig = rows["ci_excludes_0"] & (rows["wilcoxon_p"] < 0.05)
        if direction == "negative":
            sig &= rows["estimate"] < 0
        if sig.any():
            return "supported"
        if rows["ci_excludes_0"].any() or (rows["wilcoxon_p"] < 0.05).any():
            return "partially supported / inconsistent"
        return "not supported"

    out = []
    h1 = con[con.hypothesis == "H1"]
    out.append(dict(hypothesis="H1", statement="RPE-estimation error differs between early- and late-set segments",
                    verdict=verdict(h1)))
    h2 = con[con.hypothesis == "H2"]
    out.append(dict(hypothesis="H2", statement="Spatiotemporal representations reduce MAE relative to spatial-only",
                    verdict=verdict(h2, "negative")))
    h3 = con[con.hypothesis == "H3"]
    out.append(dict(hypothesis="H3", statement="The early/late difference depends on the representation (interaction)",
                    verdict=verdict(h3)))
    return pd.DataFrame(out)
