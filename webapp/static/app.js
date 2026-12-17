// Tahoe Gym — browser side. Pose and hand tracking run locally (MediaPipe). For squats, a finished
// set's body-joint coordinates go to the local server, which runs the Team Tahoe pipeline and models.
import { FilesetResolver, HandLandmarker, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import * as S from "./store.js";
import { EXERCISES, KIND, measure, minVis } from "./exercises.js";
import { barChart, lineChart, tempoChart } from "./charts.js";
import { playReplay, stopReplay } from "./replay.js";
import { demoSets, squatter } from "./demo.js";
import * as T from "./tools.js";
import { thumbGesture } from "./gestures.js";
import { createVoice, voiceSupported } from "./voice.js";
import { MUSCLES, planFor, weeklyLoad } from "./muscles.js";
import { compareSession, setMovement } from "./fatigue.js";
import { STATIC, analyseSet, modelUrl, warm, wasmBase } from "./engine.js";
import { lang, setLang, speechLang, startTranslation, tr } from "./i18n.js";
import { countAll, countUp as countNum, initGlass, replay, watchCharts } from "./fx.js";

const { clamp, avg } = S;
let LOC = lang() === "en" ? "en-GB" : "ru-RU";   // updated on a live language switch
const $ = (id) => document.getElementById(id);
const P = () => S.P();
const EX = () => EXERCISES[P().exercise] || EXERCISES.bodyweight;
const K = () => KIND[EX().kind];
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const BORG = { 6: "Никакого напряжения", 7: "Чрезвычайно легко", 9: "Очень легко", 11: "Легко",
  13: "Довольно тяжело", 15: "Тяжело", 17: "Очень тяжело", 19: "Чрезвычайно тяжело", 20: "Максимальное усилие" };
const borgText = (n) => BORG[n] || `Между «${BORG[n - 1]}» и «${BORG[n + 1]}»`;

let toastTimer = null;
function toast(msg, action = null) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  if (action) {
    const b = document.createElement("button"); b.className = "toast-act"; b.textContent = action.label;
    b.onclick = () => { t.hidden = true; action.run(); }; t.append(b);
  }
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? 5000 : 2800);
}

// ------------------------------------------------------------------ views
function show(view) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  if (view === "history") renderHistory();
  if (view === "progress") renderProgress();
  if (view === "tools") renderTools();
  if (view === "body") renderBody(); else body3d?.stop();
}
document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => show(b.dataset.view)));

// ------------------------------------------------------------------ models + camera
const video = $("video"), canvas = $("overlay"), ctx = canvas.getContext("2d"), cam = $("cam");
const frameW = () => (demo ? 1280 : video.videoWidth || 1280), frameH = () => (demo ? 720 : video.videoHeight || 720);
let demo = null;                 // synthetic squatter driving the pipeline instead of the camera
let vision = null, pose = null, hands = null, stream = null, lastVideoTime = -1, rafId = null;
let fileMode = null;              // a recorded video file drives the pipeline instead of the live camera

async function makeTask(Task, model, extra) {
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: modelUrl(model), delegate }, runningMode: "VIDEO", ...extra });
  try { return await Task.createFromOptions(vision, opts("GPU")); } catch (e) { return Task.createFromOptions(vision, opts("CPU")); }
}
async function initPose() {
  vision = vision || await FilesetResolver.forVisionTasks(wasmBase());
  if (pose) pose.close();
  pose = await makeTask(PoseLandmarker, `pose_landmarker_${P().quality}`, {
    numPoses: 1, minPoseDetectionConfidence: 0.6, minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
}
async function initHands() {
  if (hands || !(P().hands || P().gesture)) return;
  vision = vision || await FilesetResolver.forVisionTasks(wasmBase());
  hands = await makeTask(HandLandmarker, "hand_landmarker", {
    numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
}
function stopStream() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; }
async function getCam(deviceId) {
  const vc = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
  if (deviceId) vc.deviceId = { exact: deviceId };
  else vc.facingMode = "user";
  return navigator.mediaDevices.getUserMedia({ video: vc, audio: false });
}
async function startCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error("Браузер не даёт камеру: откройте сайт по https:// (на телефоне http:// не работает).");
  stopStream();
  try { stream = await getCam(deviceId); }
  catch (e) {                        // phones change camera ids every session: fall back to any camera
    if (!deviceId) throw e;
    P().camId = ""; S.save(); deviceId = undefined;
    stream = await getCam();
  }
  video.srcObject = stream; video.muted = true; video.playsInline = true;
  await video.play();
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  lastVideoTime = -1; smooth = null;
  const cur = stream.getVideoTracks()[0].getSettings().deviceId || "";
  const cams = await listCameras(cur);
  if (!deviceId && !P().camId) {      // first start: prefer the built-in Mac camera over an iPhone
    const builtin = cams.find((d) => /macbook|facetime|built-?in|встроен/i.test(d.label));
    if (builtin && builtin.deviceId !== cur) return startCamera(builtin.deviceId);
  }
  P().camId = cur; S.save();
}
async function listCameras(current) {
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
  const sel = $("camSelect"); sel.innerHTML = "";
  cams.forEach((d, i) => {
    const o = document.createElement("option");
    o.value = d.deviceId; o.textContent = d.label || `Камера ${i + 1}`;
    if (d.deviceId === current) o.selected = true;
    sel.append(o);
  });
  return cams;
}

$("btnCam").addEventListener("click", async () => {
  const msg = $("camMsg"), title = msg.querySelector(".cm-title");
  title.textContent = "Загрузка моделей позы и рук…";
  $("btnCam").disabled = true;
  try {
    if (!pose) await initPose();       // keep the loaded model: re-creating it after camera off broke tracking
    await initHands(); await startCamera(P().camId || undefined);
  } catch (e) {
    if (P().camId) { P().camId = ""; S.save(); }
    title.textContent = "Камера недоступна";
    msg.querySelector(".cm-note").textContent = "Разрешите камеру в браузере (значок в адресной строке; на телефоне — настройки сайта). " + (e.message || "");
    $("btnCam").disabled = false;
    return;
  }
  msg.hidden = true; $("btnFs").hidden = false; $("btnCamOff").hidden = false; $("btnSet").disabled = false; keepAwake(); warm();
  $("railStatus").classList.add("live");
  $("setHint").textContent = P().gesture ? "Покажите 👍 — начнётся подход (или руки над головой, или пробел)." : "Пробел или кнопка — начать подход.";
  cancelAnimationFrame(rafId); loop();
});
$("camSelect").addEventListener("change", async (e) => {
  if (rec || counting) return;
  try { await startCamera(e.target.value); toast("Камера переключена"); } catch (err) { toast("Не удалось переключить камеру"); }
});
$("quality").addEventListener("change", async (e) => {
  P().quality = e.target.value; S.save();
  if (pose) { toast("Загружаю модель позы…"); await initPose(); toast(P().quality === "heavy" ? "Высокая точность включена" : "Стандартная точность"); }
});
function cameraOff() {
  if (!stream) return;
  if (rec || counting) { toast("Сначала закончите подход"); return; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  stopStream(); video.srcObject = null; lastVideoTime = -1;
  if (!demo) { cancelAnimationFrame(rafId); rafId = null; ctx.clearRect(0, 0, canvas.width, canvas.height); }
  smooth = null;
  const msg = $("camMsg");
  msg.querySelector(".cm-title").textContent = "Камера выключена";
  msg.hidden = !!demo; $("btnCam").disabled = false;
  $("btnFs").hidden = true; $("btnCamOff").hidden = true;
  if (!demo) $("btnSet").disabled = true;
  $("railStatus").classList.remove("live");
  if (wake) { wake.release().catch(() => {}); wake = null; }
  $("setHint").textContent = "Камера выключена. Включите её снова или запустите демо-подход.";
  toast("Камера выключена");
}
$("btnCamOff").addEventListener("click", cameraOff);
$("btnFs").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen(); else cam.requestFullscreen().catch(() => toast("Полный экран недоступен"));
});

// ------------------------------------------------------------------ drawing
const CONN_BODY = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [27, 29], [29, 31], [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32], [0, 7], [0, 8]];
const CONN_POSE_HANDS = [[15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20]];
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const TIPS = new Set([4, 8, 12, 16, 20]);
const LEFT = new Set([7, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const RIGHT = new Set([8, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32]);
const C_LEFT = "#ffffff", C_RIGHT = "#8fb8ff", C_MID = "#eceee9";
let smooth = null;
const handsOn = () => P().hands && !!hands;              // draw fingers
const handsNeeded = () => (P().hands || P().gesture) && !!hands;   // run the hand model (fingers or thumb gestures)

function label(text, x, y, color) {
  ctx.save(); ctx.translate(x, y);
  if (P().mirror) ctx.scale(-1, 1);              // the canvas is mirrored by CSS: un-mirror the text
  const fs = Math.max(16, canvas.width / 48);
  ctx.font = `800 ${fs}px Montserrat, sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(0,0,0,0.78)";
  ctx.beginPath(); ctx.roundRect(-w / 2 - 8, -fs * 0.85, w + 16, fs * 1.25, 8); ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = "center"; ctx.fillText(text, 0, 0);
  ctx.restore();
}
function drawBody(lm, m) {
  const W = canvas.width, H = canvas.height, a = 0.6;
  smooth = lm.map((p, i) => smooth ? { x: a * p.x + (1 - a) * smooth[i].x, y: a * p.y + (1 - a) * smooth[i].y, v: p.visibility }
    : { x: p.x, y: p.y, v: p.visibility });
  const lw = Math.max(3, W / 220);
  ctx.lineCap = "round";
  for (const [i, j] of handsOn() ? CONN_BODY : CONN_BODY.concat(CONN_POSE_HANDS)) {
    const A = smooth[i], B = smooth[j], v = Math.min(A.v, B.v);
    const col = LEFT.has(i) && LEFT.has(j) ? C_LEFT : RIGHT.has(i) && RIGHT.has(j) ? C_RIGHT : C_MID;
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = v < 0.5 ? 0 : lw * 2.5;
    ctx.globalAlpha = v < 0.5 ? 0.25 : 0.95;
    ctx.setLineDash(v < 0.5 ? [lw * 1.5, lw * 1.5] : []);
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(A.x * W, A.y * H); ctx.lineTo(B.x * W, B.y * H); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.shadowBlur = 0;
  for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
    const p = smooth[i];
    ctx.globalAlpha = p.v < 0.5 ? 0.25 : 1;
    ctx.fillStyle = "#0a0a0a"; ctx.strokeStyle = LEFT.has(i) ? C_LEFT : RIGHT.has(i) ? C_RIGHT : C_MID;
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath(); ctx.arc(p.x * W, p.y * H, i === 0 ? lw * 2.4 : lw * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (P().angles && m) {
    m.labels.forEach(([j, val], n) => {
      const q = smooth[j];
      const good = n === 0 ? val <= K().full : null;
      label(`${Math.round(val)}°`, q.x * W + lw * 9, q.y * H, good ? "#8fdcb0" : n === 0 ? C_LEFT : C_MID);
    });
  }
}
function drawHands(result, bodyLm) {
  if (!result || !result.landmarks) return 0;
  const W = canvas.width, H = canvas.height, lw = Math.max(2, W / 400);
  result.landmarks.forEach((hl) => {
    let col = C_MID;
    if (bodyLm) { const d = (i) => Math.hypot(bodyLm[i].x - hl[0].x, bodyLm[i].y - hl[0].y); col = d(15) < d(16) ? C_LEFT : C_RIGHT; }
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.shadowColor = col; ctx.shadowBlur = lw * 3;
    for (const f of FINGERS) {
      ctx.beginPath();
      f.forEach((k, n) => { const p = hl[k]; n ? ctx.lineTo(p.x * W, p.y * H) : ctx.moveTo(p.x * W, p.y * H); });
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    hl.forEach((p, k) => {
      ctx.fillStyle = TIPS.has(k) ? col : "#0a0a0a"; ctx.strokeStyle = col; ctx.lineWidth = lw * 0.8;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, TIPS.has(k) ? lw * 1.8 : lw * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
  });
  return result.landmarks.length;
}

// ------------------------------------------------------------------ tracking quality
const bestSide = (lm, L, R) => Math.max(minVis(lm, L), minVis(lm, R));
const LIMBS = { arms: [[11, 13, 15], [12, 14, 16]], torso: [[11, 23], [12, 24]], legs: [[23, 25, 27], [24, 26, 28]], feet: [[27, 29, 31], [28, 30, 32]] };
function updateLimbs(lm, nHands) {
  document.querySelectorAll("#limbs span[data-limb]").forEach((el) => {
    el.classList.remove("ok", "lost");
    const limb = el.dataset.limb;
    if (limb === "hands") { el.hidden = !P().hands; if (P().hands && hands) el.classList.add(nHands > 0 ? "ok" : "lost"); return; }
    if (!lm) return;
    const [L, R] = LIMBS[limb];
    el.classList.add(bestSide(lm, L, R) >= 0.5 ? "ok" : "lost");
  });
  const f = $("framing");
  let msg = "";
  if (!lm) msg = "Человек не найден: отойдите, чтобы было видно всё тело";
  else if (bestSide(lm, [27, 31], [28, 32]) < 0.5 || Math.max(lm[27].y, lm[28].y) > 0.98) msg = "Стопы не в кадре: отойдите дальше";
  else if (lm[0].y < 0.02) msg = "Голова обрезана: отойдите или опустите камеру";
  f.textContent = msg; f.hidden = !msg || counting;
}

// ------------------------------------------------------------------ live repetitions, technique, velocity
// A joint-angle counter with hysteresis. For squats the server recounts the set with the project's
// pelvis-height detector; the live count, cues and velocity are feedback while training.
const newFsm = () => ({ phase: "up", count: 0, prev: null, start: null, bottomT: null, minA: 180, form: null, buf: [], reps: [], warnedV: false, targetDone: false });
let fsm = newFsm();
let cueTimer = null;
function cue(text, good) {
  const c = $("cue"); c.textContent = text; c.classList.toggle("good", !!good); c.hidden = false;
  clearTimeout(cueTimer); cueTimer = setTimeout(() => { c.hidden = true; }, 1800);
}
function setTech(id, text, state) {
  const el = $(id); el.querySelector(".tv").textContent = text;
  el.classList.toggle("ok", state === "ok"); el.classList.toggle("bad", state === "bad");
}
function amplitudeSpan() { return 180 - K().full + 30; }
function updateCounter(m, now) {
  if (!m) { $("kneeAngle").textContent = "—"; $("phase").textContent = "—"; return; }
  const k = K();
  const sm = fsm.prev == null ? m.angle : 0.5 * m.angle + 0.5 * fsm.prev;
  const dir = fsm.prev == null ? 0 : sm - fsm.prev;
  fsm.prev = sm;
  const phase = sm > k.stand ? (EX().kind === "pushup" ? "ВВЕРХУ" : "СТОЯ") : dir < -0.4 ? "ВНИЗ" : dir > 0.4 ? "ВВЕРХ" : "ПАУЗА";
  $("kneeAngle").textContent = `${Math.round(sm)}°`;
  $("phase").textContent = phase; $("hudPhase").textContent = phase;
  $("depthBar").style.width = `${clamp((180 - sm) / amplitudeSpan(), 0, 1) * 100}%`;
  $("depthLab").textContent = sm <= k.full ? "· ПОЛНАЯ" : "";
  if (!rec) return;
  const t = now / 1000;
  if (fsm.phase === "up") {
    if (sm < k.stand && fsm.start == null) { fsm.start = t; fsm.buf = []; }
    if (sm > k.stand + 8) { fsm.start = null; fsm.buf = []; }
    if (m.refLen > 1) fsm.buf.push({ t, y: m.ref / m.refLen });
    if (sm < k.down) { fsm.phase = "down"; fsm.minA = sm; fsm.bottomT = t; fsm.form = m.form; if (fsm.start == null) fsm.start = t; }
  } else {
    if (m.refLen > 1) fsm.buf.push({ t, y: m.ref / m.refLen });
    if (sm < fsm.minA) { fsm.minA = sm; fsm.bottomT = t; }
    fsm.form = EX().kind === "pushup" ? Math.min(fsm.form, m.form) : Math.max(fsm.form, m.form);
    if (sm > k.up) completeRep(t);
  }
}
function peakUpSpeed(buf, from) {
  const b = buf.filter((p) => p.t >= from);
  let best = 0;
  // speed over a ~0.13 s window: a 2-frame difference is dominated by landmark jitter
  for (let i = 1, j = 0; i < b.length; i++) {
    while (j < i - 1 && b[i].t - b[j + 1].t >= 0.12) j++;
    const dt = b[i].t - b[j].t;
    if (dt >= 0.08) best = Math.max(best, -(b[i].y - b[j].y) / dt);   // image y points down
  }
  return best;
}
function completeRep(t) {
  const vel = peakUpSpeed(fsm.buf, fsm.bottomT);
  const firsts = fsm.reps.slice(0, 3).map((r) => r.vel).concat(fsm.reps.length < 3 ? [vel] : []).filter((v) => v > 0);
  const best = firsts.length ? Math.max(...firsts) : null;
  const k = K();
  const rep = { minA: fsm.minA, form: fsm.form, dur: t - fsm.start, tStart: fsm.start, tBottom: fsm.bottomT, tEnd: t, vel,
    loss: best && vel > 0 ? Math.max(0, 1 - vel / best) : null };
  rep.full = rep.minA <= k.full;
  rep.formOk = EX().kind === "pushup" ? rep.form >= k.formMin : rep.form <= k.formMax;
  fsm.reps.push(rep); fsm.count += 1;
  fsm.phase = "up"; fsm.start = null; fsm.buf = [];
  onRep(rep);
}
function onRep(rep) {
  const kind = EX().kind, prog = S.planProgress();
  $("repCount").textContent = fsm.count; $("hudReps").textContent = fsm.count;
  const hud = $("hud"); hud.classList.remove("bump"); void hud.offsetWidth; hud.classList.add("bump");
  setTech("techDepth", `${Math.round(rep.minA)}° · ${rep.full ? "полный" : "неполный"}`, rep.full ? "ok" : "bad");
  setTech("techForm", `${Math.round(rep.form)}° · ${rep.formOk ? "ровно" : kind === "pushup" ? "провис" : "наклон"}`, rep.formOk ? "ok" : "bad");
  const tp = tempoTarget(), down = rep.tBottom - rep.tStart, up = rep.tEnd - rep.tBottom;
  const tempoBad = tp ? down < tp[0] * 0.65 : rep.dur < 1.0;
  setTech("techTempo", tp ? `${down.toFixed(1)}↓ ${up.toFixed(1)}↑ с · цель ${P().tempo}` : `${rep.dur.toFixed(1)} с`, tempoBad ? "bad" : "ok");
  const vlim = (+P().vloss || 25) / 100;
  if (rep.loss != null) {
    const pct = Math.round(rep.loss * 100);
    setTech("techVel", `${rep.vel.toFixed(2)} · −${pct}%`, rep.loss >= vlim ? "bad" : "ok");
    $("hudVel").textContent = `скорость −${pct}%`; $("hudVel").classList.toggle("bad", rep.loss >= vlim);
  }
  let say = String(fsm.count), stop = false;
  if (!rep.full) { cue(kind === "pushup" ? "Ниже" : "Глубже"); say += kind === "pushup" ? ". Ниже" : ". Глубже"; }
  else if (!rep.formOk) { const t = kind === "pushup" ? "Держите тело ровно" : kind === "lunge" ? "Корпус ровнее" : "Грудь выше"; cue(t); say += ". " + t; }
  else if (tp && tempoBad) { cue("Медленнее вниз"); say += ". Медленнее вниз"; }
  else if (rep.dur < 1.0) cue("Медленнее");
  const prevRep = fsm.reps.at(-2);                // two repetitions in a row: one noisy repetition is not fatigue
  if (fsm.count >= 4 && rep.loss != null && rep.loss >= vlim && prevRep?.loss != null && prevRep.loss >= vlim && !fsm.warnedV) {
    fsm.warnedV = true;
    cue(`Скорость упала на ${Math.round(rep.loss * 100)}% — можно заканчивать`);
    say += `. Скорость упала на ${Math.round(rep.loss * 100)} процентов`;
    if (P().autoStop) stop = true;
  }
  if (prog && !prog.finished && fsm.count === prog.target && !fsm.targetDone) {
    fsm.targetDone = true; cue("Цель выполнена", true); say += ". Цель выполнена";
    if (P().autoStop) stop = true;
  }
  speak(say);
  if (stop) setTimeout(() => { if (rec) toggleSet(); }, 900);
}

// ------------------------------------------------------------------ hands-free gesture: both hands above the head
const GESTURE_HOLD = 900, THUMB_HOLD = 700, GESTURE_COOLDOWN = 1500, GRACE = 250;
// g: the gesture being held; armed: false after an action until no gesture is seen (so the 👎 that
// stopped a set cannot also discard the result a moment later)
const G = { kind: null, start: 0, seen: 0, last: 0, armed: true };
function handsUp(lm) {
  if (!lm || minVis(lm, [0, 15, 16, 11, 12]) < 0.5) return false;
  return lm[15].y < lm[0].y - 0.03 && lm[16].y < lm[0].y - 0.03 && lm[13].y < lm[11].y && lm[14].y < lm[12].y;
}
// what a gesture does right now: [label, action] or null
function gestureAction(kind) {
  const resultOpen = !$("resultOverlay").hidden;
  if (resultOpen) {
    if ($("resBody").hidden) return null;                          // still analysing
    if (kind === "up") return ["👍 Сохранить подход", () => $("btnSave").click()];
    if (kind === "down") return ["👎 Не сохранять", () => closeResult()];
    return null;
  }
  if (!$("profileOverlay").hidden || !$("summaryOverlay").hidden || demo || fileMode) return null;
  if (counting) return kind === "down" ? ["👎 Отменить отсчёт", () => cancelCountdown()] : null;
  if (rec) return kind === "down" || kind === "arms" ? [kind === "down" ? "👎 Закончить подход" : "Закончить подход", (from) => toggleSet(from)] : null;
  if ($("btnSet").disabled) return null;
  return kind === "up" || kind === "arms" ? [kind === "up" ? "👍 Начать подход" : "Начать подход", () => toggleSet()] : null;
}
function updateGesture(lm, now, handRes) {
  const g = $("gesture");
  const thumb = P().gesture && handRes ? thumbGesture(handRes, frameW() / frameH()) : null;
  const kind = !P().gesture ? null : thumb || (handsUp(lm) ? "arms" : null);
  if (kind) G.seen = now;
  else if (now - G.seen > GRACE) { G.kind = null; G.armed = true; g.hidden = true; return; }   // released
  else return;                                                     // brief detection drop: keep holding
  const act = G.armed && now - G.last > GESTURE_COOLDOWN ? gestureAction(kind) : null;
  if (!act) { g.hidden = true; G.kind = null; return; }
  if (G.kind !== kind) { G.kind = kind; G.start = now; }
  const hold = kind === "arms" ? GESTURE_HOLD : THUMB_HOLD;
  const p = clamp((now - G.start) / hold, 0, 1);
  g.hidden = false; g.classList.toggle("down", kind === "down");
  $("gestureText").textContent = act[0];
  $("gestureRing").style.strokeDashoffset = 113.1 * (1 - p);
  if (p >= 1) {
    const from = G.start;
    G.last = now; G.armed = false; G.kind = null; g.hidden = true;
    beep(1, kind === "down" ? 520 : 880);
    act[1](from);
  }
}

// ------------------------------------------------------------------ main loop + recording
let rec = null, counting = false, frames = 0, fpsT = performance.now();
function loop() {
  let now = performance.now();
  let lm = null, handRes = null, fresh = false;
  if (demo) {
    if (now - demo.last >= 33) {                       // ~30 frames per second, like a webcam
      demo.last = now; fresh = true;
      const sec = (now - demo.t0) / 1000;
      lm = demo.gen.frame(sec);
      if (sec > demo.gen.total && rec) { toggleSet(); fresh = false; }
    }
  } else if (pose && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime; fresh = true;
    if (fileMode) {                                  // video clock: speeds stay true at any playback rate
      now = Math.max(Math.round(fileMode.base + video.currentTime * 1000), fileMode.last + 1);   // MediaPipe needs strictly rising ms
      fileMode.last = now;
    }
    lm = pose.detectForVideo(video, now).landmarks?.[0];
    handRes = !fileMode && handsNeeded() ? hands.detectForVideo(video, now) : null;
  }
  if (fresh) {
    const m = lm ? measure(EX().kind, lm, frameW(), frameH()) : null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (demo) drawDemoBackdrop();
    if (lm) drawBody(lm, m); else smooth = null;
    updateLimbs(lm, handsOn() ? drawHands(handRes, lm) : (handRes?.landmarks?.length || 0));
    updateCounter(m, now);
    if (!fileMode) updateGesture(lm, now, handRes);
    if (rec) {
      if (lm) {
        rec.times.push(now / 1000);
        rec.lm.push(lm.map((p) => [r4(p.x), r4(p.y), r4(p.z)]));
        rec.vis.push(lm.map((p) => Math.round((p.visibility ?? 0) * 1000) / 1000));
      }
      $("hudTime").textContent = fmtTime((now - rec.t0) / 1000);
    }
    frames += 1;
    if (now - fpsT > 1000) { $("fps").textContent = `${Math.round(frames * 1000 / (now - fpsT))} к/с`; frames = 0; fpsT = now; }
  }
  rafId = demo || stream || fileMode ? requestAnimationFrame(loop) : null;
}

// ------------------------------------------------------------------ demo set: a synthetic person, no camera
function drawDemoBackdrop() {
  const W = canvas.width, H = canvas.height;
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.6);
  g.addColorStop(0, "#151515"); g.addColorStop(1, "#000000");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,0.05)"; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = "rgba(255, 255, 255,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W * 0.2, H * 0.955); ctx.lineTo(W * 0.8, H * 0.955); ctx.stroke();
}
function startDemoSet() {
  if (rec || counting || demo) return;
  if (EX().kind !== "squat") { P().exercise = "bodyweight"; S.save(); applyProfile(); toast("Демо-подход — приседания: только для них есть оценка модели"); }
  demo = { gen: squatter({ reps: 10, aspect: 16 / 9 }), t0: performance.now(), last: 0 };
  canvas.width = 1280; canvas.height = 720; smooth = null;
  video.style.visibility = "hidden";
  $("camMsg").hidden = true; $("demoTag").hidden = false; $("btnSet").disabled = false; keepAwake(); warm();
  cancelAnimationFrame(rafId); loop();
  beginSet();
  $("setHint").textContent = "Демо: синтетический человек делает 10 приседаний, к концу медленнее. Подход закончится сам.";
}
function endDemo() {
  if (!demo) return;
  demo = null; smooth = null;
  $("demoTag").hidden = true; video.style.visibility = "";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (stream) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
  else { cancelAnimationFrame(rafId); $("camMsg").hidden = false; $("btnSet").disabled = true; $("setHint").textContent = "Сначала включите камеру или запустите демо-подход."; }
}
$("btnDemoSet").addEventListener("click", startDemoSet);

// ------------------------------------------------------------------ recorded video file
$("btnVideo").addEventListener("click", () => { if (!rec && !counting && !demo && !fileMode) $("videoFile").click(); });
$("videoFile").addEventListener("change", async (e) => {
  const file = e.target.files?.[0]; e.target.value = "";
  if (!file) return;
  const msg = $("camMsg"), title = msg.querySelector(".cm-title");
  title.textContent = "Загрузка модели позы…";
  try { if (!pose) await initPose(); } catch (err) { title.textContent = "Не удалось загрузить модель позы"; return; }
  if (stream) { stopStream(); $("btnCamOff").hidden = true; $("railStatus").classList.remove("live"); }
  if (EX().kind !== "squat") { P().exercise = "bodyweight"; S.save(); applyProfile(); toast("Видео разбирается как приседания: только для них есть оценка модели"); }
  const url = URL.createObjectURL(file);
  fileMode = { url, base: Math.round(performance.now()) + 1000, last: 0 };
  video.srcObject = null; video.src = url; video.muted = true; video.loop = false; video.playsInline = true;
  try { await new Promise((ok, bad) => { video.onloadeddata = ok; video.onerror = () => bad(new Error("формат не поддерживается")); }); }
  catch (err) { endFile(); msg.hidden = false; title.textContent = "Видео не открылось: " + err.message; return; }
  cam.classList.add("file");
  canvas.width = video.videoWidth; canvas.height = video.videoHeight; smooth = null; lastVideoTime = -1;
  msg.hidden = true; $("btnSet").disabled = false;
  video.playbackRate = 0.5;                       // slower playback: every frame gets a pose estimate
  video.onended = () => { if (rec) toggleSet(); else endFile(); };
  cancelAnimationFrame(rafId); loop();
  beginSet();
  $("setHint").textContent = `Разбор видео «${file.name}» (×0.5). Подход закончится сам в конце ролика.`;
  await video.play();
});
function endFile() {
  if (!fileMode) return;
  video.pause(); video.onended = null; video.removeAttribute("src"); video.load();
  URL.revokeObjectURL(fileMode.url); fileMode = null; smooth = null;
  cam.classList.remove("file");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  cancelAnimationFrame(rafId); rafId = null;
  const msg = $("camMsg"); msg.querySelector(".cm-title").textContent = "Видео разобрано";
  msg.hidden = false; $("btnCam").disabled = false; $("btnSet").disabled = true;
}

let cdTimer = null;
function beginSet() {
  stopRest(); startMetronome();
  rec = { t0: performance.now(), times: [], lm: [], vis: [] };
  fsm = newFsm();
  ["techDepth", "techForm", "techTempo", "techVel"].forEach((id) => setTech(id, "—"));
  const prog = S.planProgress();
  $("repCount").textContent = "0"; $("hudReps").textContent = "0"; $("hudTime").textContent = "0:00"; $("hudVel").textContent = "";
  $("hudTarget").textContent = prog && !prog.finished ? `/ ${prog.target}` : "ПОВТ.";
  $("hud").hidden = false; $("railStatus").classList.add("recording");
  $("btnSet").textContent = "ЗАКОНЧИТЬ ПОДХОД"; $("btnSet").classList.add("stop"); $("btnSet").disabled = false;
  $("setHint").textContent = P().gesture ? "Работаем. Закончить: 👎, руки над головой, пробел или кнопка." : "Работаем. Пробел или кнопка — закончить.";
  speak("Начали");
}
function startCountdown() {
  const n0 = +P().countdown || 0;
  if (n0 <= 0) return beginSet();
  counting = true;
  let n = n0;
  $("countdown").hidden = false; $("cdNum").textContent = n;
  $("btnSet").textContent = "ОТМЕНА"; $("setHint").textContent = "Займите позицию…";
  beep(1, 660); speak(String(n));
  cdTimer = setInterval(() => {
    n -= 1;
    if (n <= 0) { clearInterval(cdTimer); counting = false; $("countdown").hidden = true; beep(1, 990); beginSet(); return; }
    $("cdNum").textContent = n; beep(1, 660); speak(String(n));
  }, 1000);
}
function cancelCountdown() {
  clearInterval(cdTimer); counting = false; $("countdown").hidden = true;
  $("btnSet").textContent = "НАЧАТЬ ПОДХОД"; $("setHint").textContent = "Отменено.";
}
function toggleSet(gestureStart) {
  if ($("btnSet").disabled) return;
  if (counting) return cancelCountdown();
  if (!rec) return startCountdown();
  const data = rec; rec = null; stopMetronome();
  if (typeof gestureStart === "number") {          // drop the frames with the arms raised to stop
    const cut = gestureStart / 1000 - 0.3;
    while (data.times.length && data.times.at(-1) > cut) { data.times.pop(); data.lm.pop(); data.vis.pop(); }
  }
  $("hud").hidden = true; $("railStatus").classList.remove("recording");
  $("btnSet").textContent = "НАЧАТЬ ПОДХОД"; $("btnSet").classList.remove("stop");
  $("setHint").textContent = "";
  speak("Стоп");
  data.w = frameW(); data.h = frameH();          // keep the frame size: the video file is closed below
  const wasDemo = !!demo;
  endDemo(); endFile();
  analyse(data, fsm, wasDemo);
}
$("btnSet").addEventListener("click", () => toggleSet());
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || /INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) return;
  if (!$("resultOverlay").hidden || !$("profileOverlay").hidden) return;
  e.preventDefault(); toggleSet();
});

// ------------------------------------------------------------------ analysis + result
let current = null;
function localTempo(reps) {
  const n = reps.length, k = Math.max(1, Math.round(n / 3));
  return reps.map((r, i) => ({ rep: i + 1, duration: r.tEnd - r.tStart, t_descent: r.tBottom - r.tStart, t_ascent: r.tEnd - r.tBottom,
    segment: i < k ? "early" : i >= n - k ? "late" : "middle" }));
}
function localFatigue(tempo) {
  const e = tempo.filter((r) => r.segment === "early"), l = tempo.filter((r) => r.segment === "late");
  if (!e.length || !l.length || tempo.length < 4) return {};
  const a = avg(e.map((r) => r.t_ascent)), b = avg(l.map((r) => r.t_ascent));
  return { ascent_time_change_pct: 100 * (b - a) / a, early_ascent_s: a, late_ascent_s: b };
}
async function analyse(data, live, isDemo = false) {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $("resLoadText").textContent = "Модель анализирует подход…";
  $("resultOverlay").hidden = false; $("resLoading").hidden = false; $("resBody").hidden = true; $("resError").hidden = true;
  const ex = EX(), reps = live.reps;
  const liveInfo = { reps, n: reps.length, shallow: reps.filter((r) => !r.full).length, badForm: reps.filter((r) => !r.formOk).length,
    minA: reps.length ? Math.min(...reps.map((r) => r.minA)) : null, lastLoss: reps.length ? reps.at(-1).loss : null };
  try {
    if (data.lm.length < 60) throw new Error("Слишком мало кадров с человеком в кадре. Проверьте, что метки «Ноги» и «Стопы» горят белым, и запишите подход заново.");
    let out;
    if (ex.model) {
      out = await analyseSet({ times: data.times, lm: data.lm, vis: data.vis, width: data.w || frameW(), height: data.h || frameH() },
        (text) => { $("resLoadText").textContent = text; });
    } else {
      if (!reps.length) throw new Error("Не найдено ни одного полного повторения. Проверьте, что нужные суставы видны, и повторите.");
      const tempo = localTempo(reps);
      out = { n_reps: reps.length, seconds: Math.round((data.times.at(-1) - data.times[0]) * 10) / 10, predictions: null,
        model_mean: null, reps: tempo, fatigue: localFatigue(tempo), warnings: [] };
    }
    current = { ...out, isDemo, exKey: P().exercise, own: null, live: liveInfo, data, aspect: (data.w || frameW()) / (data.h || frameH()) };
    renderResult();
    countNum($("resReps"), 700); countAll($("resTech"), ".v"); countAll($("resConds"), ".cond b");
    watchCharts($("resultOverlay")); replay($("tempoChart")); replay($("resConds"));
  } catch (e) {
    $("resLoading").hidden = true; $("resError").hidden = false;
    $("resError").textContent = e.message === "Failed to fetch" ? (STATIC ? "Нет сети: модели загружаются из интернета при первом анализе." : "Сервер не отвечает. Запустите: ./start.command") : e.message;
  }
}

function countUp(el, to) {
  const t0 = performance.now(), from = 6;
  const step = (t) => { const p = clamp((t - t0) / 700, 0, 1), e = 1 - (1 - p) ** 3; el.textContent = (from + (to - from) * e).toFixed(1); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function renderResult() {
  const c = current, ex = EXERCISES[c.exKey], k = KIND[ex.kind], L = c.live;
  $("resLoading").hidden = true; $("resBody").hidden = false;
  $("resEyebrow").textContent = `${c.isDemo ? "ДЕМО-ПОДХОД · СИНТЕТИЧЕСКИЙ ЧЕЛОВЕК" : "РЕЗУЛЬТАТ ПОДХОДА"} · ${ex.label.toUpperCase()}`;
  $("resReps").textContent = c.n_reps;
  $("resTime").textContent = `· ${c.seconds} С`;
  const block = $("resModelBlock");
  block.classList.toggle("off", c.model_mean == null);
  if (c.model_mean != null) {
    countUp($("resModel"), c.model_mean);
    const cal = S.calibration(), calibrated = S.calibrate(c.model_mean);
    $("resCalib").innerHTML = calibrated != null
      ? `С вашей калибровкой: <b>${calibrated.toFixed(1)}</b> (поправка ${cal.offset >= 0 ? "+" : ""}${cal.offset.toFixed(1)} по ${cal.n} вашим оценкам).`
      : `Калибровка появится после 3 подходов с вашей оценкой (сейчас ${cal.n}). Средняя оценка в обучающих данных — ${c.train_mean.toFixed(1)}: для нового человека модель обычно близка к ней.`;
    $("resConds").innerHTML = c.predictions.map((p) =>
      `<div class="cond ${p.segment}"><span>${p.label}</span><div class="b"><i style="width:${clamp((p.rpe - 6) / 14, 0, 1) * 100}%"></i></div><b>${p.rpe.toFixed(1)}</b></div>`).join("");
  } else {
    $("resModel").textContent = "—";
    $("resCalib").textContent = "Оценка модели есть только для приседаний: модель обучена на приседаниях из PERSIST. Для этого упражнения — счёт, техника, темп и скорость.";
    $("resConds").innerHTML = "";
  }
  const picker = $("borgPicker"); picker.innerHTML = "";
  for (let n = 6; n <= 20; n++) {
    const b = document.createElement("button");
    b.textContent = n; b.title = borgText(n);
    b.addEventListener("click", () => { c.own = n; picker.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); updateAdvice(); });
    picker.append(b);
  }
  $("borgText").textContent = "Насколько тяжело было? Выберите число.";
  const tiles = [
    ["ПОЛНАЯ АМПЛИТУДА", L.n ? `${L.n - L.shallow}/${L.n}` : "—", L.shallow ? `${L.shallow} не дошли до ${k.full}°` : "все повторения полные"],
    [`МИН. УГОЛ · ${k.jointName.toUpperCase()}`, L.minA != null ? `${Math.round(L.minA)}°` : "—", "самая нижняя точка"],
    [k.formLabel, L.n ? `${L.n - L.badForm}/${L.n}` : "—", L.badForm ? `${L.badForm} с замечанием` : "без замечаний"],
    ["ПОТЕРЯ СКОРОСТИ", L.lastLoss != null ? `−${Math.round(L.lastLoss * 100)}%` : "—", "последнее повторение к лучшим первым"],
  ];
  $("resTech").innerHTML = tiles.map(([a, v, s]) => `<div class="tile"><p class="lab">${a}</p><p class="v">${v}</p><p class="s">${s}</p></div>`).join("");
  renderReplay();
  $("tempoChart").innerHTML = tempoChart(c.reps);
  $("tempoNote").textContent = ex.model
    ? "Высота столбика — время повторения: внизу спуск, сверху подъём. Повторения найдены моделью по движению таза; синим — ранняя треть, белым — поздняя."
    : "Высота столбика — время повторения: внизу опускание, сверху подъём. Синим — первая треть подхода, белым — последняя.";
  const f = c.fatigue;
  if (f && f.ascent_time_change_pct != null) {
    const pct = f.ascent_time_change_pct;
    let t = `Подъём в последней трети: ${f.late_ascent_s.toFixed(2)} с против ${f.early_ascent_s.toFixed(2)} с в первой (${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%).`;
    t += pct > 15 ? " Заметное замедление — признак утомления." : pct < -5 ? " К концу подхода вы ускорились." : " Темп почти не изменился.";
    $("fatigueText").textContent = t;
  } else $("fatigueText").textContent = "";
  const w = [...(c.warnings || [])];
  if (ex.model && L.n && Math.abs(L.n - c.n_reps) >= 2) w.push(`Живой счётчик насчитал ${L.n}, модель по движению таза — ${c.n_reps}.`);
  $("resWarn").textContent = w.join(" ");
  updateAdvice();
}

function renderReplay() {
  const c = current, L = c.live, kind = EXERCISES[c.exKey].kind, btns = $("repBtns");
  btns.innerHTML = "";
  if (!L.n) { $("replayInfo").textContent = "Живой счётчик не нашёл полных повторений."; stopReplay(); return; }
  const score = (r) => (r.full ? 0 : 2) + (r.formOk ? 0 : 1) + (r.loss || 0);
  let worst = 0;
  L.reps.forEach((r, i) => { if (score(r) > score(L.reps[worst])) worst = i; });
  const visMean = (ids) => avg(c.data.vis.map((v) => avg(ids.map((i) => v[i]))));
  const joint = kind === "pushup" ? (visMean([11, 13, 15]) >= visMean([12, 14, 16]) ? [11, 13, 15] : [12, 14, 16])
    : (visMean([23, 25, 27]) >= visMean([24, 26, 28]) ? [23, 25, 27] : [24, 26, 28]);
  // the best repetition: full range, clean form, deepest, least velocity loss
  let best = 0;
  L.reps.forEach((r, i) => { if (score(r) - r.minA / 1000 < score(L.reps[best]) - L.reps[best].minA / 1000) best = i; });
  const framesOf = (r) => c.data.times.map((t, j) => ({ t, lm: c.data.lm[j] })).filter((f) => f.t >= r.tStart && f.t <= r.tEnd);
  let cur = worst, compare = false;
  const cmpBtn = $("btnCompare");
  cmpBtn.classList.remove("on"); $("cmpLegend").hidden = true; cmpBtn.hidden = L.n < 2;
  cmpBtn.onclick = () => { compare = !compare; cmpBtn.classList.toggle("on", compare); $("cmpLegend").hidden = !compare; play(cur); };
  const play = (i) => {
    cur = i;
    const r = L.reps[i];
    const fr = compare ? framesOf(r) : c.data.times.map((t, j) => ({ t, lm: c.data.lm[j] })).filter((f) => f.t >= r.tStart - 0.2 && f.t <= r.tEnd + 0.2);
    const ghostRep = compare ? (i === best ? L.reps[L.reps.length > 1 ? (best === 0 ? 1 : 0) : best] : L.reps[best]) : null;
    playReplay($("replayCanvas"), fr, joint, c.aspect, P().mirror, ghostRep ? framesOf(ghostRep) : null);
    cmpBtn.textContent = compare ? (i === best ? "ЭТО ЛУЧШЕЕ · СРАВНЕНИЕ С ДРУГИМ" : `СРАВНЕНИЕ С ЛУЧШИМ (№${best + 1})`) : "СРАВНИТЬ С ЛУЧШИМ";
    btns.querySelectorAll("button").forEach((b, j) => b.classList.toggle("on", j === i));
    const k = KIND[kind];
    $("replayInfo").innerHTML = `<b>Повторение ${i + 1}.</b> ${k.jointName[0].toUpperCase() + k.jointName.slice(1)} в нижней точке: ${Math.round(r.minA)}° (${r.full ? "полная амплитуда" : `не дошли до ${k.full}°`}). ${k.formLabel[0] + k.formLabel.slice(1).toLowerCase()}: ${Math.round(r.form)}° (${r.formOk ? "в норме" : "замечание"}). Время ${r.dur.toFixed(1)} с${r.loss != null ? `, скорость −${Math.round(r.loss * 100)}% от лучших первых` : ""}.`;
  };
  L.reps.forEach((r, i) => {
    const b = document.createElement("button");
    b.textContent = i + 1; if (!r.full || !r.formOk) b.classList.add("bad");
    b.addEventListener("click", () => play(i));
    btns.append(b);
  });
  requestAnimationFrame(() => play(worst));
}

const roundMove = (m) => ({ vel: m.vel != null ? Math.round(m.vel * 1000) / 1000 : null, asc: m.asc != null ? Math.round(m.asc * 100) / 100 : null });
function renderSession() {
  const c = current, box = $("resSession");
  if (!c) return;
  const today = S.todaySets().filter((s) => s.exercise === c.exKey && (!s.demo || c.isDemo || P().demo));
  const cur = { weight: EXERCISES[c.exKey].weighted ? +$("weight").value || 0 : 0, reps: c.n_reps, own: c.own,
    calibrated: S.calibrate(c.model_mean), model: c.model_mean, ...setMovement(c.live.reps) };
  const r = compareSession(today, cur, S.zone());
  box.hidden = !r; if (!r) return;
  const sign = (v, d = 0, unit = "") => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}${unit}`);
  const maxVel = Math.max(...r.rows.map((x) => x.vel || 0)) || 1;
  const LV = { fresh: ["СВЕЖИЙ", "ok"], some: ["УСТАЛОСТЬ НАРАСТАЕТ", "mid"], tired: ["НАКОПИЛАСЬ УСТАЛОСТЬ", "bad"] }[r.level];
  $("sessBody").innerHTML = `
    <div class="sess-head"><span class="sess-badge ${LV[1]}">${LV[0]}</span>
      ${r.next != null ? `<span class="sess-next">Следующий подход ≈ <b>${r.next.toFixed(1)}</b> по Боргу${r.slope ? ` <small>(${r.slope > 0 ? "+" : "−"}${Math.abs(r.slope).toFixed(1)} за подход)</small>` : ""}</span>` : `<span class="sess-next"><small>Прогноз появится, когда у подходов будут оценки.</small></span>`}</div>
    <div class="sess-rows">${r.rows.map((x) => `<div class="sess-row ${x.current ? "cur" : ""}">
      <span class="sn">${x.n}</span>
      <span class="sw8">${x.weight ? `${x.weight} кг × ${x.reps}` : `${x.reps} повт.`}</span>
      <span class="sbar"><i style="width:${x.vel ? Math.round(x.vel / maxVel * 100) : 0}%"></i></span>
      <span class="sv">${x.n === 1 ? "база" : sign(x.dVel, 0, "%")}</span>
      <span class="sa">${x.asc != null ? x.asc.toFixed(2) + " с" : "—"}${x.n > 1 && x.dAsc != null ? ` <small>${sign(x.dAsc, 2)}</small>` : ""}</span>
      <span class="sr">${x.rating != null ? `<b class="rpe ${x.rating >= 17 ? "hi" : x.rating >= 13 ? "mid" : "lo"}">${Math.round(x.rating)}</b>${x.own ? "" : "<small>модель</small>"}` : "—"}</span></div>`).join("")}
    </div>
    <p class="sess-legend">Полоса — пиковая скорость подъёма · % — к подходу 1 · время подъёма · оценка</p>
    ${r.signs.length ? `<p class="sess-signs">Признаки: ${r.signs.join(" · ")}.</p>` : ""}
    <p class="sess-advice">${r.advice}${r.sameWeight ? "" : " <span class=\"note\">Вес менялся — сравнение скорости грубое.</span>"}</p>`;
}
function updateAdvice() {
  const c = current, el = $("advice");
  if (!c) return;
  renderSession();
  const r = c.own != null ? c.own : S.calibrate(c.model_mean);
  if (c.own != null) $("borgText").textContent = `${c.own} — ${borgText(c.own)}`;
  if (r == null) { el.innerHTML = "Поставьте свою оценку, чтобы получить совет по нагрузке."; return; }
  const [lo, hi] = S.zone(), src = c.own != null ? "по вашей оценке" : "по калиброванной оценке модели";
  let a;
  if (r < lo - 1) a = "<b>Легко.</b> В следующем подходе можно добавить вес или 2–3 повторения.";
  else if (r < lo) a = "<b>Чуть ниже цели.</b> Можно немного добавить нагрузку.";
  else if (r <= hi) a = "<b>В целевой зоне.</b> Сохраните вес и число повторений.";
  else if (r <= hi + 2) a = "<b>Тяжело.</b> Сохраните вес и отдохните подольше.";
  else a = "<b>Очень тяжело.</b> Снизьте вес или закончите упражнение на сегодня.";
  if (c.live.shallow > c.live.n / 2) a += " Больше половины повторений были неполными: сначала добейтесь амплитуды, потом добавляйте вес.";
  el.innerHTML = `${a} <span class="note">(${src}, цель ${lo}–${hi})</span>`;
}

$("btnSave").addEventListener("click", () => {
  const c = current; if (!c) return;
  const ex = EXERCISES[c.exKey];
  const achBefore = new Set(T.achievements(S.sets()).filter((a) => a.done).map((a) => a.id));
  S.sets().push({
    id: Date.now(), ts: new Date().toISOString(), exercise: c.exKey, exLabel: ex.label, plan: P().plan,
    weight: ex.weighted ? +$("weight").value || 0 : 0, reps: c.n_reps, seconds: c.seconds, model: c.model_mean,
    preds: c.predictions ? c.predictions.map((p) => p.rpe) : null, own: c.own, calibrated: S.calibrate(c.model_mean), demo: c.isDemo || !!P().demo,
    ascent_change: c.fatigue ? c.fatigue.ascent_time_change_pct ?? null : null,
    shallow: c.live.shallow, badForm: c.live.badForm, vloss: c.live.lastLoss != null ? Math.round(c.live.lastLoss * 100) : null,
    ...roundMove(setMovement(c.live.reps)),
  });
  S.save(); closeResult();
  refreshTrain();
  const prog = S.planProgress();
  const saved = S.sets().at(-1);
  const rec1 = saved.demo && !P().demo ? null : T.isRecord(S.usable().slice(0, -1), saved);
  const pr = rec1 ? [rec1] : [];
  const newAch = T.achievements(S.sets()).filter((a) => a.done && !achBefore.has(a.id));
  if (pr.length) {
    const r = pr[0];
    toast(`🏆 Новый рекорд: ${r.label} — ${r.weighted ? `${r.s.weight} кг × ${r.s.reps} (1ПМ ≈ ${Math.round(T.e1rm(r.s.weight, r.s.reps))} кг)` : `${r.s.reps} повт.`}`);
    speak("Новый личный рекорд"); beep(2, 1180);
  } else if (newAch.length) { toast(`Достижение: ${newAch[0].title}`); speak(`Достижение. ${newAch[0].title}`); }
  else if (prog && prog.finished) { toast("Программа на сегодня выполнена — отличная работа"); speak("Программа выполнена"); }
  else toast(c.own == null ? "Подход сохранён. Ставьте оценку — на ней работает калибровка." : "Подход сохранён");
  startRest(S.restSeconds());
});
function closeResult() { current = null; stopReplay(); $("resultOverlay").hidden = true; }
$("btnDiscard").addEventListener("click", closeResult);
$("resClose").addEventListener("click", closeResult);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("summaryOverlay").hidden) $("summaryOverlay").hidden = true;
  else if (!$("profileOverlay").hidden) $("profileOverlay").hidden = true;
  else if (!$("resultOverlay").hidden) closeResult();
});

// ------------------------------------------------------------------ voice + sound
let audio = null;
function speak(text) {
  if (!P().voice || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(tr(text));
  u.lang = speechLang(); u.rate = 1.15;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function beep(times = 3, freq = 880) {
  try {
    audio = audio || new AudioContext();
    for (let i = 0; i < times; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.25;
      o.frequency.value = freq; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.16);
    }
  } catch (e) { /* no audio */ }
}

// ------------------------------------------------------------------ rest timer
let restEnd = 0, restTotal = 0, restTick = null, warned10 = false;
function startRest(sec) {
  restTotal = sec; restEnd = Date.now() + sec * 1000; warned10 = false;
  $("rest").hidden = false;
  clearInterval(restTick); restTick = setInterval(tickRest, 250); tickRest();
}
function stopRest() { clearInterval(restTick); restTick = null; $("rest").hidden = true; }
function tickRest() {
  const left = Math.max(0, (restEnd - Date.now()) / 1000);
  $("restTime").textContent = fmtTime(Math.ceil(left));
  $("restRing").style.strokeDashoffset = 326.7 * (1 - left / restTotal);
  if (left <= 10 && left > 9 && !warned10) { warned10 = true; speak("Десять секунд"); }
  if (left <= 0) {
    clearInterval(restTick); restTick = null;
    beep(); speak(P().gesture ? "Отдых окончен. Покажите палец вверх, чтобы начать подход." : "Отдых окончен. Следующий подход.");
    setTimeout(() => { if (!restTick) $("rest").hidden = true; }, 4000);
  }
}
$("restMinus").addEventListener("click", () => { restEnd -= 15000; tickRest(); });
$("restPlus").addEventListener("click", () => { restEnd += 15000; restTotal += 15; tickRest(); });
$("restStop").addEventListener("click", stopRest);
$("restBtn").addEventListener("click", () => startRest(S.restSeconds()));

// ------------------------------------------------------------------ train screen state
function refreshTrain() {
  const sets = S.todaySets(), prog = S.planProgress(), ex = EX(), [lo, hi] = S.zone();
  $("ghostNum").textContent = String(sets.length + 1).padStart(2, "0");
  $("exEyebrow").textContent = `ПОДХОД ${sets.length + 1} · СЕГОДНЯ${ex.model ? " · ОЦЕНКА RPE" : " · СЧЁТ И ТЕХНИКА"}`;
  $("planLine").innerHTML = !prog ? `Свободная тренировка · целевая зона <b>${lo}–${hi}</b>`
    : prog.finished ? `${esc(prog.plan.name)}: <b>выполнено ${prog.done} из ${prog.total}</b>${prog.extra ? ` + ${prog.extra} доп.` : ""} — отличная работа`
      : `${esc(prog.plan.name)} · подход <b>${prog.done + 1} из ${prog.total}</b> · цель <b>${prog.target} повт.</b> · зона ${lo}–${hi}`;
  const last = sets.at(-1);
  $("prevLabel").textContent = last ? `Подход ${sets.length} · ${last.reps} повт${S.rpeOf(last) != null ? ` · RPE ${S.rpeOf(last).toFixed(0)}` : ""}` : "Подходов сегодня нет";
  const n = prog ? prog.total : Math.min(10, Math.max(sets.length + 1, 5));
  const on = prog ? prog.done : Math.min(sets.length, n - 1);
  $("dots").innerHTML = Array.from({ length: n }, (_, i) => `<i class="${prog ? (i < prog.done ? "on" : "") : (i === on ? "on" : "")}"></i>`).join("");
  const reps = sets.reduce((a, s) => a + s.reps, 0), ton = sets.reduce((a, s) => a + s.reps * (s.weight || 0), 0);
  $("btnSummary").hidden = !sets.length;
  $("todaySum").textContent = sets.length ? `Сегодня: ${sets.length} подх. · ${reps} повт.${ton ? ` · ${Math.round(ton)} кг` : ""}` : "";
  countNum($("todaySum"), 700);
  $("restLabel").textContent = `Отдых ${fmtTime(S.restSeconds())}`;
  const rw = ex.weighted ? S.recommendWeight(P().exercise) : null, box = $("recommend");
  box.hidden = !rw;
  if (rw) {
    box.innerHTML = `<span>В прошлый раз <b>${rw.last.weight} кг × ${rw.last.reps}</b>, RPE ${rw.r.toFixed(0)} (${rw.why}) → сегодня <b>${rw.next} кг</b></span><button id="applyW">ПРИМЕНИТЬ</button>`;
    $("applyW").addEventListener("click", () => { $("weight").value = rw.next; P().weight = rw.next; S.save(); toast(`Вес ${rw.next} кг`); });
  }
}
$("prevSet").addEventListener("click", () => show("history"));

// ------------------------------------------------------------------ history + export + report
function fmt1(v) { return v == null ? "—" : (+v).toFixed(1); }
let histFilter = "all", histDays = 5;
function renderHistory() {
  const el = $("historyBody"), all = S.sets();
  if (!all.length) { el.innerHTML = `<div class="empty-state"><b>Пока пусто</b><p>Здесь появятся сохранённые подходы. Начните с тренировки или запустите демо-подход.</p></div>`; return; }
  const exs = [...new Set(all.map((s) => s.exLabel))];
  if (histFilter !== "all" && !exs.includes(histFilter)) histFilter = "all";
  const sets = histFilter === "all" ? all : all.filter((s) => s.exLabel === histFilter);
  const sum = (list) => ({ n: list.length, reps: list.reduce((a, s) => a + s.reps, 0), ton: list.reduce((a, s) => a + s.reps * (s.weight || 0), 0) });
  const own = sets.filter((s) => s.own != null), tot = sum(sets);
  const byDay = new Map();
  [...sets].reverse().forEach((s) => { const k = new Date(s.ts).toDateString(); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(s); });
  const days = [...byDay.values()];
  const rpeCls = (v) => (v == null ? "" : v >= 17 ? "hi" : v >= 13 ? "mid" : "lo");
  const num = (v) => Math.round(v).toLocaleString(LOC);
  el.innerHTML = `
    <div class="h-filters" role="tablist">${["all", ...exs].map((x) => `<button class="h-chip ${x === histFilter ? "on" : ""}" data-f="${esc(x)}">${x === "all" ? "Все упражнения" : esc(x)}</button>`).join("")}</div>
    <div class="h-sum">
      <div><span>подходов</span><b>${tot.n}</b></div><div><span>повторений</span><b>${num(tot.reps)}</b></div>
      <div><span>тоннаж</span><b>${tot.ton ? num(tot.ton) + " кг" : "—"}</b></div>
      <div><span>средняя оценка</span><b>${own.length ? (own.reduce((a, s) => a + s.own, 0) / own.length).toFixed(1) : "—"}</b></div>
      <div><span>тренировочных дней</span><b>${days.length}</b></div>
    </div>
    ${days.slice(0, histDays).map((list, i) => { const d = sum(list); return `
    <details class="day" ${i < 2 ? "open" : ""}><summary><span class="d-name">${new Date(list[0].ts).toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })}</span>
      <span class="d-sum">${d.n} подх. · ${d.reps} повт.${d.ton ? ` · ${num(d.ton)} кг` : ""}</span><i class="d-arr"></i></summary>
      <div class="scroll"><table class="h-table">
      <tr><th>Время</th><th>Упражнение</th><th>Вес</th><th>Повт.</th><th class="opt">Неполные</th><th>Скорость</th><th class="opt">Модель</th><th>Ваша</th><th class="opt">Калибр.</th><th class="opt">Замедление</th><th></th></tr>
      ${list.map((s) => `<tr><td class="t">${new Date(s.ts).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" })}</td>
        <td class="ex">${esc(s.exLabel)}${s.demo && !P().demo ? ' <small class="tag-demo">демо</small>' : ""}</td><td>${s.weight ? s.weight + " кг" : "—"}</td><td class="n">${s.reps}</td><td class="opt">${s.shallow || "—"}</td>
        <td>${s.vloss != null ? "−" + s.vloss + "%" : "—"}</td><td class="opt">${fmt1(s.model)}</td><td>${s.own != null ? `<span class="rpe ${rpeCls(s.own)}">${s.own}</span>` : "—"}</td><td class="opt">${fmt1(s.calibrated)}</td>
        <td class="opt">${s.ascent_change == null ? "—" : (s.ascent_change >= 0 ? "+" : "") + Math.round(s.ascent_change) + "%"}</td>
        <td><button class="del" data-id="${s.id}" aria-label="Удалить" title="Удалить подход">×</button></td></tr>`).join("")}
    </table></div></details>`; }).join("")}
    ${days.length > histDays ? `<button class="btn-line h-more" id="hMore">ПОКАЗАТЬ ЕЩЁ (${days.length - histDays} ДН.)</button>` : ""}`;
  el.querySelectorAll(".h-chip").forEach((b) => b.addEventListener("click", () => { histFilter = b.dataset.f; histDays = 5; renderHistory(); }));
  $("hMore")?.addEventListener("click", () => { histDays += 10; renderHistory(); });
  el.querySelectorAll(".del").forEach((b) => b.addEventListener("click", () => {
    const before = S.sets().slice();
    S.setSets(before.filter((s) => s.id !== +b.dataset.id)); renderHistory(); refreshTrain();
    toast("Подход удалён", { label: "ОТМЕНИТЬ", run: () => { S.setSets(before); renderHistory(); refreshTrain(); } });
  }));
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name; a.click();
}
const csvCell = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
$("btnCsv").addEventListener("click", () => {
  const head = "date,exercise,plan,weight_kg,reps,shallow_reps,velocity_loss_pct,seconds,model_rpe,own_rpe,calibrated_rpe,ascent_change_pct";
  const rows = S.sets().map((s) => [s.ts, s.exLabel, s.plan, s.weight, s.reps, s.shallow, s.vloss, s.seconds, s.model, s.own, s.calibrated, s.ascent_change].map(csvCell).join(","));
  download("tahoe_gym_sets.csv", [head, ...rows].join("\n"));
});
$("btnExpCsv").addEventListener("click", () => {
  // every profile on this computer: input for scripts/s07_calibration_experiment.py
  const head = "person,date,exercise,set_of_day,weight_kg,reps,model_rpe,own_rpe";
  const rows = [];
  const skipped = S.allProfiles().filter((p) => p.demo).length;
  for (const p of S.allProfiles().filter((q) => !q.demo)) {
    const perDay = {};
    p.sets.forEach((s) => {
      const d = new Date(s.ts).toDateString(); perDay[d] = (perDay[d] || 0) + 1;
      if (s.model != null && !s.demo) rows.push([p.name, s.ts, s.exercise, perDay[d], s.weight, s.reps, s.model, s.own].map(csvCell).join(","));
    });
  }
  if (!rows.length) return toast(skipped ? "Нет настоящих подходов: демо-профили в экспорт не входят" : "Нет подходов приседаний с оценкой модели");
  download("tahoe_calibration_experiment.csv", [head, ...rows].join("\n"));
  toast(`Экспортировано ${rows.length} подходов${skipped ? ` (демо-профили пропущены: ${skipped})` : ""}`);
});
$("btnClear").addEventListener("click", () => {
  if (confirm(`Удалить всю историю профиля «${P().name || "Без имени"}» из этого браузера?`)) { S.setSets([]); renderHistory(); refreshTrain(); }
});
$("btnPdf").addEventListener("click", () => {
  const sets = S.sets();
  if (!sets.length) return toast("Пока нечего печатать");
  const e = S.experiment(), cal = S.calibration(), rated = sets.filter((s) => s.own != null);
  const d0 = new Date(sets[0].ts).toLocaleDateString(LOC), d1 = new Date(sets.at(-1).ts).toLocaleDateString(LOC);
  const last = sets.slice(-30);
  $("report").innerHTML = `
    <h1>Tahoe Gym — отчёт</h1>
    <p class="sub">${esc(P().name || "Без имени")}${P().demo ? " · ДЕМО: синтетические данные" : ""} · ${d0}–${d1} · сформирован ${new Date().toLocaleString(LOC)}</p>
    <div class="rtiles">
      <div>Подходов<b>${sets.length}</b></div><div>Повторений<b>${sets.reduce((a, s) => a + s.reps, 0)}</b></div>
      <div>Средняя ваша оценка<b>${fmt1(avg(rated.map((s) => s.own)))}</b></div>
      <div>Поправка модели<b>${cal.offset == null ? "—" : (cal.offset >= 0 ? "+" : "−") + Math.abs(cal.offset).toFixed(1)}</b></div>
    </div>
    <h2>Усилие по подходам</h2>
    <div class="chart">${last.length >= 2 ? lineChart([
      { name: "Ваша оценка", color: "gold", values: last.map((s) => s.own) },
      { name: "Модель", color: "teal", values: last.map((s) => s.model) },
      { name: "С калибровкой", color: "ink", dash: true, values: last.map((s) => s.calibrated) }], 6, 20, "Оценки", S.zone(), true) : "—"}</div>
    <h2>Калибровка: средняя ошибка, баллы Борга</h2>
    ${e.n ? `<table><tr><th>Модель</th><th>Модель + калибровка</th><th>Ваша средняя оценка</th><th>Подходов</th></tr>
      <tr><td>${e.model.toFixed(2)}</td><td>${e.calib.toFixed(2)}</td><td>${e.pmean.toFixed(2)}</td><td>${e.n}</td></tr></table>` : "<p>Недостаточно подходов с оценкой.</p>"}
    <h2>Подходы</h2>
    <table><tr><th>Дата</th><th>Упражнение</th><th>Вес</th><th>Повт.</th><th>Неполные</th><th>Скорость</th><th>Модель</th><th>Ваша</th></tr>
      ${[...sets].reverse().slice(0, 40).map((s) => `<tr><td>${new Date(s.ts).toLocaleString(LOC, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
        <td>${esc(s.exLabel)}</td><td>${s.weight || "—"}</td><td>${s.reps}</td><td>${s.shallow ?? "—"}</td><td>${s.vloss != null ? "−" + s.vloss + "%" : "—"}</td>
        <td>${fmt1(s.model)}</td><td>${s.own ?? "—"}</td></tr>`).join("")}</table>
    <p class="foot">Оценка модели — по проекту Team Tahoe (12 участников PERSIST); для нового человека её средняя ошибка около 1,8 балла. Не медицинский прибор.</p>`;
  window.print();
});

// ------------------------------------------------------------------ progress + experiment
function renderExperiment() {
  const e = S.experiment(), el = $("expBody");
  if (!e.n) { el.innerHTML = `<p class="empty">Нужно минимум 4 подхода приседаний с вашей оценкой (сейчас ${e.rated}). Ставьте оценку после каждого подхода.</p>`; return; }
  const rows = [["Модель", e.model, "как в нашем проекте, для нового человека"], ["Модель + калибровка", e.calib, "поправка по вашим прошлым оценкам"],
    ["Ваша средняя оценка до этого подхода", e.pmean, "без камеры: просто ваше среднее"]];
  const best = rows.reduce((a, r) => (r[1] < a[1] ? r : a));
  el.innerHTML = `<div class="scroll"><table><tr><th>СПОСОБ</th><th>СРЕДНЯЯ ОШИБКА, БАЛЛЫ</th><th>ЧТО ЭТО</th></tr>
    ${rows.map((r) => `<tr><td>${r === best ? `<b>${r[0]}</b>` : r[0]}</td><td>${r === best ? `<b>${r[1].toFixed(2)}</b>` : r[1].toFixed(2)}</td><td>${r[2]}</td></tr>`).join("")}</table></div>
    <p class="verdict">Лучше всего на ваших данных: <b>${best[0].toLowerCase()}</b>. ${e.calib < e.model ? `Калибровка снизила ошибку модели на ${(e.model - e.calib).toFixed(2)} балла.` : "Калибровка пока не помогла."} Подходов в сравнении: ${e.n} — это мало, вывод предварительный.</p>`;
}
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function renderCalendar() {
  const sets = S.sets(), per = {};
  sets.forEach((s) => { const k = dayKey(new Date(s.ts)); per[k] = (per[k] || 0) + 1; });
  const weeks = 12, cell = 15, gap = 4, left = 26, top = 18;
  const start = weekStart(new Date()); start.setDate(start.getDate() - 7 * (weeks - 1));
  const today = new Date(); today.setHours(23, 59, 59);
  let svg = "", lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(start); day.setDate(start.getDate() + 7 * w + d);
      if (day > today) continue;
      const n = per[dayKey(day)] || 0;
      const fill = n === 0 ? "#1a1a1a" : n <= 3 ? "rgba(255, 255, 255,0.35)" : n <= 6 ? "rgba(255, 255, 255,0.65)" : "#ffffff";
      svg += `<rect class="cell" style="--i:${w + d * 0.35}" x="${left + w * (cell + gap)}" y="${top + d * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${fill}"><title>${day.toLocaleDateString(LOC)}: ${n} подх.</title></rect>`;
      if (d === 0 && day.getMonth() !== lastMonth) { lastMonth = day.getMonth(); svg += `<text x="${left + w * (cell + gap)}" y="11">${day.toLocaleDateString(LOC, { month: "short" })}</text>`; }
    }
  }
  ["Пн", "Ср", "Пт"].forEach((t, i) => { svg += `<text x="0" y="${top + i * 2 * (cell + gap) + 11}">${t}</text>`; });
  const W = left + weeks * (cell + gap), H = top + 7 * (cell + gap);
  $("calendar").classList.add("cal-wrap");
  $("calendar").innerHTML = `<svg class="cal" viewBox="0 0 ${W} ${H}" style="max-width:${W * 1.6}px" role="img" aria-label="Календарь тренировок">${svg}</svg>`;
  // streak of consecutive weeks with at least one training day
  const weeksWith = new Set(sets.map((s) => weekStart(new Date(s.ts)).getTime()));
  const cur = weekStart(new Date());
  let k = weeksWith.has(cur.getTime()) ? 0 : 1, streak = 0;
  for (;; k++) { const w = new Date(cur); w.setDate(w.getDate() - 7 * k); if (!weeksWith.has(w.getTime())) break; streak++; }
  const days = (off) => { const a = new Date(cur); a.setDate(a.getDate() - 7 * off); const b = new Date(a); b.setDate(b.getDate() + 7);
    return new Set(sets.filter((s) => { const t = new Date(s.ts); return t >= a && t < b; }).map((s) => dayKey(new Date(s.ts)))).size; };
  $("streak").innerHTML = sets.length ? `Серия: <b>${streak}</b> ${streak % 10 === 1 && streak !== 11 ? "неделя" : streak % 10 >= 2 && streak % 10 <= 4 && (streak < 12 || streak > 14) ? "недели" : "недель"} подряд · на этой неделе тренировок: <b>${days(0)}</b> (на прошлой — ${days(1)})` : "";
}
function renderRecords() {
  const best = {};
  S.sets().forEach((s) => {
    const ex = EXERCISES[s.exercise]; if (!ex) return;
    const score = ex.weighted && s.weight > 0 ? s.weight * 1000 + s.reps : s.reps;
    if (!best[s.exercise] || score > best[s.exercise].score) best[s.exercise] = { s, score, weighted: ex.weighted && s.weight > 0 };
  });
  const rows = Object.entries(best);
  if (!rows.length) { $("records").innerHTML = `<p class="empty">Рекорды появятся после первых подходов.</p>`; return; }
  const week = Date.now() - 7 * 864e5;
  $("records").innerHTML = `<div class="records">${rows.map(([k, b]) => `<div class="rec-row ${new Date(b.s.ts) > week ? "new" : ""}">
    <span>${esc(EXERCISES[k].label)}${new Date(b.s.ts) > week ? " · новый" : ""}</span>
    <b>${b.weighted ? `${b.s.weight} кг × ${b.s.reps}` : `${b.s.reps} повт.`}<small>${new Date(b.s.ts).toLocaleDateString(LOC, { day: "numeric", month: "short" })}</small></b></div>`).join("")}</div>`;
}
function renderProgress() {
  const sets = S.sets(), rated = sets.filter((s) => s.own != null), cal = S.calibration();
  const days = new Set(sets.map((s) => new Date(s.ts).toDateString()));
  const tiles = [
    ["ПОДХОДОВ", sets.length, `${days.size} тренировочных дней`],
    ["ПОВТОРЕНИЙ", sets.reduce((a, s) => a + s.reps, 0).toLocaleString(LOC), "за всё время"],
    ["ВАША СРЕДНЯЯ ОЦЕНКА", avg(rated.map((s) => s.own))?.toFixed(1) ?? "—", `${rated.length} подходов с оценкой`],
    ["ПОПРАВКА МОДЕЛИ", cal.offset == null ? "—" : (cal.offset >= 0 ? "+" : "−") + Math.abs(cal.offset).toFixed(1), cal.offset == null ? "нужно 3 подхода с вашей оценкой" : "ваша оценка минус оценка модели"],
  ];
  $("tiles").innerHTML = tiles.map(([k, v, s]) => `<div class="tile"><p class="lab">${k}</p><p class="v">${v}</p><p class="s">${s}</p></div>`).join("");
  renderExperiment();
  $("demoBanner").hidden = !P().demo;
  renderCalendar(); renderRecords(); renderAchievements();
  countAll($("tiles"), ".v"); countAll($("records"), ".rec-row b"); countNum($("achCount")); countNum($("streak"));
  countAll($("expBody"), "td");
  watchCharts($("view-progress")); $("view-progress").querySelectorAll(".chart, .achs").forEach(replay);
  const last = sets.slice(-30);
  $("chartRpe").innerHTML = last.length < 2 ? `<p class="empty">Нужно хотя бы 2 сохранённых подхода.</p>` : lineChart([
    { name: "Ваша оценка", color: "gold", values: last.map((s) => s.own) },
    { name: "Модель", color: "teal", values: last.map((s) => s.model) },
    { name: "С калибровкой", color: "ink", dash: true, values: last.map((s) => s.calibrated) },
  ], 6, 20, "Оценки усилия по подходам", S.zone());
  const fat = last.filter((s) => s.ascent_change != null);
  $("chartFatigue").innerHTML = !fat.length ? `<p class="empty">Пока нет данных.</p>`
    : barChart(fat.map((s) => s.ascent_change), fat.map((_, i) => String(i + 1)), (v) => (v > 15 ? "#d6d6d3" : "#5ea2ff"), (v) => `${Math.round(v)}%`, "Замедление подъёма по подходам")
      + `<div class="legend"><span><i style="background:#d6d6d3"></i>больше 15% — заметное утомление</span><span><i style="background:#5ea2ff"></i>темп стабилен</span></div>`;
  const byDay = {};
  sets.forEach((s) => { const k = new Date(s.ts).toLocaleDateString(LOC, { day: "numeric", month: "short" }); byDay[k] = byDay[k] || { reps: 0, ton: 0 }; byDay[k].reps += s.reps; byDay[k].ton += s.reps * (s.weight || 0); });
  const dk = Object.keys(byDay).slice(-14), useTon = dk.some((k) => byDay[k].ton > 0);
  $("chartVolume").innerHTML = !dk.length ? `<p class="empty">Пока нет данных.</p>`
    : barChart(dk.map((k) => (useTon ? byDay[k].ton : byDay[k].reps)), dk, () => "#d6d6d3", (v) => (useTon ? `${Math.round(v)} кг` : `${Math.round(v)}`), "Объём по дням");
}

// ------------------------------------------------------------------ profile + toggles
function applyProfile() {
  const p = P(), ex = EX(), k = K();
  $("userChip").innerHTML = (p.name ? esc(p.name.toUpperCase()) : "ПРОФИЛЬ") + (p.demo ? '<span class="chip-demo">ДЕМО</span>' : "");
  cam.classList.toggle("mirror", p.mirror);
  $("tempo").value = p.tempo || "";
  for (const [id, key] of [["tMirror", "mirror"], ["tVoice", "voice"], ["tHands", "hands"], ["tGesture", "gesture"], ["tAngles", "angles"], ["tCmd", "cmd"]]) { $(id).classList.toggle("on", !!p[key]); $(id).setAttribute("aria-pressed", String(!!p[key])); }
  $("quality").value = p.quality;
  $("exercise").value = p.exercise; $("weight").value = p.weight; $("plan").value = p.plan;
  $("weight").disabled = !ex.weighted;
  $("exTitle").innerHTML = `${ex.title[0]}<br><em>${ex.title[1]}</em>`;
  $("angleLab").textContent = `УГОЛ: ${k.jointName.toUpperCase()}`;
  $("techFormLab").textContent = k.formLabel;
  $("depthMark").style.left = `${(180 - k.full) / amplitudeSpan() * 100}%`;
  refreshTrain();
}
$("plan").innerHTML = Object.entries(S.PLANS).map(([id, pl]) => `<option value="${id}">${pl.name}</option>`).join("");
function fillProfileForm() {
  const p = P();
  $("pSelect").innerHTML = S.listProfiles().map((x) => `<option value="${x.id}" ${x.active ? "selected" : ""}>${esc(x.name)}${x.demo ? " (демо)" : ""} · ${x.n} подх.</option>`).join("");
  $("pName").value = p.name; $("pLo").value = p.lo; $("pHi").value = p.hi; $("pRest").value = p.rest;
  $("pCount").value = p.countdown; $("pVloss").value = p.vloss; $("pAuto").checked = !!p.autoStop;
}
const openProfile = () => { fillProfileForm(); $("profileOverlay").hidden = false; };
$("burger").addEventListener("click", openProfile);
$("userChip").addEventListener("click", openProfile);
$("profClose").addEventListener("click", () => { $("profileOverlay").hidden = true; });
$("pSelect").addEventListener("change", (e) => {
  if (rec) return toast("Сначала закончите подход");
  S.switchProfile(e.target.value); fillProfileForm(); applyProfile(); toast(`Профиль: ${P().name || "Без имени"}`);
});
$("pDemo").addEventListener("click", () => {
  if (rec) return toast("Сначала закончите подход");
  const { sets, weight } = demoSets();
  S.addProfile("Алекс", { demo: true, exercise: "barbell", plan: "hyper", weight, voice: P().voice }, sets);
  fillProfileForm(); applyProfile(); $("profileOverlay").hidden = true; show("progress");
  toast(`Демо-профиль «Алекс»: ${sets.length} синтетических подходов за 4 недели`);
});
$("pNew").addEventListener("click", () => {
  const name = (prompt("Имя нового профиля") || "").trim().slice(0, 40);
  if (!name) return;
  S.addProfile(name); fillProfileForm(); applyProfile(); toast(`Создан профиль «${name}»`);
});
$("pDelete").addEventListener("click", () => {
  if (!confirm(`Удалить профиль «${P().name || "Без имени"}» вместе с историей?`)) return;
  if (!S.deleteProfile($("pSelect").value)) return toast("Последний профиль удалить нельзя");
  fillProfileForm(); applyProfile(); toast("Профиль удалён");
});
$("profSave").addEventListener("click", () => {
  const p = P();
  p.name = $("pName").value.trim();
  p.lo = clamp(+$("pLo").value || 13, 6, 20); p.hi = clamp(+$("pHi").value || 15, p.lo, 20);
  p.rest = clamp(+$("pRest").value || 90, 15, 600); p.countdown = clamp(Math.round(+$("pCount").value || 0), 0, 10);
  p.vloss = clamp(+$("pVloss").value || 25, 5, 60); p.autoStop = $("pAuto").checked;
  S.save(); applyProfile(); $("profileOverlay").hidden = true; toast("Профиль сохранён");
});
const toggle = (id, key, on, off) => $(id).addEventListener("click", async () => {
  P()[key] = !P()[key]; S.save(); applyProfile(); toast(P()[key] ? on : off);
  if ((key === "hands" || key === "gesture") && (P().hands || P().gesture) && pose && !hands) { toast("Загружаю модель рук…"); await initHands(); }
});
toggle("tMirror", "mirror", "Зеркало включено", "Зеркало выключено");
toggle("tVoice", "voice", "Голос включён", "Голос выключен");
toggle("tHands", "hands", "Пальцы отслеживаются", "Пальцы выключены — быстрее");
toggle("tGesture", "gesture", "Жесты включены: 👍 — начать, 👎 — закончить (или руки над головой)", "Жесты выключены");
toggle("tAngles", "angles", "Углы суставов на экране", "Углы скрыты");
$("exercise").addEventListener("change", (e) => {
  if (rec) { e.target.value = P().exercise; return toast("Сначала закончите подход"); }
  P().exercise = e.target.value; S.save(); fsm = newFsm(); applyProfile();
  if (!EX().model) toast("Для этого упражнения — счёт, техника и скорость, без оценки модели");
});
$("plan").addEventListener("change", (e) => { P().plan = e.target.value; S.save(); applyProfile(); });
$("weight").addEventListener("change", (e) => { P().weight = +e.target.value || 0; S.save(); });

$("borgList").innerHTML = Object.entries(BORG).map(([k, v]) => `<li><b>${k}</b>${v}</li>`).join("");
initGlass();
applyProfile();
startTranslation();
if (P().cmd && P().cmdOk) setVoice(true);


// ------------------------------------------------------------------ gym tools: 1RM, plates, warm-up
const kg = (v) => `${(Math.round(v * 100) / 100).toString().replace(".", ",")} кг`;
const PLATE_W = { 25: 30, 20: 27, 15: 23, 10: 19, 5: 14, 2.5: 11, 1.25: 9 };
function plateSvg(side, bar) {
  const W = 760, H = 210, cy = H / 2, cx = W / 2, inner = 150;   // inner = distance from centre to the collar
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Штанга с блинами">`;
  s += `<rect x="${cx - inner}" y="${cy - 4}" width="${2 * inner}" height="8" rx="3" fill="#8f9b96"/>`;            // grip
  for (const dir of [-1, 1]) {
    const sx = dir < 0 ? 24 : cx + inner;                                                                         // sleeve
    s += `<rect x="${sx}" y="${cy - 8}" width="${cx - inner - 24}" height="16" rx="4" fill="#b8c2bd"/>`;
    s += `<rect x="${dir < 0 ? cx - inner - 10 : cx + inner}" y="${cy - 16}" width="10" height="32" rx="3" fill="#d9ded9"/>`;   // collar
    let x = cx + dir * (inner + 12);
    side.forEach((p) => {
      const [col, sc] = T.PLATE_STYLE[p], w = PLATE_W[p], h = 180 * sc;
      const rx = dir > 0 ? x : x - w;
      s += `<rect x="${rx}" y="${cy - h / 2}" width="${w - 2}" height="${h}" rx="4" fill="${col}" stroke="rgba(0,0,0,.35)"/>`;
      if (h > 90) s += `<text x="${rx + (w - 2) / 2}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="${p === 5 ? "#0b0b0b" : "#f4f1e8"}" transform="rotate(-90 ${rx + (w - 2) / 2} ${cy})">${String(p).replace(".", ",")}</text>`;
      x += dir * w;
    });
  }
  s += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="13" font-weight="700" fill="#a1a1a1">гриф ${bar} кг</text>`;
  return s + "</svg>";
}
function renderPlates() {
  const target = +$("plW").value || 0, bar = +$("plBar").value;
  const r = T.platesFor(target, bar);
  $("plViz").innerHTML = plateSvg(r.side, bar);
  if (r.below) { $("plText").innerHTML = `<span class="warn">Меньше веса грифа (${bar} кг).</span>`; return; }
  const counts = {};
  r.side.forEach((p) => { counts[p] = (counts[p] || 0) + 1; });
  const list = Object.entries(counts).sort((a, b) => b[0] - a[0]).map(([p, n]) => `${n} × ${String(p).replace(".", ",")}`).join(" + ");
  $("plText").innerHTML = r.side.length ? `На каждую сторону: <b>${list}</b>.` + (r.left > 0 ? ` <span class="warn">Точно не собрать: получится ${kg(r.total)}.</span>` : ` Итого <b>${kg(r.total)}</b>.`)
    : `Только гриф: <b>${kg(bar)}</b>.`;
}
function renderRm() {
  const w = +$("rmW").value, r = Math.round(+$("rmR").value);
  const v = T.e1rm(w, r);
  $("rmOut").textContent = v ? kg(Math.round(v * 2) / 2) : "—";
  countNum($("rmOut"), 450);
  $("rmNote").textContent = !v ? "" : T.rough(r) ? "после 12 повторений оценка грубая" : r === 1 ? "это и есть максимум" : `по подходу ${kg(w)} × ${r}`;
  $("rmTable").innerHTML = v ? `<tr><th>% 1ПМ</th><th>ВЕС</th><th>ОБЫЧНО ПОВТОРЕНИЙ</th><th>ДЛЯ ЧЕГО</th></tr>` + T.percentTable(v).map((x) =>
    `<tr><td>${x.pct}%</td><td><b>${kg(x.weight)}</b></td><td>${x.reps}</td><td class="pl">${x.pct >= 90 ? "сила, 1–3 повт." : x.pct >= 80 ? "сила, 3–6 повт." : x.pct >= 67 ? "масса, 6–12 повт." : "выносливость, техника"}</td></tr>`).join("") : "";
}
function renderWarmup() {
  const w = +$("wuW").value || 0, reps = Math.round(+$("wuR").value) || 5;
  const plan = T.warmup(w, reps, 20);
  $("wuTable").innerHTML = `<tr><th>ПОДХОД</th><th>ВЕС</th><th>ПОВТ.</th><th>НА СТОРОНУ</th></tr>` + plan.map((x, i) => {
    const p = T.platesFor(x.weight, 20);
    const side = p.side.length ? p.side.map((q) => String(q).replace(".", ",")).join(" + ") : "—";
    return `<tr class="${x.note === "рабочий подход" ? "work" : ""}"><td>${x.note === "рабочий подход" ? "Рабочий" : i + 1}</td><td><b>${kg(x.weight)}</b></td><td>${x.reps}</td><td class="pl">${side}${x.note && x.note !== "рабочий подход" ? ` · ${x.note}` : ""}</td></tr>`;
  }).join("");
}
function renderRmChart() {
  const ex = $("rmEx").value, hist = T.e1rmHistory(S.sets(), ex);
  if (hist.length < 2) { $("rmChart").innerHTML = `<p class="empty">Нужно хотя бы 2 дня с подходами с весом в этом упражнении.</p>`; return; }
  const vals = hist.map((h) => h.v), lo = Math.floor(Math.min(...vals) / 10) * 10 - 10, hi = Math.ceil(Math.max(...vals) / 10) * 10 + 10;
  $("rmChart").innerHTML = lineChart([{ name: "Расчётный 1ПМ, кг", color: "gold", values: vals }], lo, hi, "Расчётный 1ПМ")
    + `<p class="note">Было ${kg(Math.round(vals[0]))} → стало <b>${kg(Math.round(vals.at(-1)))}</b> (${vals.at(-1) >= vals[0] ? "+" : ""}${Math.round(100 * (vals.at(-1) / vals[0] - 1))}%) за ${hist.length} тренировок.</p>`;
}
function renderTools() {
  const weighted = Object.entries(EXERCISES).filter(([, e]) => e.weighted);
  const cur = $("rmEx").value || (EX().weighted ? P().exercise : "barbell");
  $("rmEx").innerHTML = weighted.map(([k, e]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${e.label}</option>`).join("");
  renderRm(); renderPlates(); renderWarmup(); renderRmChart();
  watchCharts($("view-tools")); replay($("rmChart"));
}
["rmW", "rmR"].forEach((id) => $(id).addEventListener("input", renderRm));
["plW", "plBar"].forEach((id) => $(id).addEventListener("input", renderPlates));
["wuW", "wuR"].forEach((id) => $(id).addEventListener("input", renderWarmup));
$("rmEx").addEventListener("change", renderRmChart);
$("rmFromHist").addEventListener("click", () => {
  const hist = T.e1rmHistory(S.sets(), $("rmEx").value);
  const best = hist.reduce((a, h) => (!a || h.v > a.v ? h : a), null);
  if (!best) return toast("В истории нет подходов с весом для этого упражнения");
  $("rmW").value = best.s.weight; $("rmR").value = best.s.reps; renderRm();
  toast(`Лучший подход: ${kg(best.s.weight)} × ${best.s.reps}, ${new Date(best.ts).toLocaleDateString(LOC)}`);
});
$("wuFromTrain").addEventListener("click", () => {
  const w = +P().weight || 0;
  if (!w) return toast("На экране тренировки вес не указан");
  $("wuW").value = w; const prog = S.planProgress(); if (prog) $("wuR").value = prog.target;
  renderWarmup(); $("plW").value = w; renderPlates();
});

// ------------------------------------------------------------------ achievements
function renderAchievements() {
  const list = T.achievements(S.sets());
  $("achCount").textContent = `${list.filter((a) => a.done).length} из ${list.length}`;
  $("achs").innerHTML = list.map((a, n) => `<div class="ach ${a.done ? "done" : ""}" style="--n:${n}" title="${esc(a.desc)}"><div class="ic">${a.icon}</div>
    <div><b>${a.title}</b><p>${a.done ? "Получено" : `${a.desc} · ${a.value.toLocaleString(LOC)} / ${a.goal.toLocaleString(LOC)}`}</p>
    ${a.done ? "" : `<div class="pb"><i style="width:${Math.round(a.progress * 100)}%"></i></div>`}</div></div>`).join("");
}

// ------------------------------------------------------------------ session summary card
function summaryData() {
  const day = S.todaySets(), sum = T.sessionSummary(day);
  if (!sum) return null;
  const earlier = S.sets().filter((s) => new Date(s.ts).toDateString() !== new Date().toDateString());
  return { sum, prs: T.recordsOn(earlier.concat(day), day) };
}
async function drawSummary() {
  const d = summaryData(); if (!d) return;
  const { sum, prs } = d, cv = $("sumCanvas"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
  await document.fonts.ready;
  const fillT = (t, x, y) => g.fillText(tr(String(t)), x, y);
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#1f1b12"); bg.addColorStop(0.55, "#0b0b0b"); bg.addColorStop(1, "#000000");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, 600); glow.addColorStop(0, "rgba(255, 255, 255,0.22)"); glow.addColorStop(1, "transparent");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const F = (w, px) => `${w} ${px}px Montserrat, sans-serif`;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#eceee9"; g.font = F(900, 52); fillT("TAHOE", 80, 130);
  g.fillStyle = "#d6d6d3"; g.font = F(500, 52); fillT("GYM", 80 + g.measureText("TAHOE ").width + 30, 130);
  g.fillStyle = "#a1a1a1"; g.font = F(700, 28);
  fillT(new Date().toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" }).toUpperCase(), 80, 190);
  g.fillStyle = "#eceee9"; g.font = F(900, 96); fillT("ТРЕНИРОВКА", 80, 330);
  g.fillStyle = "#d6d6d3"; fillT("ЗАКРЫТА", 80, 430);
  const stats = [["ПОДХОДОВ", sum.sets], ["ПОВТОРЕНИЙ", sum.reps], ["ТОННАЖ", sum.ton ? `${(sum.ton / 1000).toFixed(1).replace(".", ",")} т` : "—"], ["МИНУТ", sum.minutes]];
  stats.forEach(([k, v], i) => {
    const x = 80 + (i % 2) * 470, y = 520 + Math.floor(i / 2) * 190;
    g.strokeStyle = "rgba(255,255,255,0.08)"; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, 440, 160, 24); g.stroke();
    g.fillStyle = "#a1a1a1"; g.font = F(700, 24); fillT(k, x + 32, y + 50);
    g.fillStyle = "#eceee9"; g.font = F(900, 72); fillT(String(v), x + 32, y + 130);
  });
  let y = 940;
  g.fillStyle = "#a1a1a1"; g.font = F(700, 24); fillT("УПРАЖНЕНИЯ", 80, y); y += 50;
  sum.exercises.slice(0, 4).forEach((e) => {
    g.fillStyle = "#eceee9"; g.font = F(600, 32); fillT(e.label, 80, y);
    g.fillStyle = "#ffffff"; g.font = F(800, 32); g.textAlign = "right";
    fillT(`${e.sets} × ${Math.round(e.reps / e.sets)}${e.top ? ` · ${String(e.top).replace(".", ",")} кг` : ""}`, W - 80, y); g.textAlign = "left"; y += 52;
  });
  y += 14;
  if (prs.length) {
    g.fillStyle = "#d6d6d3"; g.beginPath(); g.roundRect(80, y - 40, W - 160, 64, 32); g.fill();
    g.fillStyle = "#0b0b0b"; g.font = F(800, 28);
    const r = prs[0];
    fillT(`🏆 РЕКОРД: ${r.label.toUpperCase()} ${r.weighted ? `${r.s.weight} КГ × ${r.s.reps}` : `${r.s.reps} ПОВТ.`}`, 110, y + 2); y += 70;
  }
  g.fillStyle = "#6a6a6a"; g.font = F(600, 22);
  fillT(sum.rpe != null ? `Средняя оценка усилия по Боргу: ${sum.rpe.toFixed(1).replace(".", ",")} · полных повторений ${Math.round(100 * sum.full / sum.reps)}%` : `Полных повторений: ${Math.round(100 * sum.full / sum.reps)}%`, 80, H - 110);
  fillT("Счёт и техника — компьютерное зрение, оценка усилия — модель Team Tahoe.", 80, H - 70);
}
function summaryText() {
  const d = summaryData(); if (!d) return "";
  const { sum, prs } = d;
  return [`Тренировка ${new Date().toLocaleDateString(LOC)} — Tahoe Gym`,
    `${sum.sets} подходов · ${sum.reps} повторений${sum.ton ? ` · ${Math.round(sum.ton)} кг тоннаж` : ""} · ${sum.minutes} мин`,
    ...sum.exercises.map((e) => `• ${e.label}: ${e.sets} подх., ${e.reps} повт.${e.top ? `, до ${e.top} кг` : ""}`),
    ...prs.map((r) => `🏆 Рекорд: ${r.label} — ${r.weighted ? `${r.s.weight} кг × ${r.s.reps}` : `${r.s.reps} повт.`}`),
    sum.rpe != null ? `Средняя оценка усилия: ${sum.rpe.toFixed(1)} по Боргу` : ""].filter(Boolean).map(tr).join("\n");
}
$("btnSummary").addEventListener("click", async () => { $("summaryOverlay").hidden = false; await drawSummary(); });
$("sumClose").addEventListener("click", () => { $("summaryOverlay").hidden = true; });
$("sumPng").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = $("sumCanvas").toDataURL("image/png"); a.download = `tahoe_gym_${new Date().toISOString().slice(0, 10)}.png`; a.click();
});
$("sumCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(summaryText()); toast("Текст итога скопирован"); } catch (e) { toast("Не удалось скопировать"); }
});


// ------------------------------------------------------------------ tempo metronome (e.g. 3-1-1: 3 s down, 1 s pause, 1 s up)
const tempoTarget = () => (P().tempo ? P().tempo.split("-").map(Number) : null);
let metro = null;
function startMetronome() {
  stopMetronome();
  const tp = tempoTarget(); if (!tp) return;
  const [down, pause, up] = tp, top = 0.8, cycle = down + pause + up + top;
  const marks = [[0, 660], [down, 440], [down + pause, 990]].filter((m, i) => i !== 1 || pause > 0);
  const t0 = performance.now() + 1200;                 // a moment to get ready
  let lastCycle = -1, done = new Set();
  metro = setInterval(() => {
    const t = (performance.now() - t0) / 1000; if (t < 0) return;
    const n = Math.floor(t / cycle), ph = t - n * cycle;
    if (n !== lastCycle) { lastCycle = n; done = new Set(); }
    marks.forEach(([at, f], k) => { if (ph >= at && !done.has(k)) { done.add(k); beep(1, f); } });
  }, 25);
}
function stopMetronome() { clearInterval(metro); metro = null; }
$("tempo").addEventListener("change", (e) => { P().tempo = e.target.value; S.save(); toast(P().tempo ? `Темп ${P().tempo}: метроном во время подхода` : "Темп свободный"); });

// ------------------------------------------------------------------ voice commands
let voice = null, micTimer = null;
function onVoiceCommand(c, text) {
  const resultOpen = !$("resultOverlay").hidden && !$("resBody").hidden;
  const heard = () => { $("mic").classList.add("heard"); clearTimeout(micTimer); micTimer = setTimeout(() => $("mic").classList.remove("heard"), 900); };
  if (c.cmd === "rate" && resultOpen) { $("borgPicker").querySelectorAll("button")[c.value - 6]?.click(); heard(); return; }
  if (c.cmd === "save" && resultOpen) { $("btnSave").click(); heard(); return; }
  if (c.cmd === "discard" && resultOpen) { closeResult(); heard(); return; }
  if (resultOpen) return;
  if (c.cmd === "start" && !rec && !counting && !$("btnSet").disabled) { toggleSet(); heard(); }
  else if (c.cmd === "stop" && (rec || counting)) { toggleSet(); heard(); }
  else if (c.cmd === "discard" && counting) { cancelCountdown(); heard(); }
  else if (c.cmd === "rest" && !rec) { startRest(S.restSeconds()); heard(); }
  else if (c.cmd === "skip") { stopRest(); heard(); }
  else if (c.cmd === "demo" && !stream && !rec) { startDemoSet(); heard(); }
}
function setVoice(on) {
  if (on) {
    if (!voiceSupported()) { toast("Этот браузер не поддерживает распознавание речи"); P().cmd = false; S.save(); applyProfile(); return; }
    voice = voice || createVoice({
      lang: speechLang(), onCommand: onVoiceCommand,
      onHeard: (t) => { $("micText").textContent = `«${t}»`; },
      onState: (st) => { if (st === "denied") { toast("Микрофон недоступен"); P().cmd = false; S.save(); applyProfile(); $("mic").hidden = true; } },
    });
    voice.start(); $("mic").hidden = false; $("micText").textContent = tr("Слушаю…");
  } else { voice?.stop(); $("mic").hidden = true; }
}
$("tCmd").addEventListener("click", () => {
  if (!P().cmd && !P().cmdOk) {
    const ok = confirm(tr("Голосовые команды: «старт», «стоп», «оценка 15», «сохранить», «отмена», «отдых».\n\nВнимание: в Chrome распознавание речи работает на серверах Google — пока команды включены, звук с микрофона уходит туда. Видео и данные тренировок по-прежнему остаются на компьютере.\n\nВключить?"));
    if (!ok) return;
    P().cmdOk = true;
  }
  P().cmd = !P().cmd; S.save(); applyProfile(); setVoice(P().cmd);
  toast(P().cmd ? "Голосовые команды включены" : "Голосовые команды выключены");
});

// ------------------------------------------------------------------ app install (PWA), screen wake lock, language
let installEvt = null;
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("btnInstall").hidden = false; });
addEventListener("appinstalled", () => { $("btnInstall").hidden = true; toast("Приложение установлено"); });
$("btnInstall").addEventListener("click", async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $("btnInstall").hidden = true; });
let wake = null;
async function keepAwake() {
  if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || (!stream && !demo)) return;
  try { wake = await navigator.wakeLock.request("screen"); } catch (e) { /* battery saver or not allowed */ }
}
document.addEventListener("visibilitychange", keepAwake);
$("btnLang").textContent = lang() === "en" ? "RU" : "EN";
$("btnLang").addEventListener("click", () => setLang(lang() === "en" ? "ru" : "en"));
addEventListener("langchange", () => {
  LOC = lang() === "en" ? "en-GB" : "ru-RU";
  $("btnLang").textContent = lang() === "en" ? "RU" : "EN";
  voice?.setLang(speechLang());
  applyProfile();                                   // re-render with the new dates and words
  const v = document.querySelector(".view.active")?.id.replace("view-", "");
  if (v === "history" || v === "progress" || v === "tools" || v === "body") show(v);
  toast(lang() === "en" ? "English interface" : "Русский интерфейс");
});

// ------------------------------------------------------------------ muscles: 3D picker + plan
let body3d = null, body3dLoading = null, heatOn = false;
const focus = () => (P().focus ||= []);
async function renderBody() {
  renderMuscleChips(); renderMusclePlan();
  if (!body3d && !body3dLoading) {
    body3dLoading = import("./body3d.js").then(({ createBody }) => {
      const tip = $("b3Tip");
      body3d = createBody($("body3d"), {
        onToggle: (g, on) => { const f = focus(); if (on && !f.includes(g)) f.push(g); if (!on) f.splice(f.indexOf(g), 1); S.save(); renderMuscleChips(); renderMusclePlan(); },
        onHover: (g, e) => {
          if (!g || !e) { tip.hidden = true; return; }
          const r = $("body3d").getBoundingClientRect();
          tip.textContent = tr(MUSCLES[g]); tip.hidden = false;
          tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top}px`;
        },
      });
      $("b3Msg").hidden = true;
    }).catch((e) => { $("b3Msg").textContent = "3D недоступно в этом браузере (нужен WebGL). Выберите мышцы списком справа."; console.warn(e); });
  }
  await body3dLoading;
  if (!body3d || !document.getElementById("view-body").classList.contains("active")) return;
  body3d.setSelected(focus()); body3d.setHeat(heatOn ? weeklyLoad(S.sets()) : null); body3d.start();
}
function renderMuscleChips() {
  const f = new Set(focus()), load = weeklyLoad(S.sets());
  $("mChips").innerHTML = Object.entries(MUSCLES).map(([id, name]) =>
    `<button data-m="${id}" class="${f.has(id) ? "on" : ""}">${name}${load[id] ? `<small>${Math.round(load[id])}</small>` : ""}</button>`).join("");
}
function renderMusclePlan() {
  const f = focus(), plan = S.PLANS[P().plan], ex = planFor(f);
  const sr = plan?.sets ? `${plan.sets}×${Array.isArray(plan.reps) ? plan.reps.join("–") : plan.reps}` : "3×10";
  $("mPlanNote").textContent = f.length ? `Схема из программы «${plan?.sets ? plan.name : "3×10 · масса"}». Упражнения с меткой «камера» можно сразу начать.` : "";
  $("mPlan").innerHTML = !f.length ? `<div class="m-empty">Нажмите на мышцы на модели или в списке — здесь появится план.</div>`
    : ex.map((e, i) => `<div class="m-ex" style="--i:${i}"><b>${e.name}</b><span class="m-sets">${sr}</span>
        <div class="m-tags">${e.track ? '<span class="m-tag live">КАМЕРА СЧИТАЕТ</span>' : ""}
          ${e.primary.map((m) => `<span class="m-tag ${f.includes(m) ? "p" : ""}">${MUSCLES[m]}</span>`).join("")}
          ${e.secondary.map((m) => `<span class="m-tag">${MUSCLES[m]}</span>`).join("")}</div>
        <p>${e.cue}</p>
        ${e.track ? `<button class="btn-gold" data-track="${e.track}">НАЧАТЬ С КАМЕРОЙ</button>` : ""}</div>`).join("");
}
$("mChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]"); if (!b) return;
  const f = focus(), g = b.dataset.m;
  if (f.includes(g)) f.splice(f.indexOf(g), 1); else f.push(g);
  S.save(); body3d?.setSelected(f); renderMuscleChips(); renderMusclePlan();
});
$("mPlan").addEventListener("click", (e) => {
  const b = e.target.closest("[data-track]"); if (!b || rec || counting) return;
  P().exercise = b.dataset.track; S.save(); applyProfile(); show("train");
  toast(`Упражнение: ${EXERCISES[b.dataset.track].label}`);
});
$("b3Front").addEventListener("click", () => body3d?.face("front"));
$("b3Back").addEventListener("click", () => body3d?.face("back"));
$("b3Heat").addEventListener("click", () => {
  heatOn = !heatOn; $("b3Heat").classList.toggle("on", heatOn);
  body3d?.setHeat(heatOn ? weeklyLoad(S.sets()) : null);
  if (heatOn) toast("Чем светлее мышца, тем больше подходов на неё за 7 дней");
});
$("b3Clear").addEventListener("click", () => { focus().length = 0; S.save(); body3d?.setSelected([]); renderMuscleChips(); renderMusclePlan(); });

// test hook for headless checks only (http://localhost:8000/?debug); not used in normal runs
if (new URLSearchParams(location.search).has("debug")) window.__tahoe = { analyse, S, show, gesture: updateGesture, voiceCmd: onVoiceCommand, setVideoSize: (w, h) => { Object.defineProperty(video, "videoWidth", { value: w }); Object.defineProperty(video, "videoHeight", { value: h }); } };
