# Skeleton-Based Estimation of Perceived Exertion During Resistance Training: Early vs Late Repetitions and Spatial vs Spatiotemporal Representations

<div class="authors">
<div><b>Temurbek Muxammadiyev</b><br>School of Engineering,<br>BS in Computer Science<br>Central Asian University<br>ID: 230148<br><i>Evaluation and statistics</i></div>
<div><b>Temurbek Maksudov</b><br>School of Engineering,<br>BS in Computer Science<br>Central Asian University<br>ID: 210721<br><i>Features and models</i></div>
<div><b>Muhammadayubkhon Sharipkhonov</b><br>School of Engineering,<br>BS in Computer Science<br>Central Asian University<br>ID: 230217<br><i>Data, segmentation and demo</i></div>
</div>

<!-- COLUMNS -->

<div class="abstract" markdown="1">
***Abstract*—We asked whether markerless 3D skeleton motion, recorded during repeated flywheel squats, can estimate the set-level Borg Rating of Perceived Exertion (RPE), and whether accuracy depends on (a) using the early or the late repetitions of a set and (b) using a spatial-only or a spatiotemporal representation. On the PERSIST dataset (12 participants, 133 quality-checked sets, fused Azure Kinect joints) we ran a leave-one-subject-out (LOSO) 2 × 2 experiment with model selection inside the training participants and a participant-level bootstrap for uncertainty. All four conditions reached a mean absolute error (MAE) of 1.83–1.91 Borg points, against 1.82 for a baseline that predicts the training mean and 1.37 for a non-vision reference that uses only the set number. None of the three hypotheses was supported: every contrast is at most 0.05 points, with 95 % confidence intervals that include zero, and a 1D-CNN and eight alternative setups gave the same picture. The movement itself does change within a set: ascent time rises in 12 of 12 participants once the flywheel start-up is excluded, and in an exploratory analysis the skeleton predicts mechanical fatigue, measured as flywheel power loss, better than the mean (MAE 11.4 vs 15.6 percentage points). The bottleneck for RPE is the between-person difference in rating level, which skeleton motion does not reveal.**
</div>

<p class="index"><b><i>Index Terms</i>—skeleton-based motion analysis, rating of perceived exertion, resistance training, Azure Kinect, leave-one-subject-out evaluation, fatigue</b></p>

## I. Introduction

### A. Background

Perceived exertion is a person's internal response to exercise, and it rises over repeated training sets. Coaches use the Borg 6–20 scale [3] and its session form [13] to regulate training load, but the scale requires asking the athlete after every set. A camera that estimates exertion from movement would remove that step and could run on a phone.

### B. Problem Context and Technical Motivation

The **vision input** is a sequence of 3D body joints (32 joints, 30 Hz) from two Azure Kinect cameras. The **output** is the RPE of the set, one number on the 6–20 scale. A set contains about twelve repetitions, but it carries only one rating, so a model must decide which part of the movement to look at and whether the order of the frames matters.

### C. Related Work

**PERSIST** [1] contains 12 shareable participants who performed 12 sets of 12 flywheel squats, with synchronised two-camera Azure Kinect skeletons, IMU and ECG, and a Borg rating after every set. **Albert and Arnrich** [2] predict RPE and power from these skeletons with handcrafted kinematics and deep feature maps; theirs is the closest prior work, and our study re-uses its sensor setting. **Borg** [3] defines the psychophysical scale; RPE is subjective and given once per set, so it is not a per-repetition fatigue label. In velocity-based training, the loss of concentric velocity within a set is an objective index of neuromuscular fatigue [11]; we use this idea for the flywheel analysis in Section III-E. Spatiotemporal graph networks [12] are the standard way to model joint sequences when large labelled corpora exist; with 133 labelled sets we use compact per-repetition features and a small 1D-CNN instead. For the live demonstration we use MediaPipe Pose [4], based on BlazePose [14]. Table I compares these sources with our approach.

<div class="tcap">TABLE I<br>COMPARATIVE ANALYSIS OF RELATED WORK</div>
<table>
<tr><th>Source</th><th>Strength</th><th>Limitation for our question</th><th>Our approach</th></tr>
<tr><td>PERSIST [1]</td><td>Skeletons + RPE per set</td><td>Dataset only, no protocol</td><td>LOSO 2 × 2 design</td></tr>
<tr><td>Albert &amp; Arnrich [2]</td><td>RPE from Kinect skeletons</td><td>No early/late or temporal contrast</td><td>Segment × representation</td></tr>
<tr><td>Borg [3], Foster [13]</td><td>Validated scale</td><td>One subjective label per set</td><td>Set-level target</td></tr>
<tr><td>Velocity loss [11]</td><td>Objective fatigue index</td><td>Needs a velocity sensor</td><td>Camera velocity loss</td></tr>
<tr><td>ST-GCN [12]</td><td>Learns joint dynamics</td><td>Needs large labelled data</td><td>Per-rep features, 1D-CNN</td></tr>
</table>

### D. Problem Statement

Skeleton-based RPE estimation alone is not our contribution, because [2] already does it. The **gap** is that prior work does not show *where in the set* the informative movement lies, or whether *temporal modelling* changes that, under participant-independent evaluation. We therefore evaluate one specific change: the segment of the set (early vs late repetitions) crossed with the representation (spatial-only vs spatiotemporal).

### E. Research Question and Hypotheses

<blockquote><b>RQ.</b> How much does set-level RPE estimation from skeletal movement differ between early- and late-set repetitions, and how does this difference depend on spatial-only versus spatiotemporal representations under leave-one-subject-out evaluation?</blockquote>

- **H1.** The error differs between the early and late segments.
- **H2.** Spatiotemporal features reduce the error relative to spatial-only features.
- **H3.** The early/late difference depends on the representation (interaction).

The primary metric is the LOSO MAE. Before running any model we fixed a practical threshold of 0.5 Borg points, half the resolution of the scale.

### F. Baselines and Scope

(i) The **mean baseline** predicts the training participants' mean RPE. Every LOSO regressor must beat it, because RPE varies more between people than across sets. (ii) The **set-index reference** fits RPE as a linear function of the set number (1–12). It uses no vision input and shows how much the protocol position alone explains. (iii) Within the 2 × 2 design, the **spatial-only** representation is the baseline for the proposed spatiotemporal change. All models use identical folds, inputs and selection procedures. Out of scope are clinical use, other exercises and per-repetition labels.

## II. Methods

### A. Dataset

We used PERSIST from Zenodo record 7437230 under restricted scientific-use access. We extracted only the fused 3D skeleton per set, the per-camera streams, the RPE ratings, the set time annotations and, for Section III-E only, the per-repetition flywheel power values. The audit found 137 sets with skeletons: 11 participants × 12 sets, plus one participant with 5 sets (Table II). The fused stream has 32 joints at 30 Hz with no missing values.

In 4 sets the skeleton recording covers less than half of the annotated set; these are the only sets with fewer than 6 detected repetitions. **Inclusion:** at least 6 repetitions and at least 50 % coverage, which leaves **133 sets from 12 participants**. A sensitivity run keeps all 137 sets.

<div class="tcap">TABLE II<br>DATA AFTER THE AUDIT</div>
<table>
<tr><th>Quantity</th><th>Value</th></tr>
<tr><td>Participants / sets with skeletons</td><td>12 / 137</td></tr>
<tr><td>Sets in the primary analysis</td><td>133 (4 truncated sets excluded)</td></tr>
<tr><td>Joints, frame rate, cameras</td><td>32, 30 Hz, 2 Azure Kinects (fused)</td></tr>
<tr><td>RPE range / total SD</td><td>11–20 / 2.17</td></tr>
<tr><td>Mean within-person SD / SD of person means</td><td>1.92 / 1.19</td></tr>
</table>

The last row explains much of what follows: each person rates at a clearly different level.

### B. Preprocessing and Canonical Body Frame

The fused joints are smoothed with a Savitzky–Golay filter [5] (window 9 frames = 0.3 s, order 3). Each set is then transformed to a **canonical body frame**: the up axis is the principal direction of pelvis motion, the lateral axis runs from the left to the right hip, and joints are expressed relative to the pelvis and divided by leg length. Features therefore do not depend on camera placement or body size; a unit test checks invariance to random rotations and translations.

### C. Repetition Segmentation and Early/Late Split

Repetitions are detected on the canonical pelvis height (Algorithm 1, Fig. 1). The early segment is the first third of the repetitions and the late segment the last third, with no overlap (2–5 repetitions each, mean 3.9).

<div class="alg"><div class="algh"><b>Algorithm 1</b> Repetition detection and early/late split</div>
<b>Require:</b> pelvis height <i>h</i>[1..<i>T</i>], frame rate <i>f</i> = 30, fraction <i>q</i> = 1/3<br>
<b>Ensure:</b> early and late repetition lists
<ol>
<li><i>r</i> ← P<sub>95</sub>(<i>h</i>) − P<sub>5</sub>(<i>h</i>) ▷ robust range</li>
<li><i>B</i> ← local minima of <i>h</i> with prominence ≥ 0.4<i>r</i>, at least 0.8<i>f</i> frames apart</li>
<li><i>E</i> ← (1, <i>B</i>, <i>T</i>); between neighbours of <i>E</i> take the highest frame as a standing point</li>
<li>repetition <i>i</i> = (standing<sub><i>i</i></sub>, bottom<sub><i>i</i></sub>, standing<sub><i>i</i>+1</sub>)</li>
<li><b>if</b> <i>n</i> &lt; 6 or coverage &lt; 0.5 <b>then return</b> excluded</li>
<li><i>k</i> ← clip(round(<i>nq</i>), 1, ⌊<i>n</i>/2⌋)</li>
<li><b>return</b> early = reps[1..<i>k</i>], late = reps[<i>n</i>−<i>k</i>+1..<i>n</i>]</li>
</ol></div>

<figure><img src="../results/figures/02_segmentation_example.png"><figcaption>Fig. 1. Repetition detection on pelvis height for one set; the first and last thirds of the repetitions form the early and late segments.</figcaption></figure>

### D. Representations

**Spatial-only (290 features).** For the frames of the segment, distribution statistics (mean, SD, 5th/50th/95th percentile) of 14 joints' normalised coordinates and of 16 posture signals: knee, hip and ankle angles; trunk inclination; head flexion; lateral lean; stance width; knee-to-ankle width ratio (a valgus proxy); pelvis-over-ankle offsets; and left–right asymmetries. These features ignore frame order, which a unit test confirms.

**Spatiotemporal (132 features).** Per-repetition kinematics aggregated over the segment as mean, coefficient of variation and slope: duration, descent and ascent time and their ratio; depth; knee, hip and trunk range of motion; peak and mean vertical velocity; peak angular velocities, peak acceleration, jerk and time to peak velocity. Phase-normalised mean trajectories (7 signals × 10 phases), inter-repetition variability and cadence are added.

**RepCNN.** A secondary temporal model encodes each repetition, resampled to 50 points × 10 channels, with three 1D convolutions (16–32–32 channels, batch normalisation, ReLU), mean-pools over the repetitions of the segment and regresses RPE through a small head with dropout 0.3. It is a 3-seed ensemble trained with AdamW (learning rate 2·10<sup>−3</sup>, weight decay 10<sup>−2</sup>) in PyTorch [7].

### E. Models and Fair Selection

Each pipeline applies median imputation, a variance filter and standardisation, followed by one of three regressor families from scikit-learn [6] (Table III).

<div class="tcap">TABLE III<br>MODEL FAMILIES AND SEARCH GRIDS</div>
<table>
<tr><th>Family</th><th>Grid</th></tr>
<tr><td>Ridge</td><td>α ∈ 11 values, 10<sup>−1</sup> … 10<sup>4</sup> (log-spaced)</td></tr>
<tr><td>Random Forest</td><td>300 trees; depth {4, ∞}; min leaf {3, 8}</td></tr>
<tr><td>Gradient Boosting</td><td>200 trees; depth {2, 3}; learning rate {0.03, 0.1}</td></tr>
<tr><td>RepCNN</td><td>epochs chosen on 20 % of training people</td></tr>
</table>

In **each outer LOSO fold**, the family and hyper-parameters are chosen by 5-fold GroupKFold over the 11 training participants and refitted on them (Algorithm 2). The procedure is identical in all four conditions, so no condition receives more tuning than another.

### F. Evaluation Protocol

The splits are LOSO with 12 folds that are identical for every condition; all sets of one person are always in the same fold, and there are no random set-level splits. The primary metric is the pooled mean absolute error

<div class="eq">MAE = (1/<i>N</i>) Σ<sub><i>i</i></sub> | ŷ<sub><i>i</i></sub> − <i>y</i><sub><i>i</i></sub> | ,<span>(1)</span></div>

with RMSE and Spearman ρ (pooled and within participant) as secondary metrics. 95 % confidence intervals come from a cluster bootstrap over participants [8] with 5,000 resamples, and paired contrasts are computed on the same resample. We also run participant-level Wilcoxon signed-rank tests [9] with Holm correction [10] over the 7 contrasts.

**Decision rule.** A hypothesis is supported only if the CI excludes 0 *and* the Wilcoxon p < 0.05; a difference below 0.5 points is not practically meaningful.

<div class="alg"><div class="algh"><b>Algorithm 2</b> LOSO evaluation with in-fold selection</div>
<b>Require:</b> sets <i>X</i>, labels <i>y</i>, participant ids <i>g</i>, condition <i>c</i><br>
<b>Ensure:</b> out-of-fold predictions and bootstrap CIs
<ol>
<li><b>for</b> each participant <i>p</i> <b>do</b> ▷ 12 outer folds</li>
<li>&nbsp;&nbsp;train ← {<i>g</i> ≠ <i>p</i>}, test ← {<i>g</i> = <i>p</i>}</li>
<li>&nbsp;&nbsp;select family and grid point by GroupKFold(5) on train only</li>
<li>&nbsp;&nbsp;refit on train; ŷ[test] ← model(<i>X</i>[test])</li>
<li><b>end for</b></li>
<li><b>for</b> <i>b</i> = 1..5000 <b>do</b> resample participants with replacement; compute MAE and paired Δ</li>
<li><b>return</b> MAE, 2.5/97.5 percentiles, Wilcoxon p (Holm)</li>
</ol></div>

### G. Experimental Environment and Reproducibility

All experiments ran on one laptop (Apple M4 Pro, 14 cores, 48 GiB RAM) with Python 3.9, scikit-learn 1.6.1 and PyTorch 2.8. `./run_all.sh` reproduces every table and figure from the dataset archive in about 30–40 minutes on the CPU. All settings live in `src/rpe/config.py` (seed 42, 5,000 bootstrap resamples, 0.5-point threshold, segmentation constants), and each stage writes `run_info_*.json` with software versions. Twenty unit tests cover segmentation, early/late non-overlap, frame-order (in)variance, rotation invariance, leakage-free LOSO and the web app.

## III. Results

### A. Main Comparison with the Baselines

<div class="tcap">TABLE IV<br>OUT-OF-FOLD ERRORS (LOSO, <i>n</i> = 133 SETS, BORG POINTS)</div>
<table>
<tr><th>Condition</th><th>MAE [95 % CI]</th><th>RMSE</th><th>ρ within</th></tr>
<tr><td>early / spatial-only</td><td>1.86 [1.53, 2.20]</td><td>2.32</td><td>0.25</td></tr>
<tr><td>late / spatial-only</td><td>1.83 [1.52, 2.11]</td><td>2.20</td><td>0.39</td></tr>
<tr><td>early / spatiotemporal</td><td>1.91 [1.57, 2.25]</td><td>2.34</td><td>0.33</td></tr>
<tr><td>late / spatiotemporal</td><td>1.89 [1.50, 2.34]</td><td>2.38</td><td>0.43</td></tr>
<tr><td><i>early / 1D-CNN</i></td><td>1.82 [1.44, 2.21]</td><td>2.26</td><td>0.22</td></tr>
<tr><td><i>late / 1D-CNN</i></td><td>1.83 [1.50, 2.14]</td><td>2.23</td><td>0.30</td></tr>
<tr><td><b>mean baseline</b></td><td>1.82 [1.52, 2.13]</td><td>2.22</td><td>—</td></tr>
<tr><td><b>set-index reference</b> (no vision)</td><td>1.37</td><td>1.72</td><td>0.88</td></tr>
</table>
<p class="tnote">ρ within = mean within-participant Spearman correlation.</p>

<figure><img src="../results/figures/05_condition_mae.png"><figcaption>Fig. 2. MAE per condition with participant-bootstrap 95 % CIs; the dashed line marks the mean baseline (1.82).</figcaption></figure>

None of the skeleton conditions beats the mean baseline (Table IV, Fig. 2). The selected models were mostly Ridge regressions with maximal regularisation (α up to 10<sup>4</sup>), which means that inner cross-validation preferred near-constant predictions.

### B. Hypothesis Tests

<div class="tcap">TABLE V<br>PAIRED CONTRASTS (NEGATIVE = FIRST TERM BETTER)</div>
<table>
<tr><th></th><th>Contrast (Δ MAE)</th><th>Estimate [95 % CI]</th><th>p</th></tr>
<tr><td>H1</td><td>late − early, spatial</td><td>−0.03 [−0.20, 0.14]</td><td>0.97</td></tr>
<tr><td>H1</td><td>late − early, spatiotemporal</td><td>−0.02 [−0.22, 0.26]</td><td>0.18</td></tr>
<tr><td>H2</td><td>spatiotemporal − spatial</td><td>+0.05 [−0.10, 0.23]</td><td>0.52</td></tr>
<tr><td>H3</td><td>difference-in-differences</td><td>+0.02 [−0.31, 0.39]</td><td>0.68</td></tr>
</table>
<p class="tnote">p = Wilcoxon, unadjusted; all Holm-adjusted p = 1.0.</p>

**H1, H2 and H3 are not supported** (Table V). Using the CNN as the spatiotemporal model gives the same verdicts.

### C. Failure Case

<figure><img src="../results/figures/12_failure_participant_offset.png"><figcaption>Fig. 3. Failure case: each participant's mean signed error against their mean reported RPE (r = −0.93).</figcaption></figure>

Per-participant MAE ranges from 0.8 to 3.5, far more than the variation between conditions. The models over-estimate people who rate low (+1.3 to +2.1) and under-estimate people who rate high (−1.0 to −2.3). A slope near −1 is what a near-constant predictor produces (Fig. 3): the models barely move from the mean, because nothing in *how* a person squats reveals *where on the scale* that person habitually rates. The CNN shows the same pattern from another angle: its training error falls from 1.85 to 0.6, while its validation error is lowest after about 5 epochs and then rises.

### D. Robustness

We re-ran the full 2 × 2 design under 9 setups: the primary setup; early/late defined as quarters or as halves; master camera only or sub camera only; no smoothing; no size normalisation; the cut-off final repetition counted; and all 137 sets. MAE stays within 1.74–1.94 and never clearly below the mean baseline, and no contrast is stable in sign across setups. Single cameras do as well as the fused stream, so tracking quality is not the bottleneck.

### E. Exploratory: the Movement Does Show Fatigue

These analyses were not pre-registered.

**Movement changes within a set.** After excluding the two flywheel spin-up repetitions, the late segment differs from the early one: ascent time is longer by 0.13 s (12/12 participants, d<sub>z</sub> = 1.8), peak ascent velocity is lower (12/12, d<sub>z</sub> = −1.7) and hip range of motion is larger by 4.2° (12/12). Within a person, higher RPE goes with more forward trunk inclination (ρ ≈ 0.5) and slower ascent (ρ ≈ −0.4).

<figure><img src="../results/figures/10_early_late_kinematics.png"><figcaption>Fig. 4. Paired effect size (late − early segment, participant means) per kinematic feature; orange = Holm p &lt; .05. This figure still includes the start-up repetitions; the numbers in the text exclude them.</figcaption></figure>

**Mechanical fatigue from the skeleton.** PERSIST also logs the concentric power <i>P</i><sub><i>j</i></sub> of every repetition <i>j</i> on the flywheel. We define within-set power loss as

<div class="eq">L = 100 · (1 − mean(<i>P</i><sub><i>n</i>−3</sub>, <i>P</i><sub><i>n</i>−2</sub>, <i>P</i><sub><i>n</i>−1</sub>) / max(<i>P</i><sub>3</sub>, <i>P</i><sub>4</sub>, <i>P</i><sub>5</sub>)) .<span>(2)</span></div>

The final repetition <i>n</i> is excluded because it is the braking repetition (median 65 % of peak power, against about 80 % for its neighbours); this exclusion was decided after inspecting the power profile. Across 126 sets from 12 people, under LOSO:

- Ridge on 24 skeleton change features predicts power loss with an MAE of **11.4 points, against 15.6 for the mean** (Δ −4.1, 95 % CI [−7.6, −1.3]).
- It detects sets with ≥ 20 % power loss with an AUC of 0.80.
- Across sets, the camera's ascent speed relative to set 1 tracks flywheel power relative to set 1 within a person (ρ = 0.62, CI [0.50, 0.79]).
- Mechanical fatigue relates only weakly to the Borg rating within a person (ρ = 0.27), whereas the set number relates strongly (ρ = 0.88).

<figure><img src="../results/figures/fatigue_camera_vs_flywheel.png" style="width:82%;margin:0 auto"><figcaption>Fig. 5. Within-set fatigue: camera pelvis-velocity loss against flywheel concentric-power loss (126 sets; colour = person).</figcaption></figure>

## IV. Discussion

### A. Interpretation

Three findings fit together. **(1) RPE level is person-specific.** The SD of participant means is 1.19 points, and under LOSO that offset becomes error; every model was pulled to the mean. **(2) Within a person, the skeleton is informative.** Within-person ρ is 0.25–0.43, the fatigue kinematics are consistent across people, and the skeleton predicts objective power loss. **(3) The protocol position dominates RPE.** The set number alone beats every vision model, and ratings follow "how far into the session" more than mechanical fatigue does.

So the camera sees fatigue, but RPE is mostly not a function of the fatigue the camera sees. This explains why neither the segment (H1) nor temporal modelling (H2, H3) mattered. The answer to the research question is: **no measurable difference under participant-independent evaluation**.

### B. How We Would Improve It

1. Personal calibration: a few labelled sets per person, or features relative to the person's first set. In an exploratory run, baseline normalisation lowered MAE to 1.58–1.75, but it partly leaks the set position.
2. Objective fatigue targets such as power or velocity loss [11] instead of RPE.
3. A larger and more diverse cohort, which would also make graph models [12] trainable.

### C. Ethics and Limitations

**Data.** PERSIST is used under its restricted scientific-use terms and is not redistributed: `data/` and every per-set label or prediction file are git-ignored, and only aggregates are published. The flywheel log contains personal fields; we read only the power values and never display names. Participants appear only as dataset IDs, and no attempt is made to re-identify them. RPE is subjective and not a medical measure; the demo is not a medical device.

**Limitations.** *Cohort:* 12 young, trained men; the CIs are ±0.3–0.4 points, so effects smaller than about 0.3 cannot be excluded. *Label:* RPE is one label per set, shared by the early and late segments. *Set-order confound:* RPE rises with the set number, and movement drift could stand in for set order. *Segmentation:* the final repetition is missed in 81 of 133 sets because the recording ends before the participant stands up; a sensitivity run counts it. *Deviations from the proposal:* the coverage criterion was added after the audit, and the 0.5-point threshold was fixed before the baseline pilot rather than after it. *Exploratory analyses:* all of Section III-E is exploratory, and the flywheel label rule was chosen after inspecting the data.

### D. Demonstration

The demo is a web app (`webapp/`). It runs the trained models on a live phone or laptop camera through MediaPipe Pose [4], [14], counts repetitions, and shows the estimate, tempo, form checks and between-set fatigue. Because the models are trained on Kinect joints, the app maps MediaPipe landmarks to the same canonical frame; its estimates stay near the training mean, as the results predict.

## V. Conclusion

We tested whether the segment of a set and the representation of skeleton motion change how well set-level RPE can be estimated for a new person. Under a strict LOSO protocol with in-fold model selection, none of the four conditions, nor a 1D-CNN, beat a mean baseline, and no contrast came close to the 0.5-point threshold. The failure is explained by person-specific rating levels, not by tracking quality. The skeleton does capture within-person fatigue, including objective flywheel power loss, which points to personal calibration and objective fatigue targets as the next step.

## Code Availability

The source code, figures and tables are available at <a href="{{REPO}}">{{REPO}}</a>. The dataset is not included; see the README for access.

## Contributions and AI Assistance

<table>
<tr><th>Member</th><th>Contribution</th></tr>
<tr><td>Temurbek Muxammadiyev (230148), lead</td><td>Research question and hypotheses; evaluation design (LOSO, cluster bootstrap, paired contrasts, decision rule); statistics and verdicts (<code>evaluation.py</code>, <code>s03</code>–<code>s05</code>).</td></tr>
<tr><td>Temurbek Maksudov (210721)</td><td>Spatial and spatiotemporal features, model zoo and per-fold selection, 1D-CNN, exploratory kinematics (<code>features.py</code>, <code>models.py</code>, <code>dataset.py</code>, <code>s02</code>, <code>s06</code>).</td></tr>
<tr><td>Muhammadayubkhon Sharipkhonov (230217)</td><td>Data access and audit, loading, alignment, canonical frame, segmentation, flywheel fatigue analysis, web demo (<code>data.py</code>, <code>preprocess.py</code>, <code>segmentation.py</code>, <code>s00</code>–<code>s01</code>, <code>s08</code>, <code>webapp/</code>).</td></tr>
</table>

**AI assistance.** An AI assistant helped draft parts of the code, the figures and this paper from the team's proposal. The team defined the question, checked the outputs and is responsible for the content. **Reused resources:** the PERSIST data [1]; scikit-learn [6], PyTorch [7], SciPy, MediaPipe Pose [4] and three.js.

## References

<div class="refs" markdown="1">

[1] J. A. Albert, A. Herdick, C. M. Brahms, U. Granacher, and B. Arnrich, "PERSIST: A multimodal dataset for the prediction of perceived exertion during resistance training," *Data*, vol. 8, no. 1, Art. no. 9, 2023, doi: 10.3390/data8010009. Dataset: Zenodo, doi: 10.5281/zenodo.7437230.

[2] J. A. Albert and B. Arnrich, "A computer vision approach to continuously monitor fatigue during resistance training," *Biomed. Signal Process. Control*, vol. 89, Art. no. 105701, 2024, doi: 10.1016/j.bspc.2023.105701.

[3] G. A. V. Borg, "Psychophysical bases of perceived exertion," *Med. Sci. Sports Exerc.*, vol. 14, no. 5, pp. 377–381, 1982.

[4] C. Lugaresi et al., "MediaPipe: A framework for building perception pipelines," arXiv:1906.08172, 2019.

[5] A. Savitzky and M. J. E. Golay, "Smoothing and differentiation of data by simplified least squares procedures," *Anal. Chem.*, vol. 36, no. 8, pp. 1627–1639, 1964.

[6] F. Pedregosa et al., "Scikit-learn: Machine learning in Python," *J. Mach. Learn. Res.*, vol. 12, pp. 2825–2830, 2011.

[7] A. Paszke et al., "PyTorch: An imperative style, high-performance deep learning library," in *Advances in Neural Information Processing Systems*, vol. 32, 2019, pp. 8024–8035.

[8] B. Efron and R. J. Tibshirani, *An Introduction to the Bootstrap*. New York, NY, USA: Chapman & Hall, 1993.

[9] F. Wilcoxon, "Individual comparisons by ranking methods," *Biometrics Bull.*, vol. 1, no. 6, pp. 80–83, 1945.

[10] S. Holm, "A simple sequentially rejective multiple test procedure," *Scand. J. Statist.*, vol. 6, no. 2, pp. 65–70, 1979.

[11] L. Sánchez-Medina and J. J. González-Badillo, "Velocity loss as an indicator of neuromuscular fatigue during resistance training," *Med. Sci. Sports Exerc.*, vol. 43, no. 9, pp. 1725–1734, 2011.

[12] S. Yan, Y. Xiong, and D. Lin, "Spatial temporal graph convolutional networks for skeleton-based action recognition," in *Proc. AAAI Conf. Artif. Intell.*, 2018, pp. 7444–7452.

[13] C. Foster et al., "A new approach to monitoring exercise training," *J. Strength Cond. Res.*, vol. 15, no. 1, pp. 109–115, 2001.

[14] V. Bazarevsky, I. Grishchenko, K. Raveendran, T. Zhu, F. Zhang, and M. Grundmann, "BlazePose: On-device real-time body pose tracking," arXiv:2006.10204, 2020.

</div>
