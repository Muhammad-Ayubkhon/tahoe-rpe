// Small SVG charts. `print` switches to colours that read on white paper.
export const COLORS = {
  screen: { gold: "#ffffff", teal: "#5ea2ff", ink: "#30d158", zone: "#d6d6d3", bar: "#d6d6d3", mid: "#6a6a6a" },
  print: { gold: "#8a6d2b", teal: "#2f6b5f", ink: "#333333", zone: "#8a6d2b", bar: "#8a6d2b", mid: "#999999" },
};

export function lineChart(series, yMin, yMax, label, band, print = false) {
  const C = print ? COLORS.print : COLORS.screen;
  const W = 1000, H = 260, padL = 40, padB = 26, n = Math.max(...series.map((s) => s.values.length));
  const x = (i) => padL + (n <= 1 ? 0.5 : i / (n - 1)) * (W - padL - 10);
  const y = (v) => H - padB - ((v - yMin) / (yMax - yMin)) * (H - padB - 10);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">`;
  for (let t = yMin; t <= yMax; t += (yMax - yMin) / 4) s += `<line class="ax" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`;
  if (band) s += `<rect x="${padL}" y="${y(band[1])}" width="${W - padL}" height="${y(band[0]) - y(band[1])}" fill="${C.zone}" opacity="0.08"/>`;
  for (const se of series) {
    const col = C[se.color];
    const pts = se.values.map((v, i) => (v == null ? null : [x(i), y(v)]));
    let d = "", pen = false;
    pts.forEach((p) => { if (!p) { pen = false; return; } d += `${pen ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`; pen = true; });
    s += se.dash ? `<path class="fade" d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-dasharray="8 6" stroke-linejoin="round"/>`
      : `<path class="draw" pathLength="1" d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
    pts.forEach((p, i) => { if (p) s += `<circle class="dot" style="--i:${(i / Math.max(1, n - 1)).toFixed(3)}" cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${col}"><title>${se.name}: ${se.values[i].toFixed(1)}</title></circle>`; });
  }
  s += "</svg>";
  const leg = series.map((se) => `<span><i style="background:${C[se.color]}"></i>${se.name}</span>`).join("")
    + (band ? `<span><i style="background:${C.zone};opacity:.35"></i>целевая зона</span>` : "");
  return s + `<div class="legend">${leg}</div>`;
}

export function barChart(values, labels, colorOf, fmt, label, print = false) {
  const W = 1000, H = 220, padL = 56, padB = 28, lo = Math.min(0, ...values), hi = Math.max(1, ...values);
  const y = (v) => 10 + (hi - v) / (hi - lo) * (H - padB - 10);
  const bw = (W - padL) / values.length;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">`;
  for (const t of [lo, (lo + hi) / 2, hi]) s += `<line class="ax" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`;
  values.forEach((v, i) => {
    const x = padL + i * bw + bw * 0.2, w = bw * 0.6;
    s += `<rect class="bar${v < 0 ? " neg" : ""}" style="--i:${i}" x="${x}" y="${Math.min(y(v), y(0))}" width="${w}" height="${Math.abs(y(v) - y(0))}" rx="3" fill="${colorOf(v, print)}"><title>${labels[i]}: ${fmt(v)}</title></rect>`;
    if (values.length <= 14) s += `<text class="tick" x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${labels[i]}</text>`;
  });
  return s + "</svg>";
}

// reps: [{rep, duration, t_descent, t_ascent, segment}] — stacked descent (light) + ascent (solid)
export function tempoChart(reps) {
  if (!reps || !reps.length) return "";
  const W = 1000, H = 220, padL = 40, padB = 28, maxT = Math.max(...reps.map((r) => r.duration)) * 1.1;
  const bw = (W - padL) / reps.length;
  const y = (t) => H - padB - (t / maxT) * (H - padB - 10);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Время спуска и подъёма по повторениям">`;
  for (const t of [0, maxT / 2, maxT].map((v) => Math.round(v * 10) / 10)) {
    s += `<line class="ax" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${t}с</text>`;
  }
  reps.forEach((r, i) => {
    const x = padL + i * bw + bw * 0.18, w = bw * 0.64;
    const col = r.segment === "early" ? "#5ea2ff" : r.segment === "late" ? "#d6d6d3" : "#7b7b80";
    s += `<rect class="bar" style="--i:${i}" x="${x}" y="${y(r.t_descent)}" width="${w}" height="${y(0) - y(r.t_descent)}" fill="${col}" opacity="0.45" rx="3"><title>Повторение ${r.rep}: спуск ${r.t_descent.toFixed(2)} с</title></rect>`;
    s += `<rect class="bar top" style="--i:${i}" x="${x}" y="${y(r.duration)}" width="${w}" height="${Math.max(0, y(r.t_descent) - y(r.duration) - 2)}" fill="${col}" rx="3"><title>Повторение ${r.rep}: подъём ${r.t_ascent.toFixed(2)} с</title></rect>`;
    s += `<text class="tick" x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${r.rep}</text>`;
  });
  return s + "</svg>";
}
