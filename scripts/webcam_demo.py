"""Live webcam demo: record a set of squats, then estimate its Borg RPE with the project models.

    .venv/bin/python scripts/webcam_demo.py                 # default camera
    .venv/bin/python scripts/webcam_demo.py --rpe 13        # compare with your own rating
    .venv/bin/python scripts/webcam_demo.py --video squats.mp4

Keys in the window:  SPACE = start / stop a set,  C = next camera,  Q or ESC = quit.
Stand side-on to the camera, whole body in view, 2–3 m away. Do 6–12 full squats per set.

This demonstrates the pipeline on new input; it does NOT validate the models (see src/rpe/live.py):
single-camera MediaPipe 3D instead of two Azure Kinects, ordinary instead of flywheel squats, and
models that predict close to the training average for unseen people.
"""
import _bootstrap  # noqa: F401
import argparse
import time

import cv2
import mediapipe as mp
import numpy as np

from rpe import config
from rpe.live import count_reps, mediapipe_to_kinect, predict_recording, resample, train_models

GREEN, RED, WHITE, BLUE, ORANGE = (90, 200, 90), (60, 60, 230), (245, 245, 245), (214, 120, 42), (52, 104, 235)


def put(img, text, y, color=WHITE, scale=0.8):
    cv2.putText(img, text, (20, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(img, text, (20, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def landmarks_array(res, w, h):
    lm = res.pose_landmarks.landmark
    # image landmarks keep the pelvis moving up and down (world landmarks are hip-centred)
    xyz = np.array([[p.x * w, p.y * h, p.z * w] for p in lm])
    vis = np.array([p.visibility for p in lm])
    return xyz, vis


def analyse(times, lms, viss, models, own_rpe):
    if len(lms) < 2 * config.FPS:
        return [f"Too little recorded: {len(lms)} frames with a person detected.",
                "Make sure the skeleton is drawn on you, then record 6-12 squats."], None
    pos, conf = mediapipe_to_kinect(np.array(lms), np.array(viss))
    pos, conf = resample(np.array(times), pos, conf, config.FPS)
    try:
        df, info = predict_recording(pos, conf, models, config.FPS)
    except Exception as e:  # noqa: BLE001 — show any failure on screen instead of crashing
        return [f"Could not analyse this set: {e}"], None
    print(f"\n{info['n_reps']} squats in {info['seconds']:.1f} s")
    print(df.round(2).to_string(index=False))
    lines = [f"{info['n_reps']} squats in {info['seconds']:.0f} s"]
    if info["n_reps"] < config.MIN_REPS_PRIMARY:
        lines.append(f"(training sets had at least {config.MIN_REPS_PRIMARY} squats)")
    for r in df.itertuples():
        lines.append(f"{r.segment:5s} / {r.representation:14s}  RPE {r.predicted_rpe:5.1f}")
    lines.append(f"average of training sets: {models['train_mean']:.1f}")
    if own_rpe is not None:
        lines.append(f"your own rating: {own_rpe:g}   mean error: {np.mean(np.abs(df.predicted_rpe - own_rpe)):.1f}")
    return lines, info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--camera", type=int, default=0)
    ap.add_argument("--video", help="analyse a video file instead of the webcam")
    ap.add_argument("--rpe", type=float, help="your own Borg rating (6-20) for the set, to compare")
    ap.add_argument("--fast", action="store_true", help="ridge-only model selection (quicker first run)")
    a = ap.parse_args()

    print("Loading models trained on the 12 PERSIST participants (first run trains them, ~10 s)...")
    models = train_models(fast=a.fast)
    cam = a.camera
    cap = cv2.VideoCapture(a.video if a.video else cam)
    if not cap.isOpened():
        raise SystemExit("Cannot open the camera. On macOS allow camera access for Terminal / VS Code "
                         "in System Settings > Privacy & Security > Camera, then restart it.")
    if not a.video:   # more pixels -> better hands and feet
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    # model_complexity=2 is the heavy pose model: slower, but tracks wrists, ankles and feet better
    pose = mp.solutions.pose.Pose(model_complexity=2, smooth_landmarks=True,
                                  min_detection_confidence=0.6, min_tracking_confidence=0.6)
    draw, spec = mp.solutions.drawing_utils, mp.solutions.pose.POSE_CONNECTIONS
    recording = bool(a.video)
    times, lms, viss = [], [], []
    result_lines, live_reps, frame_no, failed_reads = [], 0, 0, 0
    t0 = time.time()

    while True:
        ok, frame = cap.read()
        if not ok and not a.video and failed_reads < 100:   # macOS cameras need a moment to start
            failed_reads += 1
            time.sleep(0.05)
            continue
        if not ok:
            if a.video and lms:
                result_lines, _ = analyse(times, lms, viss, models, a.rpe)
            else:
                print("camera stopped sending frames")
            break
        failed_reads = 0
        h, w = frame.shape[:2]
        res = pose.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        if res.pose_landmarks:
            draw.draw_landmarks(frame, res.pose_landmarks, spec)
            if recording:
                xyz, vis = landmarks_array(res, w, h)
                t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000 if a.video else time.time()
                times.append(t)
                lms.append(xyz)
                viss.append(vis)
        frame_no += 1
        if recording and frame_no % 15 == 0 and len(lms) > 60:
            pos, conf = mediapipe_to_kinect(np.array(lms), np.array(viss))
            pos, conf = resample(np.array(times), pos, conf, config.FPS)
            live_reps = count_reps(pos, conf)

        view = frame if a.video else cv2.flip(frame, 1)
        if recording:
            put(view, f"RECORDING  {times[-1] - times[0] if len(times) > 1 else 0:4.0f} s   squats: {live_reps}", 40, RED)
            put(view, "SPACE = stop and estimate RPE", 80)
        else:
            put(view, f"SPACE = start a set   C = next camera (now {cam})   Q = quit", 40, GREEN)
            if not res.pose_landmarks:
                put(view, "No person detected: step back, whole body in view", 80, ORANGE)
        for i, line in enumerate(result_lines):
            put(view, line, 130 + 36 * i, BLUE if i else WHITE, 0.75)
        cv2.imshow("Team Tahoe - squat RPE demo", view)

        key = cv2.waitKey(1) & 0xFF
        if key in (ord("q"), 27):
            print("quit by key")
            break
        if key == ord("c") and not a.video and not recording:   # switch camera (e.g. Mac vs iPhone)
            cap.release()
            for step in range(1, 4):
                cam = (cam + 1) % 3
                cap = cv2.VideoCapture(cam)
                if cap.isOpened():
                    break
            failed_reads = 0
            print("switched to camera", cam)
            continue
        if key == ord(" ") and not a.video:
            if not recording:
                times, lms, viss, live_reps, result_lines = [], [], [], 0, []
                recording = True
                print(f"set started (camera {cam})")
            else:
                recording = False
                print(f"set stopped: {len(lms)} frames with a person detected")
                result_lines, _ = analyse(times, lms, viss, models, a.rpe)
                print("\n".join(result_lines))

    if a.video and result_lines:
        print("\n".join(result_lines))
    cap.release()
    cv2.destroyAllWindows()
    print(f"done after {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
