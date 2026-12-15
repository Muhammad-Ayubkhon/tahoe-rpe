# Script — Muhammad Ayubkhon Sharipkhonov (data)

Slides 3, 4, 5, 15. About 4 minutes.
Говорить своими словами; текст ниже — опора, не читать дословно.

## Slide 3 — Data: PERSIST (1:00)

- PERSIST, Albert et al. 2023: 12 participants, 12 sets of 12 flywheel squats each.
- Two Azure Kinect cameras; we use the fused 3D skeleton: 32 joints, 30 frames per second.
- One Borg rating per **set** — not per repetition. That matters for the design.
- We used only skeletons; IMU, heart rate and flywheel data stayed unused.
- 133 of 137 sets kept: at least 6 detected repetitions and at least half of the set recorded.
- Restricted-access data; not in our repository.

## Slide 4 — Pipeline (1:00)

Walk left to right:
1. Fused skeleton, short gaps filled.
2. Smoothing (Savitzky–Golay, 0.3 s), body-centred frame, everything scaled by leg length —
   so tall and short people are comparable and camera position does not matter (a unit test rotates the camera).
3. Repetitions = local minima of pelvis height.
4. Early = first third of repetitions, late = last third.
5. Features, 6. models — "Temurbek Maksudov will explain those."

## Slide 5 — Repetition detection (1:00)

- Each dip is one squat; blue region = early third, red = late third.
- Be open: the last squat is often not counted, because the recording stops before the person
  stands up. This happened in **81 of 133 sets**.
- "We found this ourselves, added a version that counts it, and the conclusions did not change."

Hand over: "Temurbek Maksudov — the four conditions."

## Slide 15 — Robustness and limitations (1:00)

- Nine analysis setups: thirds, quarters, halves; each camera alone; no smoothing; no size
  normalisation; final repetition counted; all 137 sets. Errors 1.74–1.94.
- No difference reached 0.5 points. A few small ones (up to 0.16) had intervals excluding zero.
  Example if asked: with the final repetition counted, spatiotemporal was *worse* than spatial by 0.13.
- Main weakness: only 12 people.
- No novelty claim: Albert and Arnrich (2024) already predict exertion from skeletons.

Hand over: "Temurbek Muxammadiyev will conclude."

## Know your code

- `src/rpe/data.py` — extract from the archive, manifest, set/RPE alignment, camera quality
- `src/rpe/preprocess.py` — smoothing, gaps, canonical frame, size normalisation
- `src/rpe/segmentation.py` — `detect_reps`, early/late split, `count_cut_last`
- `scripts/s00_prepare_data.py`, `s01_audit.py`, `s05_sensitivity.py`
- `results/tables/alignment_checks.md`, `segments_overview.md`, `sensitivity_conditions.md`
