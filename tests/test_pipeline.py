"""Unit tests for the guarantees the analysis relies on. Synthetic data only, so they run
without the restricted dataset: `pytest -q`."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from rpe import config  # noqa: E402
from rpe.data import J, JOINTS  # noqa: E402
from rpe.evaluation import cluster_bootstrap, contrasts, loso_folds, metrics  # noqa: E402
from rpe.features import frame_signals, spatial_features, spatiotemporal_features  # noqa: E402
from rpe.preprocess import canonicalize  # noqa: E402
from rpe.segmentation import Rep, detect_reps, split_early_late  # noqa: E402


def synthetic_squats(n_reps=12, rep_s=2.5, fps=30, seed=0, slow_down=0.0):
    """A crude standing skeleton (mm, camera axes: y down) whose hips/knees fold in a squat."""
    rng = np.random.default_rng(seed)
    durations = rep_s * (1 + slow_down * np.linspace(0, 1, n_reps))
    phase = np.concatenate([np.linspace(0, 2 * np.pi, int(d * fps), endpoint=False) for d in durations])
    depth = (1 - np.cos(phase)) / 2                       # 0 standing .. 1 bottom
    T = len(phase)
    base = {
        "PELVIS": (0, 0, 0), "SPINE_NAVEL": (0, -150, 0), "SPINE_CHEST": (0, -300, 0), "NECK": (0, -500, 0),
        "HEAD": (0, -600, 0), "HIP_LEFT": (-100, 0, 0), "HIP_RIGHT": (100, 0, 0),
        "KNEE_LEFT": (-110, 450, 0), "KNEE_RIGHT": (110, 450, 0),
        "ANKLE_LEFT": (-120, 900, 0), "ANKLE_RIGHT": (120, 900, 0),
        "FOOT_LEFT": (-120, 920, -150), "FOOT_RIGHT": (120, 920, -150),
    }
    pos = np.zeros((T, 32, 3))
    for name in JOINTS:
        pos[:, J[name]] = base.get(name, (0, -400, 0))
    # pelvis drops (y down) and moves back; knees move forward; trunk leans
    drop = 400 * depth
    upper = [J[n] for n in JOINTS if n not in ("KNEE_LEFT", "KNEE_RIGHT", "ANKLE_LEFT", "ANKLE_RIGHT",
                                               "FOOT_LEFT", "FOOT_RIGHT")]
    pos[:, upper, 1] += drop[:, None]
    pos[:, upper, 2] += 200 * depth[:, None]
    for k in ("KNEE_LEFT", "KNEE_RIGHT"):
        pos[:, J[k], 1] += 0.5 * drop
        pos[:, J[k], 2] -= 250 * depth
    for n in ("SPINE_CHEST", "NECK", "HEAD"):
        pos[:, J[n], 2] -= 200 * depth
    pos += rng.normal(0, 2, pos.shape)
    pos[:, :, 2] += 2500                                   # in front of the camera
    return pos


def random_rotation(seed=1):
    q, _ = np.linalg.qr(np.random.default_rng(seed).normal(size=(3, 3)))
    return q * np.sign(np.linalg.det(q))


def segment_features(pos):
    c = canonicalize(pos)
    s = frame_signals(c)
    reps = detect_reps(c["height"])
    parts = split_early_late(reps)
    frames = np.arange(parts["early"][0].start, parts["early"][-1].end + 1)
    return c, s, reps, parts, frames


def test_rep_detection_counts_synthetic_reps():
    _, _, reps, _, _ = segment_features(synthetic_squats(n_reps=12))
    assert len(reps) in (11, 12)          # first bottom may coincide with recording start


def test_early_late_do_not_overlap():
    reps = [Rep(i * 10, i * 10 + 5, i * 10 + 10) for i in range(11)]
    for f in config.SENSITIVITY_FRACTIONS:
        p = split_early_late(reps, f)
        assert p["early"][-1].end <= p["late"][0].start
        assert len(p["early"]) == len(p["late"]) >= 1


def test_spatial_features_are_frame_order_invariant_and_temporal_are_not():
    c, s, reps, parts, frames = segment_features(synthetic_squats())
    perm = np.random.default_rng(0).permutation(frames)
    a = spatial_features(c, s, frames)
    b = spatial_features(c, s, perm)
    assert all(np.isclose(a[k], b[k]) for k in a)
    # shuffling time destroys the spatiotemporal description
    shuffled = {k: v.copy() for k, v in s.items()}
    order = np.random.default_rng(1).permutation(len(s["height"]))
    for k in shuffled:
        shuffled[k] = shuffled[k][order]
    t1 = spatiotemporal_features(s, parts["early"])
    t2 = spatiotemporal_features(shuffled, parts["early"])
    assert not all(np.isclose(t1[k], t2[k]) for k in t1)


def test_canonical_frame_is_camera_rotation_invariant():
    pos = synthetic_squats()
    R = random_rotation()
    rotated = (pos - pos.mean((0, 1))) @ R.T + np.array([300.0, -200.0, 2800.0])
    c1, s1, *_ = segment_features(pos)
    c2, s2, *_ = segment_features(rotated)
    assert np.allclose(c1["height"], c2["height"], atol=1e-6)
    assert np.allclose(s1["knee_left"], s2["knee_left"], atol=1e-6)


def test_slower_late_reps_show_up_in_temporal_features():
    pos = synthetic_squats(slow_down=0.6)
    c, s, reps, parts, _ = segment_features(pos)
    early = spatiotemporal_features(s, parts["early"])
    late = spatiotemporal_features(s, parts["late"])
    assert late["T_duration_mean"] > early["T_duration_mean"]


def test_loso_has_no_participant_leakage():
    subjects = np.repeat([f"s{i}" for i in range(6)], 5)
    folds = loso_folds(subjects)
    assert len(folds) == 6
    for held, tr, te in folds:
        assert set(subjects[te]) == {held}
        assert held not in set(subjects[tr])
        assert len(tr) + len(te) == len(subjects)


def test_metrics_and_contrasts_on_known_errors():
    rows = []
    for s in range(8):
        for k in range(10):
            for cond, err in (("early/spatial", 2.0), ("late/spatial", 1.0),
                              ("early/spatiotemporal", 1.5), ("late/spatiotemporal", 1.5)):
                rows.append(dict(subject=f"s{s}", set_idx=k, condition=cond, y_true=12 + k, y_pred=12 + k + err))
    p = pd.DataFrame(rows)
    assert metrics(p[p.condition == "early/spatial"])["MAE"] == pytest.approx(2.0)
    con = contrasts(p, cluster_bootstrap(p, n_boot=200)).set_index("contrast")
    assert con.loc["late − early (spatial)", "estimate"] == pytest.approx(-1.0)
    assert con.loc["DiD: (late−early)temporal − (late−early)spatial", "estimate"] == pytest.approx(1.0)


def test_mediapipe_mapping_to_kinect_joints():
    from rpe.data import J
    from rpe.live import MP, mediapipe_to_kinect
    rng = np.random.default_rng(0)
    lm, vis = rng.normal(size=(5, 33, 3)), np.ones((5, 33))
    vis[:, MP["KNEE_LEFT"]] = 0.1                       # an occluded knee
    pos, conf = mediapipe_to_kinect(lm, vis)
    assert pos.shape == (5, 32, 3)
    assert np.allclose(pos[:, J["PELVIS"]], (lm[:, MP["HIP_LEFT"]] + lm[:, MP["HIP_RIGHT"]]) / 2)
    assert np.allclose(pos[:, J["ANKLE_RIGHT"]], lm[:, MP["ANKLE_RIGHT"]])
    assert (conf[:, J["KNEE_LEFT"]] == 0).all() and (conf[:, J["KNEE_RIGHT"]] == 2).all()
