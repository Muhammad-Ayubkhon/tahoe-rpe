// Exercises and the per-frame measurements the live counter, technique cues and velocity use.
// Only squats go to the RPE model: it was trained on PERSIST squats. The other exercises get
// repetition counting, technique and velocity, but no model estimate.
import { clamp } from "./store.js";

export const EXERCISES = {
  bodyweight: { title: ["ПРИСЕД", "БЕЗ ВЕСА"], label: "Приседания без веса", kind: "squat", model: true, weighted: false },
  barbell: { title: ["ПРИСЕД", "СО ШТАНГОЙ"], label: "Приседания со штангой", kind: "squat", model: true, weighted: true },
  goblet: { title: ["ГОБЛЕТ", "ПРИСЕД"], label: "Гоблет-присед", kind: "squat", model: true, weighted: true },
  flywheel: { title: ["ПРИСЕД", "МАХОВИК"], label: "Присед на маховике", kind: "squat", model: true, weighted: false },
  lunge: { title: ["ВЫПАДЫ", "НА МЕСТЕ"], label: "Выпады", kind: "lunge", model: false, weighted: true },
  pushup: { title: ["ОТЖИМАНИЯ", "ОТ ПОЛА"], label: "Отжимания", kind: "pushup", model: false, weighted: false },
};

// thresholds: counter hysteresis (down/up), a full repetition (full), form limit (form)
export const KIND = {
  squat: { down: 115, up: 155, stand: 160, full: 100, formMax: 50, formLabel: "КОРПУС", jointName: "колено" },
  lunge: { down: 115, up: 155, stand: 160, full: 100, formMax: 35, formLabel: "КОРПУС", jointName: "колено" },
  pushup: { down: 115, up: 150, stand: 155, full: 90, formMin: 155, formLabel: "ЛИНИЯ ТЕЛА", jointName: "локоть" },
};

export const minVis = (lm, ids) => Math.min(...ids.map((i) => lm[i].visibility ?? 0));
export function angleAt(a, b, c) {
  const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
  const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-9);
  return Math.acos(clamp(cos, -1, 1)) * 180 / Math.PI;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Returns {angle, form, formOk, ref, refLen, labels:[[jointIndex, value], ...]} or null.
// angle drives the counter; ref / refLen is the point whose upward speed is measured, in body units.
export function measure(kind, lm, W, H) {
  const px = (i) => [lm[i].x * W, lm[i].y * H];
  const L = [23, 25, 27, 11], R = [24, 26, 28, 12];
  if (kind === "pushup") {
    const side = minVis(lm, [11, 13, 15]) >= minVis(lm, [12, 14, 16]) ? [11, 13, 15, 23, 27] : [12, 14, 16, 24, 28];
    if (minVis(lm, side.slice(0, 3)) < 0.4) return null;
    const [s, e, w, h, a] = side.map(px);
    const elbow = angleAt(s, e, w), line = angleAt(s, h, a);
    return { angle: elbow, form: line, formOk: line >= KIND.pushup.formMin, ref: (lm[11].y + lm[12].y) / 2 * H,
      refLen: dist(s, e) + dist(e, w), labels: [[side[1], elbow], [side[3], line]] };
  }
  const side = minVis(lm, L.slice(0, 3)) >= minVis(lm, R.slice(0, 3)) ? L : R;
  if (minVis(lm, side.slice(0, 3)) < 0.4) return null;
  const [h, k, a, s] = side.map(px);
  let knee = angleAt(h, k, a);
  if (kind === "lunge" && minVis(lm, [23, 25, 27, 24, 26, 28]) >= 0.4) {     // the front (more bent) knee
    knee = Math.min(angleAt(px(23), px(25), px(27)), angleAt(px(24), px(26), px(28)));
  }
  const lean = Math.atan2(Math.abs(s[0] - h[0]), Math.max(1e-6, h[1] - s[1])) * 180 / Math.PI;
  return { angle: knee, form: lean, formOk: lean <= KIND[kind].formMax, ref: (lm[23].y + lm[24].y) / 2 * H,
    refLen: dist(h, k) + dist(k, a), labels: [[side[1], knee], [side[0], angleAt(s, h, k)]] };
}
