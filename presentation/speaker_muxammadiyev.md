# Script — Temurbek Muxammadiyev (team lead; evaluation and statistics)

Slides 1, 2, 7, 11, 12, 16, 17. About 6 minutes.
Говорить своими словами; текст ниже — опора, не читать дословно.

## Slide 1 — Cover (0:30)

"Good morning. We are Team Tahoe: Temurbek Maksudov, Muhammad Ayubkhon Sharipkhonov and me, Temurbek
Muxammadiyev. Our question: can 3D skeleton movement during squats estimate how hard a set felt to the
person? Short answer: not for a new person. The talk explains why."

## Slide 2 — Research question (1:00)

- After each set of 12 squats people rate effort on the Borg scale, 6 to 20.
- Albert and Arnrich (2024) already predict exertion from skeletons, so prediction itself is not new.
- Our question is *where* in the set the useful movement is, and whether keeping time order helps.
- Three hypotheses from our proposal: H1 early vs late differ; H2 spatiotemporal beats spatial;
  H3 the early/late difference depends on the representation.

Hand over: "Muhammad Ayubkhon will show the data."

## Slide 7 — Evaluation (1:15)

- **Leave one subject out:** 12 folds; train on 11 people, test on the 12th.
  "With a random split, sets of the same person are in training and test, and the model just
  recognises the person. That inflates results."
- **Inner validation:** model type and hyperparameters chosen only on training people (GroupKFold).
- **Bootstrap by person:** 5,000 resamples of participants, because sets of one person are not independent.
- **0.5 Borg points:** smallest meaningful difference, fixed in the config before the main runs.
- Tests: paired Wilcoxon with Holm correction; difference-in-differences for H3.

Hand over: "Temurbek Maksudov will run the demo."

## Slide 11 — Main result (1:15)

- Point at the dashed line: always guessing the average gives 1.82 points of error.
- All four conditions: 1.83–1.91. Both neural networks: 1.82–1.83. All sit on the line.
- The grey dot (1.37) is **not** a skeleton model: only the set number. Ratings rise through the
  session, so set number already helps. Keep it in mind for the "why" slide.

## Slide 12 — Hypotheses (0:45)

- Read one row: late minus early is −0.02 points, interval −0.15 to 0.09.
- All differences far below 0.5, all intervals include zero → none supported.
- "Not supported is not proof of no effect: with 12 people, small effects cannot be ruled out."

Hand over: "But the movement itself did change — Temurbek Maksudov."

## Slide 16 — Conclusion (0:45)

1. Skeletons alone did not estimate a new person's rating better than the average.
2. Segment and representation made no meaningful difference.
3. Next: per-person calibration with a few labelled sets, more participants, complete recordings.

"It is a negative result, but a carefully tested one."

## Slide 17 — Team and authorship (0:30)

- Name each member's area.
- Say plainly: "The code and the report were written with an AI assistant from our proposal and
  the dataset. Each of us studied and can explain our part."
- Data are restricted-access and not redistributed. "Thank you. Questions?"

## Know your code

- `src/rpe/evaluation.py` — LOSO split, metrics, cluster bootstrap, Wilcoxon + Holm, DiD
- `scripts/s04_main_experiment.py` — runs the 2 × 2 and the CNN
- `results/tables/contrasts_primary.md`, `hypothesis_verdicts.md`, `condition_metrics.md`
