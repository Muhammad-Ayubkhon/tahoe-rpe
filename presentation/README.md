# Presentation plan — Team Tahoe

**Current split: three consecutive parts, one per speaker** (full spoken text in each file):

| Part | Slides | Speaker | Time | File |
|---|---|---|---|---|
| 1. Question and data | 1–5 | Muxammadiyev | ~5:00 | `part1_muxammadiyev.md` |
| 2. Method, demo, main result | 6–11 | Maksudov | ~5:30 | `part2_maksudov.md` |
| 3. Findings, web app demo, conclusion | 12–17 + app | Sharipkhonov | ~5:30 | `part3_sharipkhonov.md` |

The interleaved plan below (older `speaker_*.md` files) is kept for reference.

Slides: shared separately by the team.
Target length: about 15 minutes plus questions. Every speaker has their own script in this folder.

| # | Slide | Speaker | Time |
|---|---|---|---|
| 1 | Cover | Muxammadiyev | 0:30 |
| 2 | Research question, H1–H3 | Muxammadiyev | 1:00 |
| 3 | Data: PERSIST | Sharipkhonov | 1:00 |
| 4 | Pipeline | Sharipkhonov | 1:00 |
| 5 | Repetition detection (early/late thirds) | Sharipkhonov | 1:00 |
| 6 | 2 × 2 design: spatial vs spatiotemporal | Maksudov | 1:00 |
| 7 | Evaluation: LOSO, inner CV, bootstrap | Muxammadiyev | 1:15 |
| 8 | Demo: command and steps | Maksudov | 0:45 (+0:30 if run live) |
| 9 | Demo: skeleton animation | Maksudov | 0:30 |
| 10 | Demo: output | Maksudov | 0:45 |
| 11 | Main result chart | Muxammadiyev | 1:15 |
| 12 | Hypothesis table | Muxammadiyev | 0:45 |
| 13 | Movement changed within a set | Maksudov | 1:00 |
| 14 | Why the models failed | Maksudov | 1:00 |
| 15 | Robustness and limitations | Sharipkhonov | 1:00 |
| 16 | Conclusion | Muxammadiyev | 0:45 |
| 17 | Team, AI assistance, questions | Muxammadiyev | 0:30 |

Files:

- `speaker_muxammadiyev.md` — slides 1, 2, 7, 11, 12, 16, 17
- `speaker_sharipkhonov.md` — slides 3, 4, 5, 15
- `speaker_maksudov.md` — slides 6, 8, 9, 10, 13, 14
- `qa_prep.md` — likely questions from the lecturer, with short answers
- `demo_checklist.md` — how to run the live demo safely

## The one message everyone must be able to say

> Under participant-independent evaluation, skeleton features did not estimate a new person's Borg
> rating better than guessing the average (MAE ≈ 1.8–1.9 vs 1.82). Early vs late and spatial vs
> spatiotemporal made no meaningful difference. Movement does change within a set, but people use
> the rating scale at different levels, and movement does not show that level.

## Before tomorrow

1. Share the slides with the lecturer and open them once in a browser; check that slide 9's animation plays.
2. Confirm that PERSIST access was granted. If it was not, tell the lecturer before showing results.
3. Check the course rules on AI assistance. The slides and report state it openly; do not contradict that.
4. Rehearse once with a timer. Each person reads only their own file.
5. Each person opens their own source files once (listed at the end of each script) so they can answer code questions.
