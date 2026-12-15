# Part 1 — Temurbek Muxammadiyev: the question and the data

Slides 1–5 · about 5 minutes · ~510 words of speech.
Текст можно читать почти дословно, но лучше своими словами. Жирным — то, что обязательно сказать.

---

## Slide 1 — Cover (0:30)

Good morning. We are Team Tahoe: Muhammad Ayubkhon Sharipkhonov, Temurbek Maksudov and me, Temurbek
Muxammadiyev.

Our question is simple: **can the 3D movement of a person's skeleton during squats tell us how hard
the set felt to them?** The short answer is: not for a new person. In the next fifteen minutes we will
show how we tested this and why the answer is no.

## Slide 2 — Research question (1:00)

After every set, people rate their effort on the **Borg scale, from 6 to 20**. Six means no effort at
all, twenty means maximal effort.

Predicting this rating from skeletons is not new: Albert and Arnrich did it in 2024. So we did not ask
*whether* it can be predicted. We asked two narrower questions. First, **where in the set** is the
useful movement: in the early repetitions or in the late ones? Second, does it help to **keep the time
order** of the movement, or is the body's posture enough?

From our proposal we tested three hypotheses. H1: early and late repetitions give different accuracy.
H2: features that keep time order beat posture-only features. H3: the early–late difference depends
on which features we use.

## Slide 3 — Data: PERSIST (1:00)

We used the PERSIST dataset by Albert and colleagues, 2023. **Twelve participants, each did twelve sets
of twelve flywheel squats.**

They were recorded by two Azure Kinect depth cameras. We used the fused 3D skeleton: 32 joints at
30 frames per second.

One important detail: there is **one Borg rating per set, not per repetition**. That shaped our whole
design.

We used only the skeletons. Heart rate, inertial sensors and flywheel data were not used.

We kept **133 of 137 sets**: a set needed at least six detected repetitions and at least half of it
recorded. The data are restricted-access, so they are not in our repository.

## Slide 4 — Pipeline (1:00)

Let me walk through the pipeline from left to right.

First, the fused skeleton; short gaps where a joint was lost are filled in.

Second, we smooth the signal with a Savitzky–Golay filter over 0.3 seconds, move everything into a
body-centred frame and **scale it by leg length**. So tall and short people are comparable, and the
camera position does not matter. A unit test rotates the camera to check this.

Third, we find the repetitions as the lowest points of the pelvis.

Fourth, we split the set: **early is the first third of the repetitions, late is the last third.**

Then come the features and the models. Temurbek Maksudov will explain those.

## Slide 5 — Repetition detection (1:00)

Here is one set. Each dip in the pelvis height is one squat. The blue part is the early third, the red
part is the late third.

I want to be open about one problem we found. **The last squat is often not counted**, because the
recording stops before the person stands up again. This happened in **81 of 133 sets**.

We found this ourselves, added a version of the analysis that counts the last squat, and **the
conclusions did not change.**

Now Temurbek Maksudov will show how we turned this movement into features and how we evaluated the
models.

---

## Переход

Последняя фраза: *"Now Temurbek Maksudov will show how we turned this movement into features…"* —
и передать слово.

## Если спросят (коротко, 1–2 предложения)

- **Why only the fused skeleton?** It is the primary input. Each camera alone was tested as a
  sensitivity setup and gave the same conclusion.
- **Why were 4 sets excluded?** Fewer than six detected repetitions or less than half of the set
  recorded. Including all 137 did not change the result.

## Свой код (открыть один раз перед защитой)

- `src/rpe/data.py`, `src/rpe/preprocess.py`, `src/rpe/segmentation.py`
- `results/tables/segments_overview.md`, `alignment_checks.md`
