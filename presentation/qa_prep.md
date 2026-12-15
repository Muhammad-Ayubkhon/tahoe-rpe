# Likely questions and short answers

Answer the question in one or two sentences, then stop. If you do not know: "We did not test that."

## Method

**Why leave-one-subject-out, not a random split?**
Sets of the same person are similar. A random split puts them in training and test, and the model learns
to recognise the person. LOSO tests on a person the model has never seen — the realistic use case.
*(Muxammadiyev)*

**Why is the mean baseline so hard to beat?**
Ratings differ between people more than within a person. A model that does not know the person's level
does best by predicting near the average. *(Muxammadiyev)*

**What is MAE of 1.8 in practice?**
On average the estimate is 1.8 Borg points off, on a 6–20 scale. *(Muxammadiyev)*

**Why 0.5 points as the threshold?**
Fixed in the config before the main runs as the smallest difference we would call meaningful on the
Borg scale. *(Muxammadiyev)*

**Why not a deep model like ST-GCN?**
With 133 labelled sets from 12 people a large network would overfit. We ran a small 1D CNN as a
secondary model; it gave the same result (1.82–1.83). *(Maksudov)*

**How did you choose hyperparameters without leakage?**
Inside each LOSO fold, GroupKFold over the 11 training people only. The test person is never used.
*(Maksudov)*

**What is the difference between spatial and spatiotemporal?**
Spatial features ignore frame order (a unit test shuffles frames). Spatiotemporal ones keep order:
speed, timing, trends across repetitions. *(Maksudov)*

## Data

**Why only the fused skeleton? What about the two cameras?**
Fused is the primary input. Each camera alone was a sensitivity setup and gave the same conclusion.
*(Sharipkhonov)*

**Why were 4 sets excluded?**
Less than half of the set was recorded, so there were not enough repetitions for early and late
thirds. Including all 137 sets with a time-based split did not change the conclusion. *(Sharipkhonov)*

**What about the missed final repetition?**
The recording often ends before the person stands up (81 of 133 sets). A version that counts it gave the
same conclusion. *(Sharipkhonov)*

**Do you have permission to use the data?**
Answer truthfully with the current status of the PERSIST access request. Data are not in the repository.

## Results

**So is the project a failure?**
No: the question was answered. Under honest evaluation, skeletons alone do not give a new person's
rating, and we showed why (rating level differs between people). That is useful for anyone building
such a system. *(Muxammadiyev)*

**Set number gives 1.37 — why not use it?**
It is not computer vision and only works inside this fixed protocol. We report it as a reference to show
that ratings rise through the session. *(Muxammadiyev)*

**Is the fatigue finding real?**
Consistent in 12 of 12 people after removing the flywheel start-up repetitions, but exploratory and
not a test of RPE prediction. *(Maksudov)*

**How would you improve it?**
Calibrate per person with a few labelled sets, more participants, full recordings, possibly add heart
rate or IMU. *(any)*

## Authorship

**Who wrote the code?**
"The code and report were written with an AI assistant from our proposal and the dataset.
Each of us is responsible for one part and can explain it." Then the person responsible answers the
technical detail. Do not claim more than that.

**Is this novel?**
We make no novelty claim. Albert and Arnrich (2024) already predict exertion from skeletons; we have
not checked whether they report this exact early/late comparison.
