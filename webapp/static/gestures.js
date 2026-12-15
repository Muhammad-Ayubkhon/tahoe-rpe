// Thumb gestures from MediaPipe Hand Landmarker (21 points per hand, normalised image coordinates).
// 👍 thumb up = start, 👎 thumb down = stop. A hand counts only as a fist with the thumb out:
// at least three of the four fingers folded and the thumb clearly extended, vertical, and the
// highest (up) or lowest (down) point of the hand. That rejects open palms, waving and pointing.

const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]];          // [tip, PIP] of index..pinky

export function thumbPose(hl, aspect = 16 / 9) {
  if (!hl || hl.length < 21) return null;
  const P = (i) => [hl[i].x * aspect, hl[i].y];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const wrist = P(0), palm = d(wrist, P(9));                      // wrist → middle knuckle = hand size
  if (palm < 1e-3) return null;
  const folded = FINGERS.filter(([tip, pip]) => d(P(tip), wrist) < d(P(pip), wrist) * 1.02).length;
  if (folded < 3) return null;
  const t = P(4), base = P(2), v = [t[0] - base[0], t[1] - base[1]], len = Math.hypot(...v);
  if (len < 0.5 * palm || d(t, P(5)) < 0.45 * palm) return null;  // thumb tucked in: just a fist
  const vertical = -v[1] / len;                                    // +1 straight up, −1 straight down
  const others = [5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20].map((i) => hl[i].y);
  const margin = 0.12 * palm;
  if (vertical > 0.7 && hl[4].y < Math.min(...others) - margin) return "up";
  if (vertical < -0.7 && hl[4].y > Math.max(...others) + margin) return "down";
  return null;
}

// Any hand showing a thumb gesture. Two hands disagreeing count as nothing.
export function thumbGesture(result, aspect) {
  const poses = (result?.landmarks || []).map((hl) => thumbPose(hl, aspect)).filter(Boolean);
  if (!poses.length) return null;
  return poses.every((p) => p === poses[0]) ? poses[0] : null;
}
