"""Demo — estimate the RPE of one set from its early and late skeleton segments.

The models are trained on all *other* participants (the chosen participant is held out,
exactly as in the LOSO evaluation), then applied to the requested set. Optionally renders
an animated GIF of the skeleton with the early/late segments highlighted.

    python scripts/demo_predict.py --subject subject_03 --set 7 --gif
"""
import _bootstrap  # noqa: F401
import argparse

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib.animation import FuncAnimation, PillowWriter  # noqa: E402

from rpe import config  # noqa: E402
from rpe.data import BONES, J  # noqa: E402
from rpe.dataset import PRIMARY, build_segments, feature_columns, process_set  # noqa: E402
from rpe.models import fit_selected  # noqa: E402


def predict(subject: str, set_idx: int, fast: bool) -> pd.DataFrame:
    table, _ = build_segments(PRIMARY)
    if not ((table.subject == subject) & (table.set_idx == set_idx)).any():
        raise SystemExit(f"{subject} set {set_idx} is not in the primary dataset (excluded or missing).")
    rows = []
    for seg, rep in config.CONDITIONS:
        d = table[table.segment == seg]
        cols = feature_columns(d, rep)
        train = d[d.subject != subject]
        test = d[(d.subject == subject) & (d.set_idx == set_idx)]
        model, desc = fit_selected(train[cols].to_numpy(float), train.rpe.to_numpy(float),
                                   train.subject.to_numpy(), fast=fast)
        rows.append(dict(segment=seg, representation=rep, predicted_rpe=float(model.predict(test[cols].to_numpy(float))[0]),
                         reported_rpe=float(test.rpe.iloc[0]), model=desc))
    return pd.DataFrame(rows)


def animate(subject: str, set_idx: int, out: str, step: int = 2):
    st = process_set(subject, set_idx, PRIMARY)
    c, reps = st["canon"], st["reps"]
    from rpe.segmentation import split_early_late
    parts = split_early_late(reps)
    e0, e1 = parts["early"][0].start, parts["early"][-1].end
    l0, l1 = parts["late"][0].start, parts["late"][-1].end
    P = c["pos"].copy()
    P[:, :, 1] += c["height"][:, None]
    fig, (ax, axh) = plt.subplots(1, 2, figsize=(8, 4), gridspec_kw=dict(width_ratios=[1, 1.6]))
    lines = [ax.plot([], [], lw=2.5)[0] for _ in BONES]
    ax.set(xlim=(-1.2, 0.6), ylim=(-1.2, 1.0), aspect="equal", title="side view (canonical)")
    t = np.arange(len(P)) / config.FPS
    axh.axvspan(e0 / config.FPS, e1 / config.FPS, color="#2a78d6", alpha=0.15, label="early")
    axh.axvspan(l0 / config.FPS, l1 / config.FPS, color="#eb6834", alpha=0.15, label="late")
    axh.plot(t, c["height"], color="#0b0b0b", lw=1)
    cursor = axh.axvline(0, color="#0b0b0b", lw=1.5)
    axh.set(xlabel="time (s)", ylabel="pelvis height", title=f"{subject} set {set_idx}")
    axh.legend(loc="lower right")

    def update(f):
        col = "#2a78d6" if e0 <= f <= e1 else "#eb6834" if l0 <= f <= l1 else "#8a8984"
        for ln, (a, b) in zip(lines, BONES):
            ln.set_data(P[f, [J[a], J[b]], 2], P[f, [J[a], J[b]], 1])
            ln.set_color(col)
        cursor.set_xdata([f / config.FPS])
        return lines + [cursor]

    anim = FuncAnimation(fig, update, frames=range(0, len(P), step), blit=True)
    anim.save(out, writer=PillowWriter(fps=config.FPS / step))
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--subject", default="subject_03")
    ap.add_argument("--set", type=int, default=7, dest="set_idx")
    ap.add_argument("--fast", action="store_true", help="ridge-only model selection")
    ap.add_argument("--gif", action="store_true")
    a = ap.parse_args()
    res = predict(a.subject, a.set_idx, a.fast)
    print(res.round(2).to_string(index=False))
    if a.gif:
        out = config.FIG_DIR / f"demo_{a.subject}_set{a.set_idx}.gif"
        config.FIG_DIR.mkdir(parents=True, exist_ok=True)
        animate(a.subject, a.set_idx, str(out))
        print("animation:", out)


if __name__ == "__main__":
    main()
