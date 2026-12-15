# Live demo checklist

The demo needs the extracted dataset in `data/PERSIST/` and the feature cache in `data/cache/`, so it
runs only on the laptop that has them. If anything fails, just use slides 9–10: they show the same output.

## The evening before

```bash
cd tasK_ata
.venv/bin/python -m pytest -q tests                                   # 7 passed
.venv/bin/python scripts/demo_predict.py --subject subject_03 --set 7  # ~13 s
```

Expected output:

```
segment representation  predicted_rpe  reported_rpe  model
  early        spatial          15.35          13.0  Ridge(alpha=1e+04)
   late        spatial          15.24          13.0  Ridge(alpha=1e+04)
  early spatiotemporal          15.71          13.0  Ridge(alpha=1e+04)
   late spatiotemporal          15.41          13.0  Ridge(alpha=3.16e+03)
```

## At the presentation

1. Open a terminal in the project folder before the talk; make the font large.
2. Plug in the charger; turn off sleep (the laptop paused a long run once when the lid closed).
3. Run the command above **without** `--gif` (the animation takes longer; slide 9 already shows it).
4. Other sets: any `--subject subject_01 … subject_12` and `--set 1 … 12`, except the 4 excluded sets.
   Stick to the rehearsed one unless asked.

Do not show `results/predictions.csv` or the manifest on screen: they hold per-set ratings from the
restricted dataset.

## Optional: live webcam squats

```bash
.venv/bin/python scripts/webcam_demo.py --rpe <your rating after the set>
```

1. First run: macOS asks for camera access for Terminal / VS Code. Allow it, restart the app, run again.
2. Stand side-on, 2–3 m from the camera, whole body in view (feet included).
3. SPACE starts the set, do 6–12 full squats, SPACE stops it. The screen shows the four predictions.
4. Rate the set yourself (6–20) and pass it with `--rpe` to show the error.

What to say: "This shows the whole pipeline working on new input: pose from a normal webcam, our
repetition detection and early/late split, our four models. It is not a test of accuracy: one RGB
camera instead of two depth cameras, ordinary squats instead of flywheel squats, and the models predict
close to the average, as the results showed."

## Optional: Tahoe Gym web app

Double-click `start.command`, or run `.venv/bin/python webapp/server.py` and open http://localhost:8000
in Chrome. Check before the talk that the web app opens and the camera starts. It works offline.

1. Click "Включить камеру" and allow the camera. Check that the "Руки / Ноги / Стопы" chips are gold.
2. Raise both hands above the head. A set starts after the countdown. Do 8–10 squats, then raise the
   hands again to stop.
3. Show the result: the model estimate, your own Borg rating, the skeleton replay of the weakest
   repetition, and the per-repetition tempo.
4. If there is time, show the Progress → calibration experiment panel.

What to say: "The app uses our finding directly. Because people use the Borg scale at different levels,
it learns a personal offset from your own ratings, and the Progress page tests online whether that
offset beats the raw model."
