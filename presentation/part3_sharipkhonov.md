# Part 3 — Muhammad Ayubkhon Sharipkhonov: what we found, the app, and the conclusion

Slides 12–17 + live web app demo · about 5.5 minutes · ~520 words of speech (+ demo).
Текст можно читать почти дословно, но лучше своими словами. Жирным — то, что обязательно сказать.

---

## Slide 12 — Hypotheses (0:45)

Here are our three hypotheses. Take the first row: late minus early is **−0.02 points, with an interval
from −0.15 to 0.09.**

All differences are far below our 0.5-point threshold, and all intervals include zero. So **none of the
three hypotheses is supported.**

But "not supported" does not mean "no effect". With twelve people, we cannot rule out small effects.

## Slide 13 — Movement did change within a set (1:00)

The movement itself did change, though. Comparing the last repetitions with the earlier ones, in
**all 12 of 12 people**: standing up took **0.13 seconds longer**, the peak upward speed dropped, and
the hip moved through a larger range.

We excluded the first two repetitions, because the flywheel is still spinning up. Our first version
overstated the effect because of this, and we re-ran it.

This fits fatigue, but it is exploratory; it does not prove fatigue.

## Slide 14 — Why the models failed (1:00)

So why can the models not use this? Because **people use the rating scale differently.** For the same
first set, one person says 11, another says 15.

Within one person, the models order the sets somewhat correctly, with rank correlations of 0.25 to
0.43. But they **cannot guess the person's level on the scale**, and that level difference is most of
the error.

As an exploratory check, comparing each set with the person's own first set lowered the error to
1.58–1.75. But this also reveals which set is first, so part of that gain may come from set position.
This is our interpretation, not something we proved.

## Slide 15 — Robustness and limitations (1:00)

We checked nine other analysis setups: thirds, quarters and halves; each camera alone; no smoothing; no
size scaling; the last repetition counted; all 137 sets. **Errors stayed between 1.74 and 1.94**, and no
difference reached 0.5 points.

The main weakness is clear: **only twelve people.** And we do not claim novelty in predicting exertion
from skeletons; Albert and Arnrich did that first.

## Live demo — Tahoe Gym web app (1:30)

*(Сайт открыт заранее в Chrome, демо-профиль выключен, звук включён.)*

Our results point to one practical idea: **calibrate the model to each person.** So we built a small web
app to show the pipeline working on new input.

*(Нажать «ДЕМО-ПОДХОД».)* The browser tracks the body with MediaPipe. Here a synthetic person does ten
squats that slow down towards the end. The app counts the repetitions and checks depth and speed live.
**The video never leaves the device.**

*(Появляется результат.)* At the end, our own pipeline and our four models analyse the set. Then the user
gives their own Borg rating, and after three rated sets the app learns that person's offset. That is
exactly the calibration idea from our results.

To be clear: **this demonstrates the pipeline; it does not validate the models.**

*(Если нет времени — пропустить демо целиком, слайды от этого не зависят.)*

## Slide 16 — Conclusion (0:45)

Three points to take away.

One: **skeleton movement alone did not estimate a new person's rating better than the average.**

Two: early versus late, and posture versus movement, made **no meaningful difference.**

Three: the next step is **per-person calibration** with a few labelled sets, more participants, and
complete recordings.

It is a negative result, but a carefully tested one.

## Slide 17 — Team and authorship (0:30)

Temurbek Muxammadiyev worked on the evaluation and statistics, Temurbek Maksudov on the features and
models, and I on the data and preprocessing.

The code and the report were written with an AI assistant from our proposal and the dataset.
Each of us studied our part and can explain it. The data are restricted-access and not redistributed.

**Thank you. We are happy to take your questions.**

---

## Если спросят (коротко)

- **What is an error of 1.8 in practice?** On average the estimate is 1.8 Borg points off on a 6–20 scale.
- **Why 0.5 points?** Fixed in the config before the main runs as the smallest meaningful difference.
- **Does the app prove calibration works?** No. It shows the idea; testing it needs new data from real users.

## Свой код

- `src/rpe/evaluation.py`, `scripts/s06_exploratory.py`, `scripts/s05_sensitivity.py`
- `webapp/` (сайт), `results/tables/hypothesis_verdicts.md`, `contrasts_primary.md`
