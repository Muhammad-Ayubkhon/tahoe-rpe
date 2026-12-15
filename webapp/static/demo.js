// Synthetic (fake) data for demonstrations. Nothing here is a real person's data.
//  * demoSets(): four weeks of plausible training of a fictional person, for a profile marked demo.
//  * squatter(): a synthetic person squatting in front of the "camera", produced as MediaPipe-style
//    landmarks, so a whole set runs through the real counter, server and models without a camera.
import { EXERCISES } from "./exercises.js";
import { clamp, avg } from "./store.js";

function rng(seed) {                       // mulberry32: the same demo data every time
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ demo history
// The fictional person rates about 2 Borg points below what the model predicts. That is the
// between-person offset found in the project, so personal calibration has something to fix.
export function demoSets(seed = 7) {
  const r = rng(seed), noise = (s) => (r() + r() + r() - 1.5) * s * 1.15;
  const sets = [], rated = [];
  const daysAgo = [27, 25, 23, 20, 18, 16, 13, 11, 9, 6, 4, 2];
  let weight = 50, ts0 = Date.now();
  const push = (exercise, ago, minute, f) => {
    const d = new Date(ts0 - ago * 864e5); d.setHours(18, minute, 0, 0);
    const s = { id: d.getTime() + Math.floor(r() * 1000), ts: d.toISOString(), exercise, exLabel: EXERCISES[exercise].label, demo: true, ...f };
    if (s.model != null) {                                  // calibrated as the app would have shown it
      const past = rated.slice(-10);
      s.calibrated = past.length >= 3 ? clamp(s.model + avg(past.map((p) => p.own - p.model)), 6, 20) : null;
      if (s.own != null) rated.push(s);
    } else s.calibrated = null;
    sets.push(s);
  };
  daysAgo.forEach((ago, day) => {
    let minute = 0;
    if (day % 2 === 0) {                                     // warm-up set
      const own = Math.round(clamp(9.5 + noise(0.8), 6, 20));
      push("bodyweight", ago, minute, { plan: "free", weight: 0, reps: 15, seconds: 36, own,
        model: +clamp(14.3 + noise(0.6), 6, 20).toFixed(2), ascent_change: +noise(4).toFixed(1), shallow: 0, badForm: 0, vloss: Math.round(clamp(6 + noise(4), 0, 60)) });
      minute += 4;
    }
    const owns = [];
    for (let k = 0; k < 3; k++) {                            // 3×10 barbell squats
      const effort = 11.6 + (weight - 50) * 0.16 + k * 1.1 + noise(0.7);
      const own = Math.round(clamp(effort, 6, 20));
      const reps = k === 2 && effort > 15.5 ? 9 : 10;
      push("barbell", ago, minute, { plan: "hyper", weight, reps, seconds: +(reps * (2.5 + k * 0.15)).toFixed(1), own,
        model: +clamp(15.0 + 0.3 * (effort - 13) + noise(0.5), 6, 20).toFixed(2),
        ascent_change: +(4 + 7 * k + (weight - 50) * 0.4 + noise(4)).toFixed(1),
        shallow: Math.max(0, Math.round(k * 0.6 + noise(0.8))), badForm: r() < 0.15 ? 1 : 0,
        vloss: Math.round(clamp(9 + 8 * k + (weight - 50) * 0.5 + noise(4), 0, 60)) });
      owns.push(own); minute += 3;
    }
    if (day % 3 !== 1) {                                     // lunges with dumbbells
      for (let k = 0; k < 2; k++) {
        push("lunge", ago, minute, { plan: "free", weight: 10 + 2 * Math.floor(day / 4), reps: 10, seconds: 32, own: Math.round(clamp(12 + k + noise(0.8), 6, 20)),
          model: null, ascent_change: +(3 + 6 * k + noise(4)).toFixed(1), shallow: Math.max(0, Math.round(noise(0.7))), badForm: 0,
          vloss: Math.round(clamp(10 + 7 * k + noise(4), 0, 60)) });
        minute += 3;
      }
    }
    for (let k = 0; k < 2; k++) {                            // push-ups, slowly more reps
      const reps = Math.round(15 + day * 0.6 - k * 3 + noise(1));
      push("pushup", ago, minute, { plan: "free", weight: 0, reps, seconds: +(reps * 1.6).toFixed(1), own: Math.round(clamp(13 + k * 1.5 + noise(0.8), 6, 20)),
        model: null, ascent_change: +(6 + 8 * k + noise(4)).toFixed(1), shallow: Math.max(0, Math.round(noise(1))), badForm: r() < 0.2 ? 1 : 0,
        vloss: Math.round(clamp(14 + 9 * k + noise(5), 0, 60)) });
      minute += 3;
    }
    if (avg(owns) < 14) weight += 2.5;                       // progressive overload when it felt light
  });
  sets.sort((a, b) => a.ts.localeCompare(b.ts));
  return { sets, weight };
}

// ------------------------------------------------------------------ synthetic squatter
// Side view, 16:9 frame. Repetitions slow down towards the end of the set (the fatigue pattern the
// project describes), and one repetition is shallow, so the counter, technique cues and velocity
// loss all have something to show.
export function squatter({ reps = 10, aspect = 16 / 9, seed = 3 } = {}) {
  const r = rng(seed);
  const plan = [];
  let t = 1.4;                                              // stand still first
  for (let i = 0; i < reps; i++) {
    const down = 1.0 + 0.02 * i, up = 0.9 + 0.05 * i, pause = 0.35;
    const depth = i === 6 ? 0.76 : 0.97 - 0.01 * i;   // rep 7 is counted but not full depth
    plan.push({ t0: t, down, up, depth });
    t += down + up + pause;
  }
  const total = t + 1.2;
  const depthAt = (s) => {
    for (const p of plan) {
      if (s < p.t0) return 0;
      const u = s - p.t0;
      if (u < p.down) return p.depth * (1 - Math.cos(Math.PI * u / p.down)) / 2;
      if (u < p.down + p.up) return p.depth * (1 + Math.cos(Math.PI * (u - p.down) / p.up)) / 2;
    }
    return 0;
  };
  const rad = Math.PI / 180, jit = () => (r() - 0.5) * 0.0025;
  function frame(s) {
    const d = depthAt(s);
    const aS = 35 * d * rad, aT = (95 * d) * rad - aS, aTr = 42 * d * rad, aA = (12 + 75 * d) * rad;
    const ank = [0, 0.92];                                   // geometry in frame-height units, x forward
    const knee = [ank[0] + 0.2 * Math.sin(aS), ank[1] - 0.2 * Math.cos(aS)];
    const hip = [knee[0] - 0.21 * Math.sin(aT), knee[1] - 0.21 * Math.cos(aT)];
    const sh = [hip[0] + 0.28 * Math.sin(aTr), hip[1] - 0.28 * Math.cos(aTr)];
    const head = [sh[0] + 0.1 * Math.sin(aTr) + 0.02, sh[1] - 0.1 * Math.cos(aTr)];
    const el = [sh[0] + 0.14 * Math.sin(aA), sh[1] + 0.14 * Math.cos(aA)];
    const wr = [el[0] + 0.13 * Math.sin(aA + 0.15), el[1] + 0.13 * Math.cos(aA + 0.15)];
    const P = { 0: head, 23: hip, 25: knee, 27: ank, 11: sh, 13: el, 15: wr, 29: [ank[0] - 0.025, ank[1] + 0.02], 31: [ank[0] + 0.065, ank[1] + 0.03],
      17: [wr[0] + 0.015, wr[1] + 0.01], 19: [wr[0] + 0.02, wr[1]], 21: [wr[0] + 0.01, wr[1] - 0.01] };
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) P[k] = [head[0] + 0.012 + (k % 3) * 0.004, head[1] - 0.01 + (k > 8 ? 0.03 : 0)];
    const lm = [];
    for (let i = 0; i < 33; i++) {
      const near = i === 0 || i % 2 === 1 || i < 11;         // odd = left side faces the camera
      const src = P[i] || P[i - 1] || head;
      const off = near ? 0 : 0.012;
      lm.push({ x: 0.5 + (src[0] - 0.05 + off) / aspect + jit(), y: src[1] + jit(), z: near ? -0.05 : 0.05, visibility: near ? 0.97 : 0.8 });
    }
    return lm;
  }
  return { frame, total, reps };
}
