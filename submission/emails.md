# Submission emails: one per student (course guide)

Each student sends **their own** email to **i.atadjanov@centralasian.uz**. The attachments can be the same for
everyone. The guide asks for the personal contribution "in your own words": the drafts below are a starting
point, so each person should reread and rephrase their own part before sending.

**Attach to every email:**
- `Tahoe_P29_Paper.pdf` (research paper)
- `Tahoe_P29_Poster_A1.pdf` (A1 poster, single page)

**Links in every email** (replace the placeholders):
- GitHub repository: `https://github.com/Muhammad-Ayubkhon/tahoe-rpe`
- Demo video: `https://drive.google.com/file/d/1i1XxvGAvWyA_plNAMO2j_EeQ5i6kwGpk/view?usp=drivesdk` (Google Drive, anyone with the link can view)
- Slides: presentation/Tahoe_P29_Presentation.pptx in the repository and in the Drive folder.

---

## 1. Muhammadayubkhon Sharipkhonov

**Subject:** CV Final Exam – CS1-23 – 230217 – Muhammadayubkhon Sharipkhonov

Dear Dr Atadjanov,

Please find attached the research paper and the A1 poster of our final project, P29 "Tahoe: Skeleton-Based Estimation of Perceived Exertion During Resistance Training" (team: Temurbek Muxammadiyev 230148, Temurbek Maksudov 210721, Muhammadayubkhon Sharipkhonov 230217).

- GitHub repository: https://github.com/Muhammad-Ayubkhon/tahoe-rpe
- Demo video: https://drive.google.com/file/d/1i1XxvGAvWyA_plNAMO2j_EeQ5i6kwGpk/view?usp=drivesdk

**My contribution.** I was responsible for the data side of the project:

- **Data audit and loading.** I obtained the restricted PERSIST data and wrote the audit (`src/rpe/data.py`, `scripts/s00`–`s01`). The audit found that 4 sets have skeleton recordings covering less than half of the set; this led to our ≥ 50 % coverage rule, which leaves 133 sets.
- **Preprocessing and segmentation.** I worked on the canonical body frame and on repetition detection from pelvis height (`preprocess.py`, `segmentation.py`), which define the early and late segments of our 2 × 2 design.
- **Exploratory fatigue analysis.** I aligned the flywheel power log with the skeleton sets and built a model of mechanical fatigue (`scripts/s08_fatigue_model.py`). Under leave-one-subject-out it predicts power loss with an MAE of 11.4 vs 15.6 points for the mean baseline.
- **Demo.** I built the web app (`webapp/`) that runs our models on a live camera through MediaPipe Pose.

We used an AI assistant for parts of the code and drafts, as stated in the paper.

Kind regards,
Muhammadayubkhon Sharipkhonov (230217), CS1-23

---

## 2. Temurbek Muxammadiyev

**Subject:** CV Final Exam – CS1-23 – 230148 – Temurbek Muxammadiyev

Dear Dr Atadjanov,

Please find attached the research paper and the A1 poster of our final project, P29 "Tahoe: Skeleton-Based Estimation of Perceived Exertion During Resistance Training" (team: Temurbek Muxammadiyev 230148, Temurbek Maksudov 210721, Muhammadayubkhon Sharipkhonov 230217).

- GitHub repository: https://github.com/Muhammad-Ayubkhon/tahoe-rpe
- Demo video: https://drive.google.com/file/d/1i1XxvGAvWyA_plNAMO2j_EeQ5i6kwGpk/view?usp=drivesdk

**My contribution.** As team lead, I defined the research question and the three hypotheses, and designed the evaluation:

- leave-one-subject-out splits that are identical for all conditions;
- model selection inside the training participants only;
- a participant-level bootstrap with paired contrasts and Holm-corrected Wilcoxon tests;
- a decision rule fixed in advance.

I implemented and checked `src/rpe/evaluation.py` and the experiment scripts `s03`–`s05`. These produced our main result: all four conditions have an MAE of 1.83–1.91 Borg points against 1.82 for the mean baseline, and H1–H3 are not supported. I also ran the nine-setup sensitivity analysis.

We used an AI assistant for parts of the code and drafts, as stated in the paper.

Kind regards,
Temurbek Muxammadiyev (230148), CS1-23

---

## 3. Temurbek Maksudov

**Subject:** CV Final Exam – CS1-23 – 210721 – Temurbek Maksudov

Dear Dr Atadjanov,

Please find attached the research paper and the A1 poster of our final project, P29 "Tahoe: Skeleton-Based Estimation of Perceived Exertion During Resistance Training" (team: Temurbek Muxammadiyev 230148, Temurbek Maksudov 210721, Muhammadayubkhon Sharipkhonov 230217).

- GitHub repository: https://github.com/Muhammad-Ayubkhon/tahoe-rpe
- Demo video: https://drive.google.com/file/d/1i1XxvGAvWyA_plNAMO2j_EeQ5i6kwGpk/view?usp=drivesdk

**My contribution.** I worked on the two representations and the models:

- **Representations.** The spatial-only features (290 frame-order-invariant statistics) and the spatiotemporal features (132 per-repetition kinematics with trends), in `src/rpe/features.py` and `dataset.py`.
- **Models.** The candidate models with per-fold model selection, and the 1D-CNN, in `models.py`. The CNN overfits after about 5 epochs, which helps explain why temporal modelling did not improve the result.
- **Exploratory kinematics** (`scripts/s06`). In the late repetitions, ascent time is longer by 0.13 s in all 12 participants.

We used an AI assistant for parts of the code and drafts, as stated in the paper.

Kind regards,
Temurbek Maksudov (210721), CS1-23
