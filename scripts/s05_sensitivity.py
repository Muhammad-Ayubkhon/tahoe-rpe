"""Stage 5 — quality & sensitivity analysis (proposal §07): early/late boundary choice,
camera view, preprocessing choices and set-inclusion rule. Every variant re-runs the full
LOSO 2 x 2 design with the same model-selection procedure.

Outputs: results/tables/{sensitivity_conditions, sensitivity_contrasts}.csv, figure 09.
"""
import _bootstrap  # noqa: F401
import argparse
import time

import pandas as pd

from rpe import config, viz
from rpe.dataset import PRIMARY, Variant, build_segments
from rpe.evaluation import cluster_bootstrap, condition_table, contrasts, run_condition
from rpe.utils import save_table, write_run_info

VARIANTS = {
    "primary (fused, thirds)": PRIMARY,
    "early/late = quarters": Variant(fraction=0.25),
    "early/late = halves": Variant(fraction=0.5),
    "master camera only": Variant(camera="master"),
    "sub camera only": Variant(camera="sub"),
    "no smoothing": Variant(smooth=False),
    "no size normalisation": Variant(scale=False),
    "final cut-off rep counted": Variant(count_cut_last=True),
    "all 137 sets (time split fallback)": Variant(inclusion="all"),
}


def main(fast: bool = False):
    cond_rows, con_rows = [], []
    for name, v in VARIANTS.items():
        t0 = time.time()
        table, _ = build_segments(v)
        preds = []
        for seg, rep in config.CONDITIONS:
            preds.append(run_condition(table, seg, rep, fast=fast))
        preds = pd.concat(preds, ignore_index=True)
        preds["condition"] = preds.segment + "/" + preds.representation
        boot = cluster_bootstrap(preds, n_boot=2000)
        ct = condition_table(preds, boot).assign(variant=name, n_sets=table.drop_duplicates(["subject", "set_idx"]).shape[0])
        con = contrasts(preds, boot).assign(variant=name)
        cond_rows.append(ct)
        con_rows.append(con)
        print(f"{name:38s} " + "  ".join(f"{r.condition}={r.MAE:.2f}" for r in ct.itertuples())
              + f"  ({time.time() - t0:.0f}s)")
    cond = pd.concat(cond_rows, ignore_index=True)
    con = pd.concat(con_rows, ignore_index=True)
    save_table(cond[["variant", "n_sets", "condition", "MAE", "MAE_ci_low", "MAE_ci_high", "RMSE", "Spearman",
                     "Spearman_within"]], "sensitivity_conditions")
    save_table(con[["variant", "hypothesis", "contrast", "estimate", "ci_low", "ci_high", "wilcoxon_p"]],
               "sensitivity_contrasts")
    viz.sensitivity_plot(cond)
    write_run_info("sensitivity", dict(variants={k: v.label for k, v in VARIANTS.items()}, fast=fast))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fast", action="store_true", help="ridge-only model selection")
    main(**vars(ap.parse_args()))
