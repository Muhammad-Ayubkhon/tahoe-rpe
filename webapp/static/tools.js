// Gym tools: one-rep max, percentage table, plate loading, warm-up ramp, achievements, day summary.
// Pure functions; the page draws them. Weights in kg.
import { EXERCISES } from "./exercises.js";

export const round = (w, step = 2.5) => Math.round(w / step) * step;

// Estimated one-rep max. Mean of Epley and Brzycki up to 10 repetitions (they agree well there),
// Epley alone above that; past ~12 repetitions any estimate is rough.
export function e1rm(weight, reps) {
  if (!(weight > 0) || !(reps > 0)) return null;
  if (reps === 1) return weight;
  const epley = weight * (1 + reps / 30);
  if (reps > 10) return epley;
  const brzycki = weight * 36 / (37 - reps);
  return (epley + brzycki) / 2;
}
export const rough = (reps) => reps > 12;

// typical repetitions possible at a percentage of 1RM (inverse of the estimate, rounded)
const REPS_AT = { 100: 1, 95: 2, 90: 4, 85: 6, 80: 8, 75: 10, 70: 12, 65: 15, 60: 18, 50: 25 };
export function percentTable(oneRm, step = 2.5) {
  return Object.keys(REPS_AT).map(Number).sort((a, b) => b - a)
    .map((p) => ({ pct: p, weight: p === 100 ? round(oneRm, 0.5) : round(oneRm * p / 100, step), reps: REPS_AT[p] }));
}

// Plates per side, greedy from heaviest, with the plates a normal gym has.
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export const PLATE_STYLE = {   // standard competition colours, muted to the page palette
  25: ["#b9473a", 1.0], 20: ["#3d6fa8", 0.94], 15: ["#c9a43c", 0.84], 10: ["#4f8f5f", 0.74],
  5: ["#d9d6cc", 0.6], 2.5: ["#2a2f2e", 0.5], 1.25: ["#9aa8a3", 0.42],
};
export function platesFor(target, bar = 20, avail = PLATES) {
  let side = (target - bar) / 2;
  if (side < 0) return { side: [], left: 0, total: bar, below: true };
  const out = [];
  for (const p of avail) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { side: out, left: Math.round(side * 2 * 100) / 100, total: Math.round((target - side * 2) * 100) / 100, below: false };
}

// Warm-up ramp to a working weight: empty bar, then 40 / 60 / 75 / 85 % with falling repetitions.
export function warmup(work, workReps = 5, bar = 20) {
  if (!(work > bar)) return [{ weight: bar, reps: 10, note: "пустой гриф" }];
  const steps = [[0, 10, "пустой гриф"], [0.4, 8, ""], [0.6, 5, ""], [0.75, 3, ""], [0.85, workReps <= 5 ? 1 : 2, ""]];
  const out = [];
  for (const [f, reps, note] of steps) {
    if (f >= 0.75 && work < 60) continue;                 // light work weights need fewer steps
    const w = f === 0 ? bar : Math.max(bar, round(work * f));
    if (out.length && w <= out.at(-1).weight) continue;
    if (w >= work) break;
    out.push({ weight: w, reps, note });
  }
  out.push({ weight: work, reps: workReps, note: "рабочий подход" });
  return out;
}

// Best estimated 1RM per training day for one exercise (for the trend chart and records).
export function e1rmHistory(sets, exKey) {
  const byDay = new Map();
  for (const s of sets) {
    if (s.exercise !== exKey || !(s.weight > 0)) continue;
    const v = e1rm(s.weight, s.reps); if (!v) continue;
    const d = new Date(s.ts).toDateString();
    if (!byDay.has(d) || byDay.get(d).v < v) byDay.set(d, { v, ts: s.ts, s });
  }
  return [...byDay.values()].sort((a, b) => a.ts.localeCompare(b.ts));
}

// Today's (or a given day's) session.
export function sessionSummary(sets) {
  if (!sets.length) return null;
  const ts = sets.map((s) => new Date(s.ts).getTime());
  const rated = sets.filter((s) => s.own != null);
  const byEx = {};
  sets.forEach((s) => {
    const e = (byEx[s.exercise] ||= { label: EXERCISES[s.exercise]?.label || s.exLabel, sets: 0, reps: 0, ton: 0, top: 0 });
    e.sets += 1; e.reps += s.reps; e.ton += s.reps * (s.weight || 0); e.top = Math.max(e.top, s.weight || 0);
  });
  return {
    sets: sets.length, reps: sets.reduce((a, s) => a + s.reps, 0), ton: sets.reduce((a, s) => a + s.reps * (s.weight || 0), 0),
    minutes: Math.max(1, Math.round((Math.max(...ts) - Math.min(...ts)) / 60000) + 2),
    rpe: rated.length ? rated.reduce((a, s) => a + s.own, 0) / rated.length : null,
    full: sets.reduce((a, s) => a + s.reps - (s.shallow || 0), 0), exercises: Object.values(byEx),
  };
}

// Personal records set on a day: best e1RM (weighted) or most repetitions (bodyweight), versus earlier days.
export function recordsOn(all, daySets) {
  const day = new Date(daySets[0]?.ts || Date.now()).toDateString();
  const before = all.filter((s) => new Date(s.ts) < new Date(day));
  const out = [];
  for (const ex of new Set(daySets.map((s) => s.exercise))) {
    const score = (s) => (s.weight > 0 ? e1rm(s.weight, s.reps) : s.reps);
    const prev = Math.max(0, ...before.filter((s) => s.exercise === ex).map(score));
    const best = daySets.filter((s) => s.exercise === ex).reduce((a, s) => (score(s) > score(a) ? s : a));
    if (prev > 0 && score(best) > prev + 1e-9) out.push({ ex, s: best, label: EXERCISES[ex]?.label || ex, weighted: best.weight > 0 });
  }
  return out;
}

// Achievements: simple milestones that reward regular, honest training.
export function achievements(sets) {
  const days = new Set(sets.map((s) => new Date(s.ts).toDateString())).size;
  const reps = sets.reduce((a, s) => a + s.reps, 0);
  const ton = sets.reduce((a, s) => a + s.reps * (s.weight || 0), 0);
  const rated = sets.filter((s) => s.own != null).length;
  const cleanSets = sets.filter((s) => s.reps >= 5 && !s.shallow && !s.badForm).length;
  const bestSquat = Math.max(0, ...sets.filter((s) => EXERCISES[s.exercise]?.kind === "squat" && s.weight > 0).map((s) => e1rm(s.weight, s.reps)));
  const maxPush = Math.max(0, ...sets.filter((s) => s.exercise === "pushup").map((s) => s.reps));
  const weeks = new Set(sets.map((s) => { const d = new Date(s.ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }));
  let streak = 0;
  const w0 = new Date(); w0.setHours(0, 0, 0, 0); w0.setDate(w0.getDate() - ((w0.getDay() + 6) % 7));
  for (let k = weeks.has(w0.getTime()) ? 0 : 1; ; k++) { const w = new Date(w0); w.setDate(w.getDate() - 7 * k); if (!weeks.has(w.getTime())) break; streak++; }
  const A = (id, icon, title, desc, value, goal) => ({ id, icon, title, desc, done: value >= goal, progress: Math.min(1, value / goal), value, goal });
  return [
    A("first", "①", "Первый подход", "Сохраните первый подход", sets.length, 1),
    A("days10", "Ⅹ", "10 тренировок", "Тренируйтесь в 10 разных дней", days, 10),
    A("reps1000", "∑", "1000 повторений", "Всего повторений за всё время", reps, 1000),
    A("ton10", "⛁", "10 тонн", "Суммарный тоннаж: вес × повторения", Math.round(ton), 10000),
    A("streak4", "⟳", "Месяц без пропусков", "4 недели подряд хотя бы с одной тренировкой", streak, 4),
    A("honest", "◎", "Честная шкала", "20 подходов с вашей оценкой по Боргу — на них учится калибровка", rated, 20),
    A("clean", "✓", "Чистая техника", "25 подходов без неполных повторений и замечаний", cleanSets, 25),
    A("sq80", "▲", "Присед 80+", "Расчётный 1ПМ в приседе 80 кг и больше", Math.round(bestSquat), 80),
    A("push30", "◆", "30 отжиманий", "30 отжиманий в одном подходе", maxPush, 30),
  ];
}

// Is this set a personal record against every earlier set of the same exercise? (null if first ever)
export function isRecord(earlier, set) {
  const score = (s) => (s.weight > 0 ? e1rm(s.weight, s.reps) : s.reps);
  const prev = earlier.filter((s) => s.exercise === set.exercise && (s.weight > 0) === (set.weight > 0));
  if (!prev.length) return null;
  return score(set) > Math.max(...prev.map(score)) + 1e-9 ? { ex: set.exercise, s: set, label: EXERCISES[set.exercise]?.label || set.exLabel, weighted: set.weight > 0 } : null;
}
