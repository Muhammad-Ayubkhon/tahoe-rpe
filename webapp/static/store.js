// Local storage: several profiles on one computer, each with its own settings and set log.
// Also the analyses built on the log: personal calibration, the calibration experiment and
// next-session weight advice.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

const KEY = "tahoe.gym.v2", OLD_KEY = "tahoe.gym.v1";
export const DEFAULT_PROFILE = {
  name: "", lo: 13, hi: 15, rest: 90, countdown: 3, vloss: 25, autoStop: false,
  voice: true, mirror: true, hands: true, gesture: true, angles: true,
  quality: "full", camId: "", exercise: "bodyweight", weight: 0, plan: "free",
  tempo: "", cmd: false, cmdOk: false,
};

let state = { active: "p1", profiles: { p1: { profile: { ...DEFAULT_PROFILE }, sets: [] } } };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved && saved.profiles) state = saved;
  else {
    const old = JSON.parse(localStorage.getItem(OLD_KEY));   // migrate the single-profile version
    if (old) state.profiles.p1 = { profile: { ...DEFAULT_PROFILE, ...old.profile }, sets: Array.isArray(old.sets) ? old.sets : [] };
  }
} catch (e) { /* private window or blocked storage: start empty */ }
for (const p of Object.values(state.profiles)) p.profile = { ...DEFAULT_PROFILE, ...p.profile };
if (!state.profiles[state.active]) state.active = Object.keys(state.profiles)[0];

export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };
export const P = () => state.profiles[state.active].profile;
export const sets = () => state.profiles[state.active].sets;
export const setSets = (s) => { state.profiles[state.active].sets = s; save(); };
export const listProfiles = () => Object.entries(state.profiles).map(([id, p]) => ({ id, name: p.profile.name || "Без имени", n: p.sets.length, demo: !!p.profile.demo, active: id === state.active }));
export function switchProfile(id) { if (state.profiles[id]) { state.active = id; save(); } }
export function addProfile(name, extra = {}, sets = []) {
  const id = "p" + Date.now().toString(36);
  const cur = P();
  state.profiles[id] = { profile: { ...DEFAULT_PROFILE, name, camId: cur.camId, quality: cur.quality, mirror: cur.mirror, ...extra }, sets };
  state.active = id; save(); return id;
}
export function deleteProfile(id) {
  if (Object.keys(state.profiles).length <= 1) return false;
  delete state.profiles[id];
  if (state.active === id) state.active = Object.keys(state.profiles)[0];
  save(); return true;
}

// ------------------------------------------------------------------ plans
export const PLANS = {
  free: { name: "Свободная тренировка", sets: 0, reps: 0, zone: null, rest: null },
  hyper: { name: "3×10 · масса", sets: 3, reps: 10, zone: [13, 15], rest: 90 },
  strength: { name: "5×5 · сила", sets: 5, reps: 5, zone: [15, 17], rest: 180 },
  endurance: { name: "3×15 · выносливость", sets: 3, reps: 15, zone: [11, 13], rest: 60 },
  pyramid: { name: "Пирамида 12–10–8", sets: 3, reps: [12, 10, 8], zone: [13, 16], rest: 120 },
};
export const zone = () => PLANS[P().plan]?.zone || [+P().lo, +P().hi];
export const restSeconds = () => PLANS[P().plan]?.rest || +P().rest || 90;
const isToday = (s) => new Date(s.ts).toDateString() === new Date().toDateString();
export const todaySets = () => sets().filter(isToday);
export function planProgress() {
  const plan = PLANS[P().plan];
  if (!plan || !plan.sets) return null;
  const done = todaySets().filter((s) => s.plan === P().plan && s.exercise === P().exercise).length;
  const i = Math.min(done, plan.sets - 1);
  return { plan, done: Math.min(done, plan.sets), extra: Math.max(0, done - plan.sets), total: plan.sets,
    target: Array.isArray(plan.reps) ? plan.reps[i] : plan.reps, finished: done >= plan.sets };
}

// ------------------------------------------------------------------ calibration (our main finding)
// People use the Borg scale at different levels: a personal offset from the user's own past ratings
// corrects the model's level. Only earlier sets are used, never the set being estimated.
export const rpeOf = (s) => s.own ?? s.calibrated ?? s.model;
// a demo set run inside a real profile must not move that person's calibration or experiment
export const usable = (list = sets()) => (P().demo ? list : list.filter((s) => !s.demo));
export function calibration(list = usable()) {
  const rated = list.filter((s) => s.own != null && s.model != null).slice(-10);
  if (rated.length < 3) return { n: rated.length, offset: null };
  return { n: rated.length, offset: avg(rated.map((s) => s.own - s.model)) };
}
export const calibrate = (model) => { const c = calibration(); return c.offset == null || model == null ? null : clamp(model + c.offset, 6, 20); };

// Online evaluation on the user's own rated squat sets, in time order. For each set from the 4th on,
// compare three estimates that use only earlier sets: the model alone, the model + personal offset,
// and the person's own average rating so far (a strong non-vision baseline, like set number in PERSIST).
export function experiment(list = usable()) {
  const r = list.filter((s) => s.own != null && s.model != null);
  const rows = [];
  r.forEach((s, i) => {
    const past = r.slice(Math.max(0, i - 10), i);
    if (past.length < 3) return;
    const off = avg(past.map((p) => p.own - p.model));
    rows.push({ model: Math.abs(s.model - s.own), calib: Math.abs(clamp(s.model + off, 6, 20) - s.own),
      pmean: Math.abs(avg(past.map((p) => p.own)) - s.own) });
  });
  return { rated: r.length, n: rows.length, model: avg(rows.map((x) => x.model)), calib: avg(rows.map((x) => x.calib)), pmean: avg(rows.map((x) => x.pmean)) };
}

// ------------------------------------------------------------------ next weight
export function recommendWeight(exKey) {
  const last = sets().filter((s) => s.exercise === exKey && s.weight > 0).at(-1);
  if (!last || rpeOf(last) == null) return null;
  const [lo, hi] = zone(), r = rpeOf(last), w = last.weight, step = exKey === "barbell" ? 2.5 : 2;
  let next = w, why;
  if (r < lo - 1) { next = w + 2 * step; why = "было легко"; }
  else if (r < lo) { next = w + step; why = "чуть ниже цели"; }
  else if (r <= hi) { why = "в целевой зоне"; }
  else if (r <= hi + 2) { why = "было тяжело — держите вес"; }
  else { next = Math.max(0, w - 2 * step); why = "было слишком тяжело"; }
  return { last, next, why, r };
}

// every profile's sets, for the team calibration-experiment export
export const allProfiles = () => Object.values(state.profiles).map((p) => ({ name: p.profile.name || "Без имени", demo: !!p.profile.demo, sets: p.sets }));
