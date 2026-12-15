"""Stage 3 — baseline pilot (proposal §04: "a practically meaningful threshold will be
defined after a baseline pilot and before final test evaluation").

Only non-skeleton baselines are run here, so no skeleton-model test result is seen before
the threshold (config.MEANINGFUL_DIFF) is fixed:
* mean baseline: predicts the training participants' mean RPE;
* set-index reference: linear regression RPE ~ set number (not a skeleton method; it shows
  how much of RPE is explained by protocol position alone).
"""
import _bootstrap  # noqa: F401
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from rpe import config
from rpe.dataset import PRIMARY, build_segments
from rpe.evaluation import loso_folds, metrics
from rpe.utils import save_table, write_run_info


def set_index_reference(d: pd.DataFrame) -> pd.DataFrame:
    X, y, g = d[["set_idx"]].to_numpy(float), d.rpe.to_numpy(float), d.subject.to_numpy()
    out = []
    for fold, (held, tr, te) in enumerate(loso_folds(g)):
        p = LinearRegression().fit(X[tr], y[tr]).predict(X[te])
        out.append(pd.DataFrame(dict(subject=held, set_idx=d.set_idx.to_numpy()[te], y_true=y[te], y_pred=p)))
    return pd.concat(out)


def mean_baseline(d: pd.DataFrame) -> pd.DataFrame:
    y, g = d.rpe.to_numpy(float), d.subject.to_numpy()
    out = []
    for fold, (held, tr, te) in enumerate(loso_folds(g)):
        out.append(pd.DataFrame(dict(subject=held, set_idx=d.set_idx.to_numpy()[te], y_true=y[te],
                                     y_pred=np.full(len(te), y[tr].mean()))))
    return pd.concat(out)


def main():
    table, _ = build_segments(PRIMARY)
    d = table[table.segment == "early"].reset_index(drop=True)  # one row per set
    rows = []
    for name, fn in (("mean baseline", mean_baseline), ("set-index reference", set_index_reference)):
        m = metrics(fn(d))
        rows.append(dict(baseline=name, **{k: m[k] for k in ("MAE", "RMSE", "Spearman", "Spearman_within", "n")}))
    res = pd.DataFrame(rows)
    sd_within = d.groupby("subject").rpe.std().mean()
    sd_between = d.groupby("subject").rpe.mean().std()
    info = pd.DataFrame([dict(rpe_sd_total=d.rpe.std(), rpe_sd_within_participant=sd_within,
                              rpe_sd_between_participant_means=sd_between,
                              meaningful_diff_threshold=config.MEANINGFUL_DIFF)])
    save_table(res, "pilot_baselines")
    save_table(info, "pilot_rpe_variance")
    print(res.to_string(index=False))
    print(info.to_string(index=False))
    print(f"\nThreshold for a practically meaningful MAE difference fixed at {config.MEANINGFUL_DIFF} Borg points.")
    write_run_info("pilot")


if __name__ == "__main__":
    main()
