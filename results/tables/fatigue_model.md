# Exploratory: predicting mechanical fatigue (flywheel power loss) from the skeleton

Sets with both flywheel and skeleton repetitions: **126** from **12** people. Power loss = 1 − mean of the 3 repetitions before the last / best of repetitions 3–5 (concentric power; the last, braking repetition and the spin-up repetitions 1–2 are excluded). Intervals: 95 % bootstrap over people. Exploratory, not pre-registered.

## A. Camera velocity loss vs flywheel power loss

| | value | 95 % CI |
|---|---|---|
| flywheel power loss, mean (SD) | 18.1 % (22.5) | |
| camera velocity loss, mean (SD) | 6.4 % (7.8) | |
| Pearson r, all sets | 0.47 | 0.17 to 0.64 |
| Spearman r within person (mean) | 0.29 | 0.17 to 0.43 |

## B. Predicting flywheel power loss (leave one subject out)

| model | MAE, % points | Δ vs mean, 95 % CI | Spearman r |
|---|---|---|---|
| Guess the training mean | 15.6 | — | -0.48 |
| Camera velocity loss only (linear) | 14.0 | -1.5 (-3.9 to +0.6) | 0.40 |
| Ridge on 24 skeleton change features | 11.6 | -4.0 (-7.4 to -0.8) | 0.58 |
| Ridge, features + camera velocity loss | 11.4 | -4.1 (-7.6 to -1.3) | 0.59 |

## C. Detecting a fatigued set (flywheel power loss ≥ 20 %)

Fatigued sets: 70 of 126.

| score | AUC | 95 % CI |
|---|---|---|
| camera velocity loss | 0.73 | 0.62 to 0.82 |
| LOSO ridge prediction | 0.80 | |

- camera threshold 10 %: sensitivity 0.43, specificity 0.84
- camera threshold 15 %: sensitivity 0.20, specificity 0.95
- camera threshold 20 %: sensitivity 0.07, specificity 1.00
- camera threshold 25 %: sensitivity 0.01, specificity 1.00

## D. Accumulated fatigue across sets

Set power and camera ascent speed (repetitions 3+) relative to the same person's first set.

- flywheel power vs first set: mean +4.0 % (SD 36.9)
- camera speed vs first set: mean -5.4 % (SD 10.9)
- Spearman r within person: 0.62 (95 % CI 0.50 to 0.79)

## E. Mechanical fatigue and the Borg rating

- within person, Spearman r (flywheel power loss, Borg): 0.27
- within person, Spearman r (set number, Borg): 0.88
- within person, Spearman r (camera velocity loss, Borg): 0.07

