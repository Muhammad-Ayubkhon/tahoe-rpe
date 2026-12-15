"""Calibration experiment on our own gym recordings (Tahoe Gym web app).

Question: the project found that people use the Borg scale at different levels, so a model trained
on other people misses a new person by a roughly constant offset. Does a per-person offset learned
online from that person's earlier ratings fix it?

Input: CSV files exported from the app (Progress → "Экспорт для эксперимента"), copied to data/own/.
Columns: person, date, exercise, set_of_day, weight_kg, reps, model_rpe, own_rpe.
For every rated set from a person's 4th rated set on, three estimates use only earlier sets:
  model        — the model trained on the 12 PERSIST participants, unchanged;
  model+calib  — model + mean(own − model) over the person's previous ≤10 rated sets;
  person mean  — the person's own mean rating so far (a no-camera baseline).
Output: results/tables/calibration_experiment.{csv,md}. People appear as P1, P2, ... only.
Exploratory: small sample, not part of the pre-registered analysis.

  --demo  runs the same analysis on SYNTHETIC people (no real data) and writes
          calibration_experiment_DEMO.{csv,md}, to show what the output looks like.
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "own"
OUT = ROOT / "results" / "tables"
WINDOW, MIN_PAST = 10, 3


def online_errors(df: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for person, g in df.groupby("person", sort=False):
        g = g.sort_values("date").reset_index(drop=True)
        for i in range(len(g)):
            past = g.iloc[max(0, i - WINDOW):i]
            if len(past) < MIN_PAST:
                continue
            own, model = g.own_rpe[i], g.model_rpe[i]
            off = (past.own_rpe - past.model_rpe).mean()
            rows.append(dict(person=person, model=abs(model - own),
                             calibrated=abs(np.clip(model + off, 6, 20) - own),
                             person_mean=abs(past.own_rpe.mean() - own)))
    return pd.DataFrame(rows)


def synthetic(n_people=8, n_sets=15, seed=0) -> pd.DataFrame:
    """Fake people built to mirror the project finding: each person has their own Borg level
    (offset, SD 2 points, like the
    spread between PERSIST participants); the model predicts near the training mean and tracks effort weakly."""
    rng = np.random.default_rng(seed)
    rows = []
    for p in range(n_people):
        offset = rng.normal(0, 2.0)
        for k in range(n_sets):
            effort = 15.3 + rng.normal(0, 1.5)
            own = int(np.clip(round(effort + offset + rng.normal(0, 0.8)), 6, 20))
            model = float(np.clip(15.6 + 0.3 * (effort - 15.3) + rng.normal(0, 0.6), 6, 20))
            rows.append(dict(person=f"synthetic_{p + 1}", date=pd.Timestamp("2026-01-01") + pd.Timedelta(days=2 * k),
                             exercise="barbell", set_of_day=1, weight_kg=60, reps=10, model_rpe=round(model, 2), own_rpe=own))
    return pd.DataFrame(rows)


def main():
    demo = "--demo" in sys.argv
    if demo:
        df = synthetic()
    else:
        files = sorted(SRC.glob("*.csv"))
        if not files:
            sys.exit(f"No exports in {SRC}. In the app: Прогресс → «Экспорт для эксперимента», then copy the CSV there.\n"
                     "To see the output on synthetic data: --demo")
        df = pd.concat([pd.read_csv(f) for f in files], ignore_index=True)
    df = df.dropna(subset=["model_rpe", "own_rpe"]).drop_duplicates(subset=["person", "date"])
    df["date"] = pd.to_datetime(df["date"])
    names = {p: f"P{i + 1}" for i, p in enumerate(df.person.unique())}   # pseudonymise
    df["person"] = df.person.map(names)
    err = online_errors(df)
    if err.empty:
        sys.exit(f"Need at least {MIN_PAST + 1} rated squat sets for one person.")

    per = err.groupby("person").agg(n=("model", "size"), model=("model", "mean"),
                                   calibrated=("calibrated", "mean"), person_mean=("person_mean", "mean")).reset_index()
    pooled = pd.DataFrame([dict(person="pooled (all sets)", n=len(err), model=err.model.mean(),
                                calibrated=err.calibrated.mean(), person_mean=err.person_mean.mean())])
    macro = pd.DataFrame([dict(person="mean over people", n=len(per), model=per.model.mean(),
                               calibrated=per.calibrated.mean(), person_mean=per.person_mean.mean())])
    table = pd.concat([per, pooled, macro], ignore_index=True)
    OUT.mkdir(parents=True, exist_ok=True)
    stem = "calibration_experiment_DEMO" if demo else "calibration_experiment"
    table.round(3).to_csv(OUT / f"{stem}.csv", index=False)

    title = ("# Calibration experiment — SYNTHETIC DEMO DATA (not real people, not a result)" if demo
             else "# Calibration experiment (exploratory, own gym recordings)")
    lines = [title, "",
             f"{len(names)} people, {len(df)} rated squat sets, {len(err)} sets evaluated online "
             f"(each uses only the person's earlier sets; offset window {WINDOW}, at least {MIN_PAST} past sets).", "",
             "MAE in Borg points (lower is better).", "",
             "| Person | Sets | Model | Model + calibration | Person's own mean |", "|---|---:|---:|---:|---:|"]
    for r in table.itertuples():
        lines.append(f"| {r.person} | {r.n} | {r.model:.2f} | {r.calibrated:.2f} | {r.person_mean:.2f} |")
    gain = err.model.mean() - err.calibrated.mean()
    wins = int((per.calibrated < per.model).sum())
    lines += ["", f"Calibration changed the pooled MAE by {-gain:+.2f} points and helped {wins} of {len(per)} people.",
              "Synthetic people generated to mirror the project finding: this only shows the analysis, it is not evidence."
              if demo else "Small, non-random sample recorded with a webcam: treat as a feasibility check, not evidence."]
    (OUT / f"{stem}.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
