// Motion: liquid-glass buttons (pointer-following highlight, ripple, jelly press) and live statistics
// (numbers count from their previous value, charts draw in when they scroll into view).
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const GLASS = [".btn-gold", ".btn-line", ".tab", ".chip-user", ".borg button", ".rep-btns button",
  ".ri", ".fs-btn", ".r-btns button", ".prof-switch button", "#applyW", ".link-btn"].join(",");

// ------------------------------------------------------------------ liquid glass
export function initGlass() {
  document.addEventListener("pointermove", (e) => {
    const b = e.target.closest?.(GLASS);
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    b.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
    // a slight lean towards the pointer, like a drop of liquid
    b.style.setProperty("--tx", `${((e.clientX - r.left) / r.width - 0.5) * 3}px`);
    b.style.setProperty("--ty", `${((e.clientY - r.top) / r.height - 0.5) * 2}px`);
  }, { passive: true });
  document.addEventListener("pointerout", (e) => {
    const b = e.target.closest?.(GLASS);
    if (b && !b.contains(e.relatedTarget)) { b.style.setProperty("--tx", "0px"); b.style.setProperty("--ty", "0px"); }
  }, { passive: true });
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest?.(GLASS);
    if (!b || b.disabled || reduce) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    const rip = document.createElement("span");
    rip.className = "glass-ripple";
    rip.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(rip);
    rip.addEventListener("animationend", () => rip.remove());
    b.classList.remove("jelly"); void b.offsetWidth; b.classList.add("jelly");
  }, { passive: true });
  document.addEventListener("animationend", (e) => { if (e.animationName === "jelly") e.target.classList.remove("jelly"); });
}

// ------------------------------------------------------------------ counting numbers
// Animates every number inside the element's text (not inside <small>) from its previous value to
// the new one, keeping the format: decimals, comma or point, minus or "−", spaces in thousands.
const NUM = /([−-]?\d+(?:[  ]\d{3})*(?:[.,]\d+)?)/g;
const parse = (t) => parseFloat(t.replace(/[  ]/g, "").replace("−", "-").replace(",", "."));
function fmt(v, tpl) {
  const dec = (tpl.split(/[.,]/)[1] || "").length, comma = tpl.includes(","), minus = tpl.includes("−") ? "−" : "-";
  let s = Math.abs(v).toFixed(dec);
  if (/\d[  ]\d/.test(tpl)) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  if (comma) s = s.replace(".", ",");
  return (v < 0 && Math.abs(v) >= 0.5 * 10 ** -dec ? minus : "") + s;
}
export function countUp(el, ms = 900) {
  if (!el) return;
  const nodes = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest("small") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  while (walk.nextNode()) nodes.push(walk.currentNode);
  const prev = el.__vals || [];
  const jobs = [];
  let k = 0;
  for (const n of nodes) {
    const parts = n.textContent.split(NUM);
    if (parts.length < 2) continue;
    const nums = [];
    parts.forEach((p, i) => { if (i % 2) { const to = parse(p); nums.push({ i, to, from: prev[k] ?? 0, tpl: p }); k++; } });
    jobs.push({ n, parts, nums });
  }
  el.__vals = jobs.flatMap((j) => j.nums.map((x) => x.to));
  if (reduce || !jobs.length) return;
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / ms), e = 1 - (1 - p) ** 3;
    for (const j of jobs) {
      const parts = j.parts.slice();
      for (const x of j.nums) parts[x.i] = p >= 1 ? x.tpl : fmt(x.from + (x.to - x.from) * e, x.tpl);
      j.n.textContent = parts.join("");
    }
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
export const countAll = (root, sel) => root && root.querySelectorAll(sel).forEach((el) => countUp(el));

// ------------------------------------------------------------------ charts draw in when visible
const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("play"); io.unobserve(en.target); } });
}, { threshold: 0.15 }) : null;
export function watchCharts(root = document) {
  root.querySelectorAll(".chart, .achs, .conds").forEach((el) => {
    if (reduce || !io) { el.classList.add("play"); return; }
    if (!el.__watched) { el.__watched = true; io.observe(el); }
  });
}
// re-run the entrance animation (e.g. when a page is opened again)
export function replay(el) {
  if (!el || reduce) return;
  el.classList.remove("play"); void el.offsetWidth;
  const r = el.getBoundingClientRect();
  if (r.top < innerHeight && r.bottom > 0) el.classList.add("play");
  else if (io) io.observe(el);
}
