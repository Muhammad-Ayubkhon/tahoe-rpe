# Part 2 — Temurbek Maksudov: the method, the demo and the main result

Slides 6–11 · about 5.5 minutes · ~480 words of speech.
Текст можно читать почти дословно, но лучше своими словами. Жирным — то, что обязательно сказать.

---

## Slide 6 — The 2 × 2 design (1:00)

Our design has **two segments, early and late, and two kinds of features. That gives four
conditions.**

The first kind is **spatial-only: 290 features**. These are means, spreads and percentiles of joint
positions and angles. If you shuffle the frames, these features do not change. They describe posture.

The second kind is **spatiotemporal: 132 features**. Duration of each repetition, time going down and
coming up, speeds, jerk, the average trajectory of a repetition, and trends across repetitions. These
keep the time order. They describe movement.

Unit tests check both properties. For each condition, the model type is chosen by validation: ridge
regression, random forest or gradient boosting. As a secondary model we also tried a small
one-dimensional neural network.

## Slide 7 — Evaluation (1:15)

How we evaluated matters more than anything else in this project.

We used **leave-one-subject-out**: twelve folds, train on eleven people, test on the twelfth. Why? With a
random split, sets of the same person end up in both training and test, and the model just learns to
recognise the person. That makes results look much better than they are.

Inside each fold, the model type and its settings are chosen **only on the training people**. The test
person is never used for any choice.

For uncertainty we used a **bootstrap over people, 5,000 times**, because the sets of one person are not
independent.

And before the main runs we fixed **0.5 Borg points** as the smallest difference we would call meaningful.

## Slide 8 — Demo: what it does (0:45)

The demo uses exactly the same logic as the evaluation. We hold out participant 3, train the four
models on the other eleven people, and predict set 7 from its early and late repetitions.

*(Если запускаем вживую: см. `demo_checklist.md`, около 13 секунд. Если нет — сразу следующий слайд.)*

## Slide 9 — Demo: animation (0:30)

On the left is the body-centred skeleton seen from the side. On the right is the pelvis height; the
cursor moves with the skeleton. **Blue frames are the early repetitions, orange frames are the late
ones.** These are exactly the inputs of the early and late models.

## Slide 10 — Demo: output (0:45)

The four models predict **15.2 to 15.7. The person reported 13.** So the models are 2 to 3 points too
high.

Why? Validation chose ridge regression with very strong regularisation, so the model predicts close to
the training average, which is about 15.8.

But one set is an example, not evidence. The next slide shows all 133 sets.

## Slide 11 — Main result (1:15)

Look at the dashed line first. If you always guess the average rating, your error is **1.82 points**.

All four skeleton conditions have errors **from 1.83 to 1.91**. The neural networks: 1.82 to 1.83.
**All of them sit on the line.** Skeleton movement did not beat guessing the average for a new person.

The grey dot at 1.37 is **not** a skeleton model. It uses only the set number. Ratings rise during a
session, so the set number already helps. Please keep that in mind; it explains a lot later.

Muhammad Ayubkhon will now go through the hypotheses and explain why the models failed.

---

## Переход

Последняя фраза: *"Muhammad Ayubkhon will now go through the hypotheses…"* — передать слово.

## Если спросят (коротко)

- **Why not a deep model like ST-GCN?** With 133 labelled sets from 12 people a large network would
  overfit. Our small CNN gave the same result, 1.82–1.83.
- **How did you avoid leakage in tuning?** Inside each fold, GroupKFold over the 11 training people
  only. The test person is never used.
- **Why is the average so hard to beat?** People differ more from each other than one person's sets
  differ from each other. Without knowing the person's level, the best guess is near the average.

## Свой код

- `src/rpe/features.py`, `src/rpe/models.py`, `src/rpe/evaluation.py`
- `scripts/demo_predict.py`, `scripts/s04_main_experiment.py`
