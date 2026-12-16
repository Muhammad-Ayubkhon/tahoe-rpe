# Skeleton-Based Estimation of Perceived Exertion During Resistance Training

**Team Tahoe** · Computer Vision, fourth year 2026–2027 · Lecturer: Ibragim Atadjanov

Temurbek Muxammadiyev (230148, lead) · Temurbek Maksudov (210721) · Muhammad Ayubkhon Sharipkhonov (230217)

This repository implements the research proposal *"Skeleton-Based Estimation of Perceived Exertion
During Resistance Training: A Comparison of Spatial and Spatiotemporal Representations"* (v2.0) on the
PERSIST dataset. It is a participant-independent **2 × 2 analysis**: early- vs late-set skeleton
segments × spatial-only vs spatiotemporal representations, for set-level Borg RPE estimation.

The full write-up is in [reports/final_report.md](reports/final_report.md).

**Submission (course guide):** research paper [submission/Tahoe_P29_Paper.pdf](submission/Tahoe_P29_Paper.pdf) ·
A1 poster [submission/Tahoe_P29_Poster_A1.pdf](submission/Tahoe_P29_Poster_A1.pdf) ·
8-minute defence script [submission/defence_8min.md](submission/defence_8min.md).
Rebuild both PDFs with `.venv/bin/python submission/build.py --repo <GitHub URL>` (needs Google Chrome and `pip install markdown`).

## Headline result

| Condition (LOSO, 12 participants, 133 sets) | MAE [95% CI] | RMSE | within-participant ρ |
|---|---|---|---|
| early / spatial-only | 1.86 [1.53, 2.20] | 2.32 | 0.25 |
| late / spatial-only | 1.83 [1.52, 2.11] | 2.20 | 0.39 |
| early / spatiotemporal | 1.91 [1.57, 2.25] | 2.34 | 0.33 |
| late / spatiotemporal | 1.89 [1.50, 2.34] | 2.38 | 0.43 |
| *mean baseline* | 1.82 | 2.22 | — |
| *set-index reference (not skeleton)* | 1.37 | 1.72 | 0.88 |

H1, H2 and H3 are **not supported**. Under participant-independent evaluation, skeleton features
do not estimate absolute RPE better than the mean baseline. The result holds across all 9 analysis
setups. Movement does change from early to late repetitions (for example, ascent time
rises in 12/12 participants), and models rank sets within a participant with a positive
correlation. Between-participant differences in RPE level dominate the error.

## Repository layout

```
src/rpe/            library code
  config.py         every analysis choice (seeds, thresholds, segmentation, CV)
  data.py           PERSIST loading, manifest, set/RPE alignment, camera quality
  preprocess.py     smoothing, gap interpolation, canonical body frame, size normalisation
  segmentation.py   repetition detection, early/late split
  features.py       spatial-only + spatiotemporal features, sequence tensors
  dataset.py        segment table for any preprocessing variant (cached)
  models.py         sklearn pipelines, validation-only model selection, 1D-CNN
  evaluation.py     LOSO, metrics, cluster bootstrap, paired tests, DiD, verdicts
  viz.py            figures
scripts/            one script per pipeline stage (s00 … s06) + demo
tests/              unit + web-server tests (synthetic data; one end-to-end test needs the dataset)
results/tables/     CSV + Markdown result tables
results/figures/    PNG figures (the demo GIF is generated locally, not published)
reports/            final report
docs/               research proposal (PDF)
presentation/       slides (Tahoe_P29_Presentation.pptx), talk plan, per-speaker scripts, Q&A, demo checklist
webapp/             Tahoe Gym: local web app for gym users built on the project models
start.command       one-click start of the web app (macOS)
```

## Setup

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### Data access

PERSIST (Albert et al., Zenodo [10.5281/zenodo.7437230](https://doi.org/10.5281/zenodo.7437230)) has
**restricted access** for scientific use. Put the archive
at `data/raw/PERSIST.zip`. Stage 0 extracts only the Azure Kinect skeleton streams and the
RPE/set-timing JSON files (~1 GB of the 28 GB), plus `flywheel/kmeter.json` for the exploratory fatigue
analysis (only its per-repetition power/speed values are read; it also holds personal fields, which are never
used or shown). IMU, ECG/HRV and the other flywheel files stay in the archive.
`data/` is git-ignored. **Do not commit or redistribute the dataset.** Cite: J. A. Albert et al., PERSIST,
*Data* 8(1):9, 2023, doi:10.3390/data8010009.

### Key settings (`src/rpe/config.py`)

| Setting | Value |
|---|---|
| Evaluation | leave-one-subject-out, 12 folds; inner 5-fold GroupKFold for model selection |
| Uncertainty | participant (cluster) bootstrap, 5,000 resamples; Holm-corrected Wilcoxon |
| Practical threshold | 0.5 Borg points |
| Inclusion | ≥ 6 detected repetitions and ≥ 50 % recording coverage (133 of 137 sets) |
| Segments | early = first ⅓, late = last ⅓ of detected repetitions |
| Preprocessing | Savitzky–Golay 0.3 s; canonical body frame; leg-length scaling |
| Seed | 42 |

## Run

```bash
./run_all.sh                    # everything, ≈ 30–40 min on a laptop CPU
```

or stage by stage:

```bash
.venv/bin/python -m pytest -q tests                 # 20 tests, ~2 s (end-to-end server test skips without data)
.venv/bin/python scripts/s00_prepare_data.py        # extract skeletons + labels
.venv/bin/python scripts/s01_audit.py               # audit, alignment, camera quality, rep counts
.venv/bin/python scripts/s02_build_features.py      # segmentation + features
.venv/bin/python scripts/s03_baseline_pilot.py      # baselines; fixes the 0.5-point threshold
.venv/bin/python scripts/s04_main_experiment.py     # primary 2x2 + temporal CNN (~13 min; --skip-cnn ~2 min)
.venv/bin/python scripts/s05_sensitivity.py         # 9 setups (~12 min; --fast for ridge only)
.venv/bin/python scripts/s06_exploratory.py         # exploratory analyses
.venv/bin/python scripts/s08_fatigue_model.py       # exploratory: fatigue (flywheel power loss) from the skeleton
```

### Demo

```bash
.venv/bin/python scripts/demo_predict.py --subject subject_03 --set 7 --gif
```

The demo trains the four condition models on the other 11 participants. It then estimates the RPE of
the chosen set from its early and its late segment and writes an animated skeleton to
`results/figures/demo_subject_03_set7.gif`. The GIF shows one participant's full skeleton motion, so it is
git-ignored and never published; it is generated locally only.

### Live webcam demo

```bash
.venv/bin/python scripts/webcam_demo.py            # SPACE = start/stop a set, Q = quit
.venv/bin/python scripts/webcam_demo.py --rpe 13   # also compare with your own Borg rating
```

MediaPipe Pose estimates the skeleton from a normal webcam. It is mapped to the Azure Kinect joint
layout (`src/rpe/live.py`) and goes through the same preprocessing, repetition detection, early/late
split and the four condition models, trained on all 12 PERSIST participants. Stand side-on, with your
whole body in view, and do 6–12 squats. This demonstrates the pipeline on new input. It does **not**
validate the models: a single RGB camera is not two depth cameras, ordinary squats are not flywheel
squats, and the models predict close to the training average for unseen people.

### Tahoe Gym web app

```bash
./start.command                           # one click (double-click in Finder): venv, assets, server, browser
# or by hand:
.venv/bin/python webapp/fetch_assets.py   # once: MediaPipe runtime, pose + hand models, Montserrat (~65 MB)
.venv/bin/python webapp/server.py         # open http://localhost:8000 in Chrome
```

A local web app for people in the gym, built on the project models. It works offline once the assets
are downloaded, and no video leaves the computer.

* **Tracking.** MediaPipe Pose (standard or heavy) and Hand Landmarker (fingers) run in the browser. The
  built-in Mac camera is preferred, and there is a camera picker. Limb chips and framing hints show what
  is tracked. Gestures replace the keyboard. A thumb up 👍 (held for ~0.7 s) starts a set and a thumb down 👎
  stops it, or cancels the countdown. On the result screen 👍 saves the set and 👎 discards it.
  Raising both hands above the head also starts or stops a set. After a gesture fires, the hand must
  drop before the next one counts, so the 👎 that stops a set cannot also discard its result. The
  classifier (`webapp/static/gestures.js`) accepts only a fist with the thumb clearly vertical.
* **Exercises.** Squats (bodyweight, barbell, goblet, flywheel) get the model's RPE estimate. Lunges and
  push-ups get counting, technique, tempo and velocity only, because the model was trained on squats.
* **Live feedback.** A joint-angle counter with technique cues (depth, trunk or body line, tempo) and
  voice. **Velocity loss** is the peak upward speed of each repetition against the best of the first
  three. Above the profile's threshold (25% by default) the app warns once per set, and it can stop
  the set automatically.
* **Result.** The server runs the project pipeline and the four condition models on the set's joint
  coordinates. The user sees the model estimate, the personally **calibrated** estimate, their own Borg
  rating, load advice, per-repetition tempo, the early-to-late slowdown, and a **skeleton replay** of
  the weakest repetition (all repetitions can be replayed).
* **Programmes and load.** Templates (3×10, 5×5, 3×15, pyramid) set the target repetitions, effort zone
  and rest. A next-weight recommendation follows from the last set's weight and RPE.
* **Profiles.** Several people can use one computer. Each profile has its own history, zone, rest,
  countdown and velocity-loss threshold.
* **History and reports.** CSV export, a printable PDF report, and progress charts (effort, slowdown,
  volume).
* **Calibration experiment.** The Progress page tests online, on the user's own sets, whether the
  personal offset beats the raw model and the person's own mean rating. *Export for the experiment*
  writes every profile's squat sets to a CSV. Put those files in `data/own/`, then run
  `.venv/bin/python scripts/s07_calibration_experiment.py`. It writes
  `results/tables/calibration_experiment.md` with people pseudonymised as P1, P2, and so on. This is
  exploratory and not part of the pre-registered analysis.

* **Demo without a camera.** "ДЕМО-ПОДХОД" runs a synthetic person (10 squats that slow down
  towards the end, one of them shallow) through the real pipeline: the live counter, velocity, the
  server and the models. "+ ДЕМО-ПРОФИЛЬ" in the profile creates "Алекс", a fictional person with four
  weeks of synthetic training (82 sets). The profile is marked ДЕМО everywhere and is never included
  in the experiment export. A demo set run inside a real profile does not change its calibration.
  `s07_calibration_experiment.py --demo` runs the experiment on synthetic people and writes
  `calibration_experiment_DEMO.md`.
* **Consistency and records.** A 12-week training calendar, a weekly streak, personal records per
  exercise (a record is announced when a set is saved), and nine achievements for regular, honest training.
* **Gym tools.** A one-rep max calculator (Epley/Brzycki) with a percentage table, a plate calculator
  that draws the loaded barbell, a warm-up ramp to the working weight with plates per side, and the
  estimated 1RM trend from history.
* **Session summary.** "ИТОГ ТРЕНИРОВКИ" makes a card of the day (sets, repetitions, tonnage,
  exercises, records) to download as a PNG or copy as text.

* **Muscle picker (3D).** "МЫШЦЫ" shows a rotatable 3D mannequin (three.js). Click muscles (or pick them
  from the list) and the app builds today's plan: exercises that cover the chosen muscles, sets × reps from
  the current programme, and a technique cue. Exercises the camera can count start with one click.
  "НАГРУЗКА ЗА НЕДЕЛЮ" shades each muscle by its sets in the last 7 days.
* **Camera control.** The camera button on the video turns the camera off: the stream stops, the
  light on the Mac goes out, and the screen lock is released. It is disabled during a set.
* **Tempo metronome.** A target tempo (2-0-1, 3-1-1, 4-0-1, 3-0-3) beeps at each phase during the set.
  The tempo tile compares the measured down and up times with the target.
* **Repetition comparison.** In the replay, "СРАВНЕНИЕ С ЛУЧШИМ" overlays the best repetition as a
  translucent ghost, aligned by phase, with the angle difference.
* **Voice commands (off by default).** "старт", "стоп", "отдых", "пропустить", "демо", and on the
  result "оценка 14", "сохранить", "удалить" (English equivalents too). Chrome's speech recognition sends
  audio to Google's servers, so the app asks once before enabling it.
* **English interface.** The RU/EN button switches the whole interface, the voice prompts and the
  summary card live, without a reload: the camera, the open page and an unsaved result stay. The app text stays Russian in code; `webapp/static/i18n.js` translates it on the fly.
* **Phone and PWA.** The app installs as a PWA (manifest, icons, offline cache by service worker). To
  use a phone as the camera, run `.venv/bin/python webapp/server.py --lan`. It serves HTTPS on port 8443
  with a self-signed certificate and prints the address to open on the phone. Accept the certificate
  warning. The camera needs HTTPS. With an untrusted certificate the offline cache may not register,
  but the app works.

* **Look and motion.** Liquid-glass buttons in white Apple-style frosted glass on a black background: blurred translucent glass, a highlight that follows the
  pointer, a light running along the rim, a ripple and a springy press. Statistics are animated: numbers
  count from the old value to the new one, lines draw in, bars grow, and the calendar and achievements
  appear in a wave when they scroll into view. All motion is switched off when the system asks for
  reduced motion.

**Static hosting (Netlify).** `.venv/bin/python webapp/build_static.py` writes `webapp/dist/`, a copy
that needs no Python server. The set is analysed in the browser: a Web Worker runs the project's own
pipeline (`src/rpe/live_core.py` and its numpy/scipy modules) under Pyodide. The four condition models
are exported to JSON by `src/rpe/portable.py`, which holds fitted parameters only and no participant
data. Tests check that the export predicts exactly what sklearn predicts. MediaPipe loads from its
public CDN. `NETLIFY_AUTH_TOKEN=... ./webapp/deploy_netlify.sh` builds and deploys. Without a token,
drag `webapp/dist` onto https://app.netlify.com/drop. The first analysis downloads Python (~15 MB,
once, about 5 s). The landmarks still never leave the device.

Data stay in the browser (localStorage). This is not a medical device, and it does not validate the
models (see the webcam demo note above).

## Leakage prevention

* The participant is the unit of evaluation. The same leave-one-subject-out folds are used for every
  condition (`results/tables/split_manifest.csv`).
* Imputation, variance filtering, scaling, model family and hyper-parameters are fitted inside the
  training participants of each fold (GroupKFold inner CV). The CNN chooses its epoch count on held-out
  *training* participants.
* Tests check that no participant appears in both train and test, that spatial features ignore frame
  order and spatiotemporal features do not, and that the canonical frame is invariant to camera
  rotation.

## Reproducibility

Seeds, thresholds and software versions are written to `results/run_info_<stage>.json`. Predictions
per fold, together with the model each fold selected, are in `results/predictions.csv`.

## AI assistance

The code and the first version of the report were written with an AI assistant from
the team's proposal and dataset. See §10 of the report.
