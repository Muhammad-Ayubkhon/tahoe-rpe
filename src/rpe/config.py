"""Central configuration. Every analysis choice that could affect results lives here
so that it is recorded in one place (proposal §07 "Repeatability and uncertainty")."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_ZIP = ROOT / "data" / "raw" / "PERSIST.zip"
DATA_DIR = ROOT / "data" / "PERSIST"
CACHE_DIR = ROOT / "data" / "cache"
RESULTS_DIR = ROOT / "results"
FIG_DIR = RESULTS_DIR / "figures"
TABLE_DIR = RESULTS_DIR / "tables"

SEED = 42
FPS = 30.0  # Azure Kinect body-tracking rate (verified: median frame interval 33.33 ms)

# ---------------------------------------------------------------- preprocessing
SMOOTH_WINDOW = 9   # Savitzky-Golay window (frames) = 0.3 s
SMOOTH_ORDER = 3

# ---------------------------------------------------------------- segmentation
REP_PROMINENCE = 0.40      # min squat depth as a fraction of the set's robust height range
REP_MIN_DISTANCE_S = 0.8   # min time between two bottom positions
MIN_REPS_PRIMARY = 6       # sets with fewer detected reps are excluded from the primary analysis
MIN_COVERAGE = 0.5         # skeleton recording must cover >= 50% of the annotated set duration
EARLY_LATE_FRACTION = 1 / 3  # early = first third of reps, late = last third of reps
SENSITIVITY_FRACTIONS = (0.25, 1 / 3, 0.5)

# ---------------------------------------------------------------- features
REP_RESAMPLE = 50     # points per repetition when time-normalising
TRAJ_PHASES = 10      # phases kept from the mean repetition trajectory

# ---------------------------------------------------------------- evaluation
INNER_SPLITS = 5          # GroupKFold over *training* participants for model selection
N_BOOTSTRAP = 5000        # participant-level (cluster) bootstrap
CI_LEVEL = 0.95
# Practically meaningful MAE difference, fixed before the final evaluation was run.
# The Borg 6-20 scale has a resolution of 1 point; differences below half a point are
# smaller than the rating resolution and are treated as not practically meaningful.
MEANINGFUL_DIFF = 0.5

CONDITIONS = [
    ("early", "spatial"),
    ("late", "spatial"),
    ("early", "spatiotemporal"),
    ("late", "spatiotemporal"),
]
