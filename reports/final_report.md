# Skeleton-Based Estimation of Perceived Exertion During Resistance Training: A Comparison of Spatial and Spatiotemporal Representations

**Final project report** · Computer Vision, fourth year 2026–2027 · Lecturer: Ibragim Atadjanov
**Team Tahoe:** Temurbek Muxammadiyev (230148, team leader) · Temurbek Maksudov (210721) · Muhammad Ayubkhon Sharipkhonov (230217)
**Category:** C — Human Activity, Behaviour & Interaction · Implements proposal v2.0 (31 October 2026)

---

## Abstract

We asked whether markerless 3D skeleton motion recorded during repeated flywheel squats can estimate
the set-level Borg Rating of Perceived Exertion (RPE). We also asked whether accuracy depends on
(a) taking the skeleton from the early or the late repetitions of a set and (b) using a spatial-only
or a spatiotemporal representation. On the PERSIST dataset (12 participants, 133 quality-checked sets,
fused Azure Kinect 3D joints), we ran a leave-one-subject-out (LOSO) 2 × 2 experiment. Model selection
used training participants only, and uncertainty comes from a participant-level bootstrap. All four
conditions reached MAEs of 1.83–1.91 Borg points. A mean-predicting baseline scored 1.82, and a
non-skeleton reference that uses only the set number scored 1.37. None of the three hypotheses was
supported. The early-vs-late difference (−0.03 and −0.02), the spatiotemporal-vs-spatial difference
(+0.05) and their interaction (+0.02) are all far below the pre-defined 0.5-point threshold, with 95%
CIs that include zero. A compact 1D-CNN and eight alternative analysis setups gave the same picture. The
movement itself did change within a set. The ascent/descent time ratio rose from early to late
repetitions in 11 of 12 participants after excluding the flywheel's start-up repetitions (paired dz = 1.7), and models ranked sets within a participant with
a positive correlation (ρ ≈ 0.25–0.43). The bottleneck is between-participant differences in RPE level,
which partial-set skeleton motion does not reveal. In an exploratory analysis, normalising features to
each participant's own first set lowered MAE to 1.58–1.75.

---

## 1. Problem and research question

Perceived exertion is a person's internal response to exercise, and it rises over repeated training
sets. PERSIST [1] records 12 sets of 12 flywheel squats per participant, with synchronised two-camera
Azure Kinect skeleton tracking and a Borg RPE rating after each set. Albert & Arnrich [2] already
predict RPE from Azure Kinect skeleton features, so skeleton-based RPE estimation on its own is not
our contribution. We study *where in the set* the informative movement lies and *whether temporal
modelling changes that*.

> **Research question.** To what extent does set-level perceived-exertion estimation from skeletal
> movement differ between early- and late-set repetitions in PERSIST? How does this difference depend on
> spatial-only versus spatiotemporal skeleton representations under participant-independent evaluation?

**Hypotheses** (from the proposal, §04):
**H1** — performance differs between early- and late-set segments;
**H2** — spatiotemporal representations outperform spatial-only ones;
**H3** — the early/late difference depends on the representation (interaction).
The primary metric is participant-held-out MAE. RMSE and Spearman correlation are secondary.

## 2. Related work

| Work | What it establishes | Relation to this project |
|---|---|---|
| [1] Albert et al., *Data* 2023 — PERSIST | Multimodal dataset: 12 shareable participants, 12 × 12 flywheel squats, Borg RPE per set, Azure Kinect 2D/3D skeletons, IMU, ECG/HRV | Our data source. We use only the 3D skeletons. |
| [2] Albert & Arnrich, *BSPC* 2024 | Predicts RPE and power from Azure Kinect skeleton sequences with handcrafted kinematic features and deep feature maps | Closest predecessor. We add the early/late × representation comparison under LOSO. *The team still has to check that [2] does not report this exact comparison before any novelty claim (see §8).* |
| [3] Borg, *MSSE* 1982 | Psychophysical basis of RPE and the Borg scale | RPE is subjective and set-level; it is not a per-repetition fatigue label. |

## 3. Data and audit

**Source.** PERSIST, Zenodo record 7437230 (restricted scientific-use access). The archive (5.05 GB
compressed, 28 GB uncompressed) holds 12 participants. We extracted only `azure/` (the fused
skeleton per set plus the raw `master`/`sub` camera streams) and the `rpe_ratings.json` and
`time_selection.json` files, about 1 GB in total.

**Audit results** (`results/tables/alignment_checks.md`, `manifest.csv`):

* 137 sets with skeletons: 11 participants × 12 sets, plus subject_10 with 5 sets (5 RPE labels; 6
  annotated set times, of which the sixth has no skeleton and no label).
* The number of RPE labels equals the number of skeleton sets for every participant. All labels lie in
  the Borg 6–20 range; the observed range is 11–20.
* The fused stream has 32 joints at 30 Hz (median frame interval 33.333 ms) and no missing values.
* Per-camera quality (`camera_quality_summary.md`, Fig. 4): no lower-body joint ever has confidence 0;
  4–7% of lower-body joints have *low* confidence. The `master` camera averages 5 frames per set with
  no tracked body; `sub` averages 0.7.
* **Recording coverage.** Skeleton start times agree with the annotated set start (usually within a
  few seconds). In four sets, however, the skeleton recording covers less than half of the annotated
  set duration: subject_06 sets 1, 2 and 9, and subject_10 set 5 (coverage 17–45%). The same four sets
  are the only ones with fewer than 6 detected repetitions.

**RPE structure** (Fig. 1, `pilot_rpe_variance.md`). RPE rises across sets. The total SD is 2.17, the
mean within-participant SD is 1.92, and the SD of participant means is 1.19, so each participant rates
at a clearly different level.

![RPE by set](../results/figures/01_rpe_by_set.png)

## 4. Method

### 4.1 Pipeline

```
fused 3D joints (32 × 3, mm, 30 Hz)
  → Savitzky–Golay smoothing (0.3 s) + interpolation of untracked joints (single-camera variants)
  → canonical body frame: up = principal direction of pelvis motion; lateral = left→right hip;
    forward = cross product; pelvis-relative joints; scaled by leg length (hip–knee–ankle)
  → repetition segmentation on pelvis height (bottoms with prominence ≥ 40% of range, ≥ 0.8 s apart)
  → early = first ⅓ of reps, late = last ⅓ of reps (non-overlapping)
  → spatial-only features | spatiotemporal features | rep-sequence tensors
  → LOSO regression of the parent set's RPE → 2 × 2 comparison
```

The canonical frame makes features independent of camera placement, so the same code runs on the
fused stream and on each single camera. It also removes body size, which would otherwise act as a
participant fingerprint. A unit test checks that a randomly rotated and translated skeleton gives
identical signals.

**Segmentation** (Fig. 2). 120 of 137 sets have 11–12 detected repetitions; in 81 of the
133 analysed sets the final repetition is missed because the recording ends before the participant stands
up again, so the late segment usually covers repetitions 8–11. We found this after the primary run; §5.4
reports a variant that counts it. **Inclusion rule for the primary analysis:** at least 6 detected
repetitions *and* at least 50% recording coverage. This excludes the 4 truncated sets above and leaves
133 sets from 12 participants. The coverage criterion was added after the audit, because "early" and
"late" are only meaningful if the recording spans the set. A sensitivity run keeps all 137 sets, using
a time-based split for the 4 truncated ones. Each segment contains 2–5 repetitions (mean 3.9).

![Segmentation](../results/figures/02_segmentation_example.png)
![Canonical skeleton](../results/figures/03_canonical_skeleton.png)

### 4.2 Representations

| | Spatial-only (290 features) | Spatiotemporal (132 features) |
|---|---|---|
| What | Distribution statistics (mean, SD, p5, p50, p95) over the frames of the segment of 14 joints' normalised 3D coordinates and 16 interpretable signals: knee/hip/ankle angles (L/R), trunk inclination, head flexion, lateral trunk lean, stance width, knee/ankle width ratio (valgus proxy), pelvis-over-ankle offsets, L–R asymmetries | Per-repetition kinematics: duration, descent/ascent time and ratio, depth, knee/hip/trunk range of motion, peak and mean vertical velocities, peak knee/hip angular velocities, peak acceleration, jerk RMS, time-to-peak-velocity, bottom pause. Each is aggregated over the segment's reps as mean, CV and slope. Also phase-normalised mean repetition trajectories (7 signals × 10 phases), inter-rep trajectory variability and cadence. |
| Temporal order | **Discarded**: features are invariant to frame permutation (unit test) | **Kept**: velocities, phase order and within-segment trends; shuffling frames changes the features (unit test) |

**Secondary temporal model.** RepCNN takes each repetition resampled to 50 points × 10 channels
(pelvis height and velocity, knee/hip/ankle angles L/R, trunk inclination, knee-width ratio). A shared
3-layer 1D-CNN encodes each repetition, embeddings are mean-pooled over the segment's repetitions, and
a small regression head outputs RPE (3-seed ensemble, AdamW, smooth-L1 loss).

### 4.3 Models and model selection

Each pipeline is median imputation → variance filter → standardisation → regressor. The candidates are
Ridge (11 α values from 10⁻¹ to 10⁴), Random Forest (4 configurations) and Gradient Boosting
(4 configurations). For **each outer LOSO fold**, the model family and hyper-parameters are chosen by
5-fold GroupKFold over the 11 *training* participants (MAE) and refitted on them. The procedure is
identical for all four conditions. The CNN picks its number of epochs on 20% of the training
participants held out for validation.

### 4.4 Evaluation

* **Splits.** LOSO with 12 folds, identical for every condition (`split_manifest.csv`). All sets of a
  participant are in one fold. No random set-level split is used.
* **Metrics.** Pooled MAE (primary), RMSE, pooled Spearman ρ, mean within-participant Spearman ρ, and
  per-participant MAE.
* **Uncertainty.** Cluster bootstrap over participants (5,000 resamples). Each contrast is computed on
  the same resample, so the CIs are paired.
* **Tests.** Paired contrasts for early vs late, spatiotemporal vs spatial and difference-in-differences
  (DiD), each with a bootstrap CI and a participant-level Wilcoxon signed-rank test (Holm-corrected
  across the 7 contrasts).
* **Decision rule (proposal §07).** A hypothesis is supported only if the bootstrap CI excludes 0 *and*
  the participant-level Wilcoxon p < 0.05 (for H2, also in the direction of lower MAE). We never rely
  on a single pooled score.
* **Practical threshold.** 0.5 Borg points (half the scale's resolution). It was set in the configuration
  before any model was run. The proposal planned to set it after the baseline pilot, so this is a
  deviation. One skeleton condition (early / spatial-only) was also run as a timing test before the pilot.
* **References on identical folds.** A mean baseline (training-participant mean RPE) and a set-index
  reference (linear RPE ~ set number). The set-index reference is not a skeleton method; it shows how
  much the protocol position alone explains.

## 5. Results

### 5.1 Primary 2 × 2 experiment

| Condition | MAE [95% CI] | RMSE | Spearman (pooled) | Spearman (within participant) | Most often selected model |
|---|---|---|---|---|---|
| early / spatial-only | **1.86** [1.53, 2.20] | 2.32 | −0.05 | 0.25 | Ridge α = 10⁴ (7/12 folds) |
| late / spatial-only | **1.83** [1.52, 2.11] | 2.20 | 0.17 | 0.39 | Random Forest (8/12) |
| early / spatiotemporal | **1.91** [1.57, 2.25] | 2.34 | −0.11 | 0.33 | Ridge α ≥ 316 (12/12) |
| late / spatiotemporal | **1.89** [1.50, 2.34] | 2.38 | 0.16 | 0.43 | Ridge α = 3162 (9/12) |
| *early / 1D-CNN (secondary)* | 1.82 [1.44, 2.21] | 2.26 | 0.14 | 0.22 | 5–6 epochs (11/12) |
| *late / 1D-CNN (secondary)* | 1.83 [1.50, 2.14] | 2.23 | 0.11 | 0.30 | 5–10 epochs |
| *mean baseline* | 1.82 [1.52, 2.13] | 2.22 | — | — | — |
| *set-index reference (not skeleton)* | 1.37 | 1.72 | 0.62 | 0.88 | — |

![MAE per condition](../results/figures/05_condition_mae.png)

### 5.2 Hypothesis tests

| | Contrast (Δ MAE; negative = first term better) | Estimate | 95% CI | Wilcoxon p | Participants with Δ < 0 |
|---|---|---|---|---|---|
| H1 | late − early (spatial) | −0.03 | [−0.20, 0.14] | 0.97 | 7/12 |
| H1 | late − early (spatiotemporal) | −0.02 | [−0.22, 0.26] | 0.18 | 10/12 |
| H1 | late − early (pooled over representations) | −0.02 | [−0.15, 0.09] | 0.85 | 6/12 |
| H2 | spatiotemporal − spatial (early) | +0.04 | [−0.08, 0.20] | 0.42 | 5/12 |
| H2 | spatiotemporal − spatial (late) | +0.06 | [−0.21, 0.41] | 0.68 | 7/12 |
| H2 | spatiotemporal − spatial (pooled over segments) | +0.05 | [−0.10, 0.23] | 0.52 | 5/12 |
| H3 | DiD (late − early)ₛₚₐₜᵢₒₜₑₘₚ − (late − early)ₛₚₐₜᵢₐₗ | +0.02 | [−0.31, 0.39] | 0.68 | 6/12 |

All Holm-adjusted p-values are 1.0. The RMSE contrasts (`contrasts_primary_rmse.md`) lead to the same
conclusions.

| Hypothesis | Verdict |
|---|---|
| H1 — early and late segments differ | **Not supported** |
| H2 — spatiotemporal beats spatial-only | **Not supported** (point estimates slightly favour spatial-only) |
| H3 — the early/late effect depends on representation | **Not supported** |

Using the CNN as the spatiotemporal model (`contrasts_cnn.md`) gives the same verdicts. All contrasts
lie within ±0.05, and every CI includes 0.

![Contrasts](../results/figures/07_contrasts.png)

### 5.3 Per-participant results

Errors vary far more *between participants* (per-participant MAE 0.8–3.5) than between conditions
(Fig. 6). With spatiotemporal features, the late segment had a lower error than the early segment in
10 of 12 participants. The gains are small, though, and subject_04 got much worse (+1.15), so the
effect is not significant (p = 0.18). Participants whose average RPE is far from the cohort mean
(subjects 03, 09 and 10) have the largest errors under every model, including the mean baseline.

![Paired per participant](../results/figures/06_paired_participants.png)
![Predicted vs reported](../results/figures/08_pred_vs_true.png)

**Representative failure cases** (`failure_cases_participant_offset.md`,
`failure_cases_worst_predictions.md`, Fig. 12). A participant's mean signed error is almost a linear
function of their mean reported RPE (r = −0.93, slope −1.13). The models over-estimate participants who
rate low (S03, S02, S08: +1.3 to +2.1) and under-estimate those who rate high (S05, S10, S09: −1.0 to
−2.3). The largest single errors come from these participants' extreme sets. A slope near −1 is
what any near-constant predictor produces, so this plot shows that the models barely move from the mean;
it is not independent evidence about the cause.

![Failure cases: participant offset](../results/figures/12_failure_participant_offset.png)

**Temporal-model learning curves** (`cnn_learning_curves.csv`, Fig. 11). The curves are computed
inside the training participants of each fold, so no test data is involved. Training MAE falls from
1.85 to about 0.6 over 150 epochs, while validation MAE is lowest in the first epochs (≈ 1.57) and then
rises to 2.3–2.8. The selection rule cannot choose fewer than 5 epochs, and it chose that minimum in most
folds. The CNN overfits almost immediately, which is the risk named in the proposal (§09).

![CNN learning curves](../results/figures/11_cnn_learning_curves.png)

### 5.4 Quality and sensitivity analysis

We re-ran the full 2 × 2 design with the same model selection under 9 setups
(`sensitivity_conditions.md`, `sensitivity_contrasts.md`, Fig. 9): the primary setup; early/late as
quarters or halves; master camera only; sub camera only; no smoothing; no size normalisation; the final
cut-off repetition counted; and all 137 sets. MAE stays between 1.74 and 1.94, never meaningfully below
the mean baseline (1.82).

* **H1 (spatiotemporal).** Late − early is slightly negative in 8 of 9 setups (−0.01 to −0.16) but +0.04
  when the final repetition is counted, so there is no stable advantage for late segments.
* **H2.** The pooled spatiotemporal − spatial difference is within ±0.05 in 8 setups. With the final
  repetition counted, spatiotemporal is worse by 0.13 [0.03, 0.23].
* **H3.** The DiD CI excludes 0 only without size normalisation (−0.16), and the sign is not stable
  across variants.
* **Camera.** The single cameras do not perform worse than the fused stream (MAE 1.74–1.86), so
  tracking quality is not the limiting factor.

![Sensitivity](../results/figures/09_sensitivity.png)

### 5.5 Exploratory analyses (not part of the confirmatory test)

**(a) Movement changes from early to late repetitions** (`exploratory_early_late_kinematics.md`,
Fig. 10). We compared participant means of the late and early segments:

| Kinematic feature | Early | Late | Paired dz | Participants increasing | Holm p |
|---|---|---|---|---|---|
| ascent / descent time ratio | 0.97 | 1.08 | +2.39 | 12/12 | 0.010 |
| hip range of motion (°) | 79.0 | 82.6 | +1.09 | 11/12 | 0.028 |
| peak ascent velocity (leg lengths/s) | 0.69 | 0.64 | −1.06 | 3/12 | 0.12 |
| trunk inclination range (°) | 28.5 | 32.0 | +0.97 | 10/12 | 0.12 |
| peak knee extension velocity (°/s) | 129.6 | 120.9 | −0.94 | 3/12 | 0.20 |

The first repetitions are also when the flywheel spins up, which inflates the first row. We therefore
repeated the comparison without the first two repetitions (`exploratory_startup_check.md`, uncorrected
p ≤ 0.001): ascent time +0.13 s (12/12 participants), peak ascent velocity −0.06 leg lengths/s (lower in
12/12), hip range of motion +4.2° (12/12) and ascent/descent ratio +0.06 (11/12). This is consistent with
fatigue but does not prove it.

**(b) Within-participant correlates of RPE** (`exploratory_within_participant_correlations.md`).
Across sets, higher RPE goes with more forward trunk inclination during the descent (phases 2–4 of
the time-normalised repetition; ρ ≈ 0.5, positive in 12/12 participants) and with lower peak ascent and knee-extension velocity (ρ ≈ −0.4 to
−0.5, negative in 10/12). The skeleton therefore carries an *ordinal* exertion signal within a person.

**(c) Participant-baseline normalisation.** Here each participant's features are expressed relative to
their own first included set. This uses unlabelled movement only, so LOSO stays leakage-free, but it
departs from the proposal's representations. It also turns each participant's first set into an all-zero
vector, which reveals the set's position, so part of the gain may come from that. The MAEs become 1.69 / 1.75 (spatial, early/late) and
1.61 / 1.58 (spatiotemporal, early/late), with within-participant ρ of 0.50–0.61. That is better than
the mean baseline, but still worse than the set-index reference. The spatiotemporal − spatial contrast
favours spatiotemporal (−0.12, CI [−0.41, 0.11]) without reaching significance.

![Early-late kinematics](../results/figures/10_early_late_kinematics.png)

## 6. Discussion

**Why are the hypotheses not supported?** Three findings fit together:

1. **RPE level is largely participant-specific.** The SD of participant means is 1.19 Borg points, and
   one participant rated set 1 at 11 while another rated it at 15. A model that sees *how* someone
   squats cannot know *where on the scale* they habitually rate. Under LOSO, that offset becomes error.
   Every skeleton model was pulled towards the mean prediction: inner CV mostly chose maximally
   regularised Ridge, and the CNN stopped after about 5 epochs. Per participant, the mean signed
   error tracks the participant's RPE level with r = −0.93 (§5.3).
2. **Within a person, the skeleton is informative.** There is a positive within-participant ranking
   (ρ 0.25–0.43, rising to 0.5–0.6 with baseline normalisation), and the fatigue kinematics are
   consistent across participants. The signal exists, but it is relative to the individual.
3. **The protocol position dominates.** The set number alone (MAE 1.37) beats every skeleton model.
   Movement features could partly stand in for "how far into the session" a set is, but in this
   cohort the set index is the cleaner proxy.

**Early vs late.** Late-set movement differs strongly from early-set movement (dz 1.7–1.9 without the start-up repetitions). Even so,
estimating the *set's* RPE from the late third was not meaningfully better than from the early third.
A plausible reading is that within-set fatigue varies less
across sets than between-participant style, so it adds little transferable information.

**Spatial vs spatiotemporal.** With 133 sets from 12 people, temporal features did not help. The
proposal anticipated this risk (overfitting on a small cohort), and the honest outcome is a negative
result. This agrees with the proposal's stated preference for simple regularised models when temporal
models overfit.

**Implications.** Participant-independent, absolute RPE estimation from partial-set skeletons is not
feasible on this cohort with the representations tested. Personal calibration is the more promising
direction, for example a few labelled sets per person or a baseline-relative representation as in
§5.5c. This should be tested as a pre-registered follow-up, not concluded from the exploratory result.

## 7. Limitations

* **Small, homogeneous cohort.** 12 young, healthy, resistance-trained men. The CIs are wide (±0.3–0.4
  Borg points), so effects below about 0.3 points cannot be ruled out. No population claims are made.
* **Shared set-level label.** RPE is self-reported once per set. Early and late segments share the same
  target, so this is an estimate of the set's reported exertion from partial-set movement, not a
  per-repetition fatigue measure.
* **Set-index confound.** RPE rises with set number. A model could in principle learn set order from
  movement drift instead of exertion. The set-index reference makes this visible, but it is not
  removed.
* **Segmentation.** Repetitions are detected by a heuristic on pelvis height. The final
  repetition is missed in 81 of 133 sets (§4.1), and 4 truncated sets were excluded (the sensitivity run includes
  them).
* **Deviation from the proposal.** A recording-coverage criterion (≥ 50%) was added after the audit.
  The baseline-normalised representation is exploratory only.
* **Comparison with [2]** has not been verified in detail (see §8).

## 8. Responsible use and data compliance

* PERSIST is a restricted dataset for legitimate scientific use. It is not redistributed: `data/` is
  git-ignored, and only aggregate results and figures are published.
* The primary analysis uses only skeleton streams and RPE/timing metadata. During the first inspection the
  anthropometric files and the flywheel log (which contains a person's name) were also unpacked and
  partly viewed, then deleted. The later exploratory fatigue analysis (`scripts/s08_fatigue_model.py`,
  `results/tables/fatigue_model.md`) re-extracts only `flywheel/kmeter.json` and reads only the per-repetition
  power and speed values; names and other personal fields are never read into the analysis or displayed.
* Participants are referred to only by dataset IDs. No re-identification was attempted.
* RPE is a subjective rating, not a medical measure. These results do not establish clinical validity
  or real-world readiness.
* **Still open for the team:** (i) record the date and reference of the approved PERSIST access request
  in this section; (ii) read [2] in full to check its cohort, split and any early/late analysis
  before claiming that the 2 × 2 comparison is new.

## 9. Reproducibility

`./run_all.sh` reproduces everything from `data/raw/PERSIST.zip` (≈ 30–40 min on a laptop CPU). All
choices are in `src/rpe/config.py`. Each stage writes `results/run_info_<stage>.json` with the seed
(42), thresholds and software versions (Python 3.9, numpy 1.26.4, pandas 2.3.3, scikit-learn 1.6.1,
scipy 1.13.1, torch 2.8.0). `results/predictions.csv` stores every out-of-fold prediction with its fold
and selected model. Seven unit tests cover segmentation, early/late non-overlap, frame-order
(in)variance, rotation invariance, leakage-free LOSO and contrast arithmetic.

## 10. Responsibilities and AI assistance

The analysis code, figures and the first version of this report were written with an AI assistant,
working from the team's proposal and dataset. The table lists the area each member
is responsible for under proposal §08. It does not claim that the member wrote the listed files.

| Member | Area of responsibility | Files in that area |
|---|---|---|
| Temurbek Muxammadiyev (230148), lead | Research design, evaluation, statistics, integration | `evaluation.py`, `scripts/s03`–`s05` |
| Temurbek Maksudov (210721) | Features, models, model selection | `features.py`, `models.py`, `dataset.py`, `scripts/s02`, `s06` |
| Muhammad Ayubkhon Sharipkhonov (230217) | Data audit, loading, preprocessing, segmentation | `data.py`, `preprocess.py`, `segmentation.py`, `scripts/s00`–`s01` |

## References

[1] J. A. Albert, A. Herdick, C. M. Brahms, U. Granacher, B. Arnrich. "PERSIST: A Multimodal Dataset
for the Prediction of Perceived Exertion during Resistance Training." *Data*, 8(1), 9, 2023.
https://doi.org/10.3390/data8010009

[2] J. A. Albert, B. Arnrich. "A computer vision approach to continuously monitor fatigue during
resistance training." *Biomedical Signal Processing and Control*, 89, 105701, 2024.
https://doi.org/10.1016/j.bspc.2023.105701

[3] G. A. V. Borg. "Psychophysical bases of perceived exertion." *Medicine & Science in Sports &
Exercise*, 14(5), 377–381, 1982.

Dataset: Albert et al., PERSIST, Zenodo, 2022. https://doi.org/10.5281/zenodo.7437230 (restricted access).
