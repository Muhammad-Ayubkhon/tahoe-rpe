# Script — Temurbek Maksudov (features and models)

Slides 6, 8, 9, 10, 13, 14. About 5 minutes.
Говорить своими словами; текст ниже — опора, не читать дословно.

## Slide 6 — 2 × 2 design (1:00)

- Two segments (early, late) × two representations = four conditions.
- **Spatial-only, 290 features:** mean, std and percentiles of joint positions and angles.
  "If you shuffle the frames, these features do not change."
- **Spatiotemporal, 132 features:** per-repetition duration, descent/ascent time, velocities,
  jerk, phase-normalised trajectories, and trends across repetitions. "They keep time order."
- Unit tests check both properties.
- Secondary: a small 1D CNN on time-normalised repetitions.
- Models: Ridge, random forest, gradient boosting; validation picks one per fold.

Hand over: "Temurbek Muxammadiyev — how we evaluated."

## Slide 8 — Demo command (0:45, +0:30 live)

- "The demo uses exactly the same logic as the evaluation."
- Steps: hold out participant 3 → train four models on the other 11 → predict set 7 from early and late
  segments → animate.
- If running live: see `demo_checklist.md`. Takes about 13 seconds.

## Slide 9 — Animation (0:30)

- Left: body-centred skeleton from the side. Right: pelvis height; cursor moves with the skeleton.
- Blue = early frames, orange = late frames — these feed the early and late models.

## Slide 10 — Demo output (0:45)

- Predictions 15.2–15.7; reported rating 13 → 2.2–2.7 points too high.
- Validation chose Ridge with very strong regularisation (alpha 3,160–10,000), so the model predicts
  close to the training average (about 15.8).
- "One set is an example, not evidence. The next slide shows the same for all 133 sets."

## Slide 13 — Movement changed (1:00)

- Last repetitions vs earlier ones, in 12 of 12 people: +0.13 s to stand up, −0.06 leg lengths/s peak
  ascent speed, +4.2° hip range of motion.
- First two repetitions excluded: the flywheel is still spinning up. "Our first version overstated
  the effect because of this; we re-ran it."
- Exploratory, fits fatigue but does not prove it.

## Slide 14 — Why the models failed (1:00)

- People use the scale differently: one person rated the first set 11, another 15.
- Within a person the models order sets somewhat correctly (rank correlation 0.25–0.43), but cannot
  guess the person's level on the scale. That level difference dominates the error.
- Exploratory: comparing each set with the person's own first set lowered error to 1.58–1.75 — but this
  also reveals which set is first, so part of the gain may come from set position.
- "This is our interpretation, not something we proved."

Hand over: "Muhammad Ayubkhon — how far to trust this."

## Know your code

- `src/rpe/features.py` — `frame_signals`, `spatial_features`, `spatiotemporal_features`, `sequence_tensor`
- `src/rpe/models.py` — sklearn pipelines, inner GroupKFold selection, `RepCNN`
- `scripts/s02_build_features.py`, `s06_exploratory.py`, `demo_predict.py`
- `results/tables/feature_dictionary.csv`, `exploratory_early_late_kinematics.md`, `exploratory_startup_check.md`
