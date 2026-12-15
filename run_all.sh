#!/usr/bin/env bash
# Reproduce the full analysis end-to-end (≈ 30–40 min on a laptop CPU).
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-.venv/bin/python}

$PY -m pytest -q tests                      # unit tests (synthetic data, no dataset needed)
$PY scripts/s00_prepare_data.py             # extract skeletons + labels from data/raw/PERSIST.zip
$PY scripts/s01_audit.py                    # data audit, alignment, camera quality, rep counts
$PY scripts/s02_build_features.py           # segmentation + spatial / spatiotemporal features
$PY scripts/s03_baseline_pilot.py           # non-skeleton baselines; fixes meaningful threshold
$PY scripts/s04_main_experiment.py          # primary 2x2 LOSO experiment + temporal CNN
$PY scripts/s05_sensitivity.py              # boundary / camera / preprocessing / inclusion
$PY scripts/s06_exploratory.py              # exploratory analyses (clearly separated)
$PY scripts/s08_fatigue_model.py             # exploratory: fatigue model vs flywheel power (needs flywheel/kmeter.json)
$PY scripts/demo_predict.py --subject subject_03 --set 7 --gif
echo "Done. Tables: results/tables  Figures: results/figures"
