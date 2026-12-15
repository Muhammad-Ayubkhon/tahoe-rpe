"""Stage 4 — the primary 2 x 2 experiment (early/late x spatial/spatiotemporal), LOSO.

Also runs, as clearly separated secondary analyses:
* a compact temporal 1D-CNN on time-normalised repetition sequences (spatiotemporal);
* the mean baseline and the set-index reference on the identical folds.

Outputs (results/): predictions.csv, tables/{split_manifest, condition_metrics,
per_participant, contrasts_primary, contrasts_cnn, hypothesis_verdicts}.csv, figures 05–08.
"""
import _bootstrap  # noqa: F401
import argparse
import time

import numpy as np
import pandas as pd
import torch

from rpe import config, viz
from rpe.dataset import PRIMARY, build_segments
from rpe.evaluation import (cluster_bootstrap, condition_table, contrasts, hypothesis_verdicts, metrics,
                            per_participant, run_condition, run_temporal_cnn, split_manifest)
from rpe.models import fit_dummy
from rpe.utils import save_table, write_run_info


def main(skip_cnn: bool = False):
    torch.set_num_threads(4)
    table, seqs = build_segments(PRIMARY)
    save_table(split_manifest(table[table.segment == "early"]), "split_manifest")

    preds, curves = [], []
    for seg, rep in config.CONDITIONS:
        t0 = time.time()
        p = run_condition(table, seg, rep)
        print(f"{seg:5s}/{rep:15s} MAE={metrics(p)['MAE']:.3f}  ({time.time() - t0:.0f}s)")
        preds.append(p)
    for seg in ("early", "late"):
        p = run_condition(table, seg, "spatial", fitter=fit_dummy)
        p["representation"] = "dummy"
        preds.append(p)
        if not skip_cnn:
            t0 = time.time()
            p = run_temporal_cnn(table, seqs, seg, curves=curves)
            print(f"{seg:5s}/temporal_cnn    MAE={metrics(p)['MAE']:.3f}  ({time.time() - t0:.0f}s)")
            preds.append(p)
    preds = pd.concat(preds, ignore_index=True)
    preds["condition"] = preds.segment + "/" + preds.representation
    config.RESULTS_DIR.mkdir(exist_ok=True)
    preds.to_csv(config.RESULTS_DIR / "predictions.csv", index=False)

    boot = cluster_bootstrap(preds)
    ct = condition_table(preds, boot)
    order = {c: i for i, c in enumerate(["early/spatial", "late/spatial", "early/spatiotemporal",
                                         "late/spatiotemporal", "early/temporal_cnn", "late/temporal_cnn",
                                         "early/dummy", "late/dummy"])}
    ct = ct.sort_values("condition", key=lambda s: s.map(order)).reset_index(drop=True)
    save_table(ct, "condition_metrics")
    pp = per_participant(preds)
    save_table(pp, "per_participant", md=False)
    pp_wide = pp.pivot(index="subject", columns="condition", values="MAE").reset_index()
    save_table(pp_wide, "per_participant_mae")

    primary = preds[preds.representation.isin(["spatial", "spatiotemporal"])]
    con = contrasts(primary, boot)
    save_table(con, "contrasts_primary")
    for m in ("RMSE",):
        save_table(contrasts(primary, boot, metric=m), f"contrasts_primary_{m.lower()}")
    ver = hypothesis_verdicts(con)
    save_table(ver, "hypothesis_verdicts")
    if not skip_cnn:
        cnn = preds[preds.representation.isin(["spatial", "temporal_cnn"])]
        save_table(contrasts(cnn, boot, temporal="temporal_cnn"), "contrasts_cnn")

    print("\n", ct[["condition", "MAE", "MAE_ci_low", "MAE_ci_high", "RMSE", "Spearman", "Spearman_within"]]
          .round(3).to_string(index=False))
    print("\n", con[["hypothesis", "contrast", "estimate", "ci_low", "ci_high", "wilcoxon_p", "wilcoxon_p_holm"]]
          .round(3).to_string(index=False))
    print("\n", ver.to_string(index=False))

    # ---- failure-case analysis (proposal §07): largest errors and participant-level offsets
    main4 = preds[preds.representation.isin(["spatial", "spatiotemporal"])].copy()
    main4["error"] = main4.y_pred - main4.y_true
    worst = (main4.assign(abs_error=main4.error.abs()).sort_values("abs_error", ascending=False)
             .head(15)[["subject", "set_idx", "condition", "y_true", "y_pred", "error", "model"]])
    save_table(worst, "failure_cases_worst_predictions")
    bias = (main4.groupby(["subject", "representation"])
            .agg(mean_rpe=("y_true", "mean"), mean_error=("error", "mean"), mae=("error", lambda e: e.abs().mean()))
            .reset_index())
    save_table(bias, "failure_cases_participant_offset")
    r = np.corrcoef(*bias.groupby("subject")[["mean_rpe", "mean_error"]].mean().to_numpy().T)[0, 1]
    print(f"\nparticipant mean RPE vs mean signed error: r = {r:.2f}")
    viz.participant_offset(bias)
    if curves:
        lc = pd.concat(curves, ignore_index=True)
        lc.to_csv(config.TABLE_DIR / "cnn_learning_curves.csv", index=False)
        viz.learning_curves(lc)

    dummy = ct.set_index("condition").loc["early/dummy", "MAE"]
    viz.condition_bars(ct[~ct.condition.str.endswith("dummy")], {"dummy": dummy})
    viz.paired_participants(pp[~pp.condition.str.endswith("dummy")])
    viz.contrast_forest(con)
    viz.pred_vs_true(preds)
    write_run_info("main", dict(variant=PRIMARY.label, n_segments=len(table)))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-cnn", action="store_true")
    main(**vars(ap.parse_args()))
