// Fatigue across the sets of one workout: today's sets of the same exercise, compared with the first one,
// plus a simple forecast of the next set's rating from the trend of today's ratings.
// A heuristic on the user's own sets, not a validated model (the project did not test it).

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

// Per-set movement summary from the live repetitions (stored with the set when it is saved).
export function setMovement(reps) {
  const v = reps.map((r) => r.vel).filter((x) => x > 0);
  const asc = reps.map((r) => r.tEnd - r.tBottom).filter((x) => x > 0);
  return { vel: v.length ? mean(v) : null, asc: asc.length ? mean(asc) : null };
}

export const ratingOf = (s) => s.own ?? s.calibrated ?? s.model ?? null;

// Least-squares slope and the value at x for points [{x, y}].
function trend(pts) {
  const n = pts.length, mx = mean(pts.map((p) => p.x)), my = mean(pts.map((p) => p.y));
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const slope = sxx > 0 ? pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  return { slope, at: (x) => my + slope * (x - mx), n };
}

/**
 * sets: today's earlier sets of this exercise (oldest first), each {weight, reps, vel, asc, own, calibrated, model}
 * cur:  the set just done, same shape (not saved yet)
 * zone: [lo, hi] target effort zone
 */
export function compareSession(sets, cur, zone) {
  const all = [...sets, cur];
  if (all.length < 2) return null;
  const first = all[0];
  const rows = all.map((s, i) => ({
    n: i + 1, weight: s.weight || 0, reps: s.reps, rating: ratingOf(s), own: s.own != null,
    vel: s.vel ?? null, asc: s.asc ?? null,
    dVel: s.vel && first.vel ? (s.vel / first.vel - 1) * 100 : null,
    dAsc: s.asc != null && first.asc != null ? s.asc - first.asc : null,
    current: i === all.length - 1,
  }));
  const last = rows.at(-1);
  const rated = rows.filter((r) => r.rating != null).map((r) => ({ x: r.n, y: r.rating }));
  const tr = rated.length >= 2 ? trend(rated) : null;
  const next = tr ? Math.min(20, Math.max(6, tr.at(last.n + 1))) : null;
  const sameWeight = all.every((s) => (s.weight || 0) === (first.weight || 0));

  // signs of fatigue built up over the workout, each compared with set 1
  const signs = [];
  if (last.dVel != null && last.dVel <= -10) signs.push(`скорость подъёма −${Math.abs(Math.round(last.dVel))}% к подходу 1`);
  if (last.dAsc != null && last.dAsc >= 0.15) signs.push(`подъём медленнее на ${last.dAsc.toFixed(2)} с`);
  if (ratingOf(cur) != null && ratingOf(first) != null && ratingOf(cur) - ratingOf(first) >= 2) signs.push(`оценка выросла с ${Math.round(ratingOf(first))} до ${Math.round(ratingOf(cur))}`);
  if (sameWeight && cur.reps < first.reps - 1) signs.push(`повторений меньше: ${cur.reps} против ${first.reps}`);

  let level = "fresh";
  if (signs.length >= 2 || (last.dVel != null && last.dVel <= -20)) level = "tired";
  else if (signs.length === 1) level = "some";

  const [lo, hi] = zone;
  let advice;
  if (level === "tired" && next != null && next > hi + 1) advice = "Следующий подход, скорее всего, выйдет за целевую зону. Снизьте вес на 5–10% или закончите упражнение.";
  else if (level === "tired") advice = "Накопилась усталость. Отдохните дольше обычного или снизьте вес.";
  else if (level === "some" && next != null && next > hi) advice = "Усталость нарастает. Следующий подход будет тяжелее: увеличьте отдых.";
  else if (level === "some") advice = "Первые признаки усталости. Можно продолжать с тем же весом.";
  else if (next != null && next < lo) advice = "Признаков усталости нет, и нагрузка ниже цели — можно добавить вес.";
  else advice = "Признаков усталости нет — темп и скорость как в первом подходе.";

  return { rows, signs, level, next, slope: tr ? tr.slope : null, sameWeight, advice };
}
