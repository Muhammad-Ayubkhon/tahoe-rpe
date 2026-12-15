# Team Tahoe (P29): 8-minute defence script

**Slot:** Thursday 17 December 2026, 12:15–12:30, room A-309 (Tashkent time).
**Format (course guide):** 8 minutes for the poster and demo, then 7 minutes of questions. We present the
**poster PDF** (`Tahoe_P29_Poster_A1.pdf`); no slide deck is needed. The demo must be open before 12:15.

| Time | Guide item | Speaker | Poster area |
|---|---|---|---|
| 0:00–1:00 | Problem, why it matters, research question | Temurbek Muxammadiyev | header, box 1 |
| 1:00–2:00 | Prior work and choice of baseline | Temurbek Muxammadiyev | box 2, box 3 |
| 2:00–4:00 | Method, key design choices, implementation | Temurbek Maksudov | boxes 4–5, Fig. 1 |
| 4:00–5:00 | Results compared with the baseline | Temurbek Maksudov | box 6, Tables 1–2 |
| 5:00–6:00 | Failure case and limitations | Muhammadayubkhon Sharipkhonov | box 7, footer |
| 6:00–8:00 | Demo on an example input, explanation of the output | Muhammadayubkhon Sharipkhonov | box 9, live app |

About 130 spoken words per minute. Each part below fits its time when read at a calm pace.

---

## 0:00–2:00: Temurbek Muxammadiyev

**(Problem, 1 min)**
Good afternoon. We are Team Tahoe: Temurbek Maksudov, Muhammadayubkhon Sharipkhonov and I, Temurbek Muxammadiyev.

In strength training, coaches control the load with the Borg scale of perceived exertion, from 6 to 20. The athlete has to say a number after every set. We wanted to know if a camera can replace that question: look at how a person squats and tell how hard the set felt.

The input is a 3D skeleton: 32 joints at 30 frames per second. The output is one number, the rating of the set.

Our research question is in the blue box. Does the estimate depend on which repetitions we look at, the first third of the set or the last third? And does that depend on whether we use only body posture, or posture plus motion over time? That gives three hypotheses, H1 to H3.

**(Prior work and baseline, 1 min)**
We use PERSIST, a public research dataset: 12 people, 12 sets of 12 flywheel squats each, two Azure Kinect cameras, and a rating after every set. Albert and Arnrich already showed that ratings can be estimated from these skeletons. What they did not test is where in the set the information is, and whether temporal modelling helps, when the model is tested on people it has never seen.

We compare against two baselines. The first predicts the average rating of the training people: any useful model must beat it. The second uses only the set number, no camera at all, to show how much the position in the session explains. After quality checks we have 133 sets from 12 people. Each person rates at their own level, which turns out to matter. Temurbek Maksudov will explain the method.

## 2:00–5:00: Temurbek Maksudov

**(Method, 2 min)**
The pipeline is on the left of the poster. First we smooth the 3D joints. Then we rotate every skeleton into a body-centred frame, scaled by leg length. This way the features do not depend on where the camera stands or how tall the person is; a unit test checks this with random rotations.

Next we detect the repetitions from the height of the pelvis, Figure 1. Each valley is the bottom of a squat. The first third of the repetitions is the early segment, the last third is the late segment.

For each segment we build two representations. Spatial-only: 290 statistics of joint positions and angles, which ignore the order of frames. Spatiotemporal: 132 features per repetition, such as ascent time, speed, depth and their trends, plus a small 1D convolutional network on the repetitions.

The test setup is the most important design choice. We use leave-one-subject-out: train on 11 people, test on the 12th, 12 times. All sets of one person are always on the same side. The model and its settings are chosen inside the training people only. Confidence intervals come from resampling people, not sets. A hypothesis counts only if the interval excludes zero and the paired test is significant.

**(Results vs baseline, 1 min)**
Box 6 shows the results. All four skeleton conditions have a mean absolute error between 1.83 and 1.91 Borg points. The mean baseline has 1.82. So no condition beats the baseline. The set number alone reaches 1.37. The differences between early and late, and between spatial and spatiotemporal, are at most 0.05 points, and every confidence interval includes zero. H1, H2 and H3 are not supported. The same is true for the neural network and for nine alternative setups. Muhammadayubkhon will show why.

## 5:00–8:00: Muhammadayubkhon Sharipkhonov

**(Failure case and limitations, 1 min)**
Figure 3 is our failure case. Each point is one person: their average rating against the model's average error. It is almost a straight line. People who rate low are over-estimated by up to 2 points; people who rate high are under-estimated. The models stay near the average, because how someone squats does not tell you where on the scale they usually rate.

The camera does see fatigue, box 8. In the last repetitions, ascent time is longer in all 12 people. Using the flywheel's power log, the skeleton predicts the real loss of power better than the average, with an error of 11.4 against 15.6 points. But that mechanical fatigue relates only weakly to the rating. Limitations: 12 young trained men, one label per set, and ratings rise with set order. The fatigue analysis is exploratory.

**(Demo, 2 min)**
Now the demo. This is our web app; it uses MediaPipe Pose on a normal camera and runs the same pipeline.

*[Press DEMO SET, or squat in front of the laptop camera.]*

The app tracks the skeleton, counts the repetitions and sends the set to the model. Here is the output: 10 repetitions, and a model estimate of 15.6. The four bars are the four conditions of our experiment: early or late, posture or motion. They are almost the same, exactly as in our results. The estimate is close to the training average; the app says so. After three sets with your own rating, it calibrates to your personal level, which is what our failure analysis suggests.

Below are form checks: depth, knee angle, torso, and velocity loss.

*[Save, run a second and third set.]*

This panel compares today's sets: lifting speed drops from set 1 to set 3 and ascent time grows. This is the fatigue signal the camera can see.

To conclude: absolute exertion for a new person cannot be predicted from skeleton motion on this data, but fatigue within a person can be seen, and personal calibration is the next step. Thank you. We are happy to take questions.

---

## Demo checklist (before 12:15)

1. Laptop charged; `./start.command` (or `.venv/bin/python webapp/server.py 8000`) running; browser open at `http://localhost:8000`, language set to **English**.
2. Poster PDF open full-screen in a second window.
3. Clear the demo history first, so that set 1 is today's first set.
4. Backup: the demo video (link in the email) and the static site, if deployed.
5. If the camera fails, use **DEMO SET** (a synthetic person, no camera needed).

## Questions each member should be ready for (7 minutes)

| Question | Who answers | Key points |
|---|---|---|
| Why leave-one-subject-out and not a random split? | Muxammadiyev | Sets of one person are correlated; a random split leaks the person's rating level. |
| Why is the mean baseline fair? | Muxammadiyev | Same folds, same training people; it is the minimum a regressor must beat. |
| Why a participant bootstrap? | Muxammadiyev | The unit of independence is the person, not the set. |
| What exactly are the spatial and spatiotemporal features? | Maksudov | Spatial: frame-order-invariant statistics; spatiotemporal: per-repetition kinematics + trends + CNN. |
| Why did the CNN not help? | Maksudov | 133 sets; it overfits after about 5 epochs (learning curves). |
| How are repetitions detected, and what fails? | Sharipkhonov | Pelvis-height valleys; the final rep is missed in 81 of 133 sets; sensitivity run counts it. |
| Is the dataset shared in your repository? | Sharipkhonov | No: `data/` and per-set files are git-ignored; restricted access; only aggregates. |
| How would you improve it? | anyone | Personal calibration, objective fatigue targets, more people. |
| What did you personally do? | each | Their own row in paper §9 and their own email. |
| Did you use AI? | anyone | Yes, an AI assistant for code and drafts; disclosed in the paper and on the poster; we checked everything. |
