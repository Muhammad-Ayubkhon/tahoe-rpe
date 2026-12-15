// Replays one repetition as a skeleton (no video is ever stored): the recorded landmarks between the
// repetition's start and end, scaled to fit the canvas, looping, with the main joint angle.
import { angleAt } from "./exercises.js";

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32], [0, 11], [0, 12]];
const LEFT = new Set([11, 13, 15, 23, 25, 27, 31]), RIGHT = new Set([12, 14, 16, 24, 26, 28, 32]);
let raf = null;

export function stopReplay() { cancelAnimationFrame(raf); raf = null; }

// frames: [{t, lm:[[x,y,z]*33]}], joint: [a,b,c] landmark indices for the angle, aspect: video w/h.
// ghost (optional): frames of another repetition, drawn in translucent white, aligned by movement
// phase (same fraction of the repetition) and by the anchor joint c (ankle or wrist) so they overlap.
export function playReplay(canvas, frames, joint, aspect, mirror, ghost = null) {
  stopReplay();
  const ctx = canvas.getContext("2d");
  const W = canvas.width = canvas.clientWidth * devicePixelRatio, H = canvas.height = canvas.clientHeight * devicePixelRatio;
  if (!frames.length) { ctx.clearRect(0, 0, W, H); return; }
  const anchor = joint[2];
  const shift = ghost && ghost.length ? [frames[0].lm[anchor][0] - ghost[0].lm[anchor][0], frames[0].lm[anchor][1] - ghost[0].lm[anchor][1]] : [0, 0];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const extend = (list, sh) => { for (const f of list) for (const i of [0, 11, 12, 15, 16, 23, 24, 27, 28, 31, 32]) {
    const x = (f.lm[i][0] + sh[0]) * aspect, y = f.lm[i][1] + sh[1];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  } };
  extend(frames, [0, 0]); if (ghost) extend(ghost, shift);
  const sc = 0.86 * Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1));
  const ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
  const P = (p, sh = [0, 0]) => { const x = ox + ((p[0] + sh[0]) * aspect - x0) * sc; return [mirror ? W - x : x, oy + (p[1] + sh[1] - y0) * sc]; };
  const dur = Math.max(0.3, frames.at(-1).t - frames[0].t), t0 = performance.now();
  const lw = Math.max(3, W / 120);
  const skeleton = (lm, sh, ghostly) => {
    ctx.lineCap = "round";
    for (const [a, b] of BONES) {
      ctx.strokeStyle = ghostly ? "rgba(255,255,255,0.45)" : LEFT.has(a) && LEFT.has(b) ? "#ffffff" : RIGHT.has(a) && RIGHT.has(b) ? "#8fb8ff" : "#eceee9";
      ctx.lineWidth = ghostly ? lw * 0.8 : lw;
      ctx.beginPath(); ctx.moveTo(...P(lm[a], sh)); ctx.lineTo(...P(lm[b], sh)); ctx.stroke();
    }
    ctx.fillStyle = ghostly ? "rgba(255,255,255,0.45)" : "#eceee9";
    ctx.beginPath(); ctx.arc(...P(lm[0], sh), lw * (ghostly ? 1.8 : 2.2), 0, Math.PI * 2); ctx.fill();
  };
  const draw = (now) => {
    const t = frames[0].t + ((now - t0) / 1000) % (dur + 0.6);
    let k = frames.findIndex((f) => f.t >= t); if (k < 0) k = frames.length - 1;
    const frac = (frames[k].t - frames[0].t) / dur;
    const lm = frames[k].lm;
    ctx.clearRect(0, 0, W, H);
    let gAng = null;
    if (ghost && ghost.length) {
      const gd = Math.max(0.3, ghost.at(-1).t - ghost[0].t), gt = ghost[0].t + frac * gd;
      let j = ghost.findIndex((f) => f.t >= gt); if (j < 0) j = ghost.length - 1;
      skeleton(ghost[j].lm, shift, true);
      const [ga, gb, gc] = joint.map((i) => P(ghost[j].lm[i], shift));
      gAng = angleAt(ga, gb, gc);
    }
    skeleton(lm, [0, 0], false);
    const [a, b, c] = joint.map((i) => P(lm[i]));
    const ang = angleAt(a, b, c);
    ctx.font = `800 ${Math.round(W / 16)}px Montserrat, sans-serif`;
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "left";
    ctx.fillText(`${Math.round(ang)}°`, b[0] + lw * 4, b[1]);
    if (gAng != null) {
      ctx.font = `700 ${Math.round(W / 26)}px Montserrat, sans-serif`; ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(`${Math.round(gAng)}° · Δ ${Math.round(ang - gAng) >= 0 ? "+" : ""}${Math.round(ang - gAng)}°`, b[0] + lw * 4, b[1] + W / 18);
    }
    ctx.font = `600 ${Math.round(W / 34)}px Montserrat, sans-serif`; ctx.fillStyle = "#a1a1a1";
    ctx.fillText(`${(frames[k].t - frames[0].t).toFixed(1)} с`, lw * 3, H - lw * 3);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}
