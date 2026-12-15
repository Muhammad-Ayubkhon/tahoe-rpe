// 3D muscle picker: a stylised mannequin built from ellipsoids (three.js), each muscle group clickable.
// Drag to rotate, click a muscle to select it. Nothing is loaded from the network.
import * as THREE from "./vendor/three.module.min.js";

const COL = { skin: 0x262626, idle: 0x505050, hover: 0x9a9a9a, sel: 0xf3f3f1 };
const UNIT = new THREE.SphereGeometry(1, 40, 28);
const Y = new THREE.Vector3(0, 1, 0);

export function createBody(host, { onToggle, onHover } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 1.0, 4.4); camera.lookAt(0, 0.92, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x101010, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(-2.5, 2, -3); scene.add(rim);

  const body = new THREE.Group(); scene.add(body);
  const skin = new THREE.MeshStandardMaterial({ color: COL.skin, roughness: 0.55, metalness: 0.15 });
  const mats = {}, meshes = [];
  const matFor = (g) => (mats[g] ||= new THREE.MeshStandardMaterial({ color: COL.idle, roughness: 0.42, metalness: 0.05, emissive: 0x000000 }));

  // ellipsoid at a point
  function blob(group, [x, y, z], [sx, sy, sz], rot = [0, 0, 0]) {
    const m = new THREE.Mesh(UNIT, group ? matFor(group) : skin);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(...rot);
    if (group) { m.userData.group = group; meshes.push(m); }
    body.add(m); return m;
  }
  // ellipsoid along the segment a→b (radius r, fraction `len` of the segment, shifted by `off`)
  function seg(group, a, b, r, { len = 1, at = 0.5, off = [0, 0, 0], depth = 1 } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const m = new THREE.Mesh(UNIT, group ? matFor(group) : skin);
    m.position.copy(A.clone().addScaledVector(d, at)).add(new THREE.Vector3(...off));
    m.quaternion.setFromUnitVectors(Y, d.clone().normalize());
    m.scale.set(r, d.length() / 2 * len, r * depth);
    if (group) { m.userData.group = group; meshes.push(m); }
    body.add(m); return m;
  }

  // tapered limb (lathe profile) from a to b, radius r1 at a and r2 at b
  function limb(a, b, r1, r2) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const pts = [[0, 0], [r1 * 0.75, 0.02], [r1, 0.09], [(r1 * 0.6 + r2 * 0.4), 0.5], [r2, 0.91], [r2 * 0.75, 0.98], [0, 1]]
      .map(([r, t]) => new THREE.Vector2(r, t * L));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), skin);
    m.position.copy(A); m.quaternion.setFromUnitVectors(Y, B.clone().sub(A).normalize());
    body.add(m); return m;
  }

  // ---- mannequin
  const torso = new THREE.LatheGeometry([[0, 0.845], [0.1, 0.852], [0.148, 0.9], [0.164, 0.965], [0.152, 1.035], [0.136, 1.1],
    [0.143, 1.2], [0.168, 1.3], [0.184, 1.385], [0.175, 1.44], [0.12, 1.485], [0.058, 1.5], [0, 1.502]].map(([r, y]) => new THREE.Vector2(r, y)), 56);
  torso.scale(1, 1, 0.62);
  body.add(new THREE.Mesh(torso, skin));
  blob(null, [0, 1.665, 0.005], [0.09, 0.116, 0.103]);                 // head
  limb([0, 1.47, -0.005], [0, 1.6, 0.01], 0.052, 0.045);                // neck
  for (const s of [-1, 1]) {
    const sh = [s * 0.2, 1.42, 0], el = [s * 0.28, 1.15, -0.012], wr = [s * 0.325, 0.9, 0.028];
    const hip = [s * 0.088, 0.95, 0], kn = [s * 0.104, 0.52, 0.01], an = [s * 0.11, 0.1, -0.01];
    blob(null, sh, [0.058, 0.058, 0.058]);
    limb(sh, el, 0.05, 0.037); limb(el, wr, 0.04, 0.028);
    blob(null, [s * 0.338, 0.835, 0.036], [0.03, 0.066, 0.019], [0, 0, s * 0.12]);   // hand
    limb(hip, kn, 0.088, 0.054); limb(kn, an, 0.054, 0.033);
    blob(null, el, [0.036, 0.036, 0.036]); blob(null, kn, [0.054, 0.054, 0.054]);   // elbow, knee
    blob(null, [s * 0.114, 0.045, 0.05], [0.042, 0.032, 0.102]);                   // foot

    // ---- muscles: flattened plates sitting on the surface
    blob("chest", [s * 0.082, 1.36, 0.083], [0.085, 0.062, 0.04], [0, s * 0.2, s * -0.1]);
    blob("shoulders", [s * 0.205, 1.42, 0.0], [0.064, 0.07, 0.066], [0, 0, s * -0.28]);
    seg("biceps", sh, el, 0.033, { len: 0.68, at: 0.56, off: [0, 0, 0.024] });
    seg("triceps", sh, el, 0.035, { len: 0.76, at: 0.5, off: [0, 0, -0.024] });
    seg("forearms", el, wr, 0.038, { len: 0.7, at: 0.36, off: [0, 0, 0.003] });
    for (const [i, y] of [1.235, 1.168, 1.1].entries()) blob("abs", [s * 0.033, y, 0.079 - i * 0.002], [0.029, 0.03, 0.02]);
    blob("obliques", [s * 0.112, 1.13, 0.04], [0.038, 0.082, 0.05], [0, s * 0.3, s * 0.1]);
    blob("traps", [s * 0.085, 1.47, -0.03], [0.092, 0.04, 0.045], [0, 0, s * -0.36]);
    blob("lats", [s * 0.115, 1.27, -0.055], [0.066, 0.15, 0.036], [0, s * -0.35, s * 0.22]);
    blob("lowerback", [s * 0.036, 1.08, -0.074], [0.032, 0.085, 0.024]);
    blob("glutes", [s * 0.074, 0.95, -0.062], [0.082, 0.09, 0.062]);
    seg("quads", hip, kn, 0.068, { len: 0.84, at: 0.52, off: [0, 0, 0.028], depth: 0.78 });
    seg("hamstrings", hip, kn, 0.056, { len: 0.78, at: 0.54, off: [0, 0, -0.026], depth: 0.75 });
    seg("calves", kn, an, 0.045, { len: 0.48, at: 0.3, off: [0, 0, -0.02], depth: 0.85 });
  }
  blob("traps", [0, 1.38, -0.095], [0.07, 0.11, 0.026]);                 // middle trapezius

  // ---- state
  let selected = new Set(), heat = null, hovered = null;
  function paint() {
    for (const [g, m] of Object.entries(mats)) {
      let c = COL.idle, e = 0x000000;
      if (heat) { const t = Math.min(1, (heat[g] || 0) / 6); c = new THREE.Color(COL.idle).lerp(new THREE.Color(COL.sel), t).getHex(); }
      else if (selected.has(g)) { c = COL.sel; e = 0x2a2a2a; }
      if (g === hovered) { c = selected.has(g) && !heat ? 0xffffff : COL.hover; }
      m.color.setHex(c); m.emissive.setHex(e);
    }
  }
  paint();

  // ---- size
  const resize = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();

  // ---- rotate + pick
  let rot = 0.35, target = 0.35, tilt = 0, vel = 0, drag = null, running = false, raf = 0;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const el = renderer.domElement;
  function pick(e) {
    const r = el.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects(body.children, false)[0]?.object.userData.group || null;
  }
  el.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      target += dx * 0.012; vel = dx * 0.012; tilt = Math.max(-0.35, Math.min(0.35, tilt + dy * 0.004));
    }
    const g = drag && drag.moved > 6 ? null : pick(e);
    if (g !== hovered) { hovered = g; el.style.cursor = g ? "pointer" : "grab"; paint(); }
    onHover?.(g, e);
  });
  el.addEventListener("pointerup", (e) => {
    if (drag && drag.moved < 6) { const g = pick(e); if (g) { selected.has(g) ? selected.delete(g) : selected.add(g); paint(); onToggle?.(g, selected.has(g)); } }
    drag = null;
  });
  el.addEventListener("pointerleave", () => { if (hovered) { hovered = null; paint(); } onHover?.(null); });

  function frame() {
    if (!drag) { target += vel; vel *= 0.92; }
    rot += (target - rot) * 0.16;
    body.rotation.y = rot; body.rotation.x += (tilt - body.rotation.x) * 0.16;
    renderer.render(scene, camera);
    raf = running ? requestAnimationFrame(frame) : 0;
  }

  return {
    start() { if (!running) { running = true; resize(); frame(); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    setSelected(list) { selected = new Set(list); paint(); },
    setHeat(map) { heat = map; paint(); },
    face(side) { const base = Math.round(target / (2 * Math.PI)) * 2 * Math.PI; target = base + (side === "back" ? Math.PI : 0); vel = 0; tilt = 0; },
  };
}
