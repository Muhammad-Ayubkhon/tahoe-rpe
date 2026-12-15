// Muscle groups, an exercise library mapped onto them, and a small planner for the 3D muscle picker.
// `track` names an exercise the camera can count (exercises.js); the rest are reference only.

export const MUSCLES = {
  chest: "Грудь", shoulders: "Плечи", biceps: "Бицепс", triceps: "Трицепс", forearms: "Предплечья",
  abs: "Пресс", obliques: "Косые мышцы", traps: "Трапеции", lats: "Широчайшие", lowerback: "Поясница",
  glutes: "Ягодицы", quads: "Квадрицепсы", hamstrings: "Бицепс бедра", calves: "Икры",
};

export const LIBRARY = [
  { id: "squat", name: "Приседания со штангой", primary: ["quads", "glutes"], secondary: ["lowerback", "abs"], track: "barbell",
    cue: "Колени по линии носков, спина нейтральна, бедро до параллели." },
  { id: "bwsquat", name: "Приседания без веса", primary: ["quads", "glutes"], secondary: ["calves"], track: "bodyweight",
    cue: "Вес на всей стопе, руки вперёд для баланса." },
  { id: "goblet", name: "Гоблет-присед", primary: ["quads", "glutes"], secondary: ["abs", "forearms"], track: "goblet",
    cue: "Гиря или гантель у груди, локти между коленями внизу." },
  { id: "lunge", name: "Выпады", primary: ["quads", "glutes"], secondary: ["hamstrings", "calves"], track: "lunge",
    cue: "Шаг достаточно длинный, заднее колено почти касается пола." },
  { id: "pushup", name: "Отжимания", primary: ["chest", "triceps"], secondary: ["shoulders", "abs"], track: "pushup",
    cue: "Тело одной линией, локти под 45° к корпусу." },
  { id: "bench", name: "Жим лёжа", primary: ["chest", "triceps"], secondary: ["shoulders"], track: null,
    cue: "Лопатки сведены, штанга опускается к нижней части груди." },
  { id: "ohp", name: "Жим стоя", primary: ["shoulders", "triceps"], secondary: ["traps", "abs"], track: null,
    cue: "Ягодицы и пресс напряжены, гриф идёт вертикально над серединой стопы." },
  { id: "raise", name: "Махи гантелями в стороны", primary: ["shoulders"], secondary: ["traps"], track: null,
    cue: "Лёгкий вес, локти чуть согнуты, до уровня плеч." },
  { id: "pullup", name: "Подтягивания", primary: ["lats", "biceps"], secondary: ["forearms", "traps"], track: null,
    cue: "Начинайте движение лопатками, подбородок над перекладиной." },
  { id: "row", name: "Тяга штанги в наклоне", primary: ["lats", "traps"], secondary: ["biceps", "lowerback"], track: null,
    cue: "Спина ровная, тяните к поясу, локти вдоль корпуса." },
  { id: "deadlift", name: "Становая тяга", primary: ["lowerback", "glutes", "hamstrings"], secondary: ["traps", "forearms", "lats"], track: null,
    cue: "Гриф у голеней, спина нейтральна, толкайте пол ногами." },
  { id: "rdl", name: "Румынская тяга", primary: ["hamstrings", "glutes"], secondary: ["lowerback", "forearms"], track: null,
    cue: "Таз назад, колени слегка согнуты, гриф скользит по бёдрам." },
  { id: "bridge", name: "Ягодичный мост", primary: ["glutes"], secondary: ["hamstrings"], track: null,
    cue: "Пауза наверху, рёбра вниз, не прогибайте поясницу." },
  { id: "hyper", name: "Гиперэкстензия", primary: ["lowerback"], secondary: ["glutes", "hamstrings"], track: null,
    cue: "Без рывков, наверху корпус на одной линии с ногами." },
  { id: "shrug", name: "Шраги", primary: ["traps"], secondary: ["forearms"], track: null,
    cue: "Плечи прямо вверх к ушам, без вращения." },
  { id: "curl", name: "Сгибания на бицепс", primary: ["biceps"], secondary: ["forearms"], track: null,
    cue: "Локти прижаты, без раскачки корпусом." },
  { id: "dips", name: "Обратные отжимания от скамьи", primary: ["triceps"], secondary: ["chest", "shoulders"], track: null,
    cue: "Спина близко к скамье, локти назад, не разводите их." },
  { id: "skull", name: "Французский жим", primary: ["triceps"], secondary: [], track: null,
    cue: "Плечи неподвижны, работает только локоть." },
  { id: "plank", name: "Планка", primary: ["abs"], secondary: ["obliques", "shoulders"], track: null,
    cue: "Ягодицы напряжены, таз не провисает." },
  { id: "crunch", name: "Скручивания", primary: ["abs"], secondary: ["obliques"], track: null,
    cue: "Подъём за счёт пресса, а не рывка шеей." },
  { id: "sideplank", name: "Боковая планка", primary: ["obliques"], secondary: ["abs", "shoulders"], track: null,
    cue: "Плечо над локтем, тело одной линией." },
  { id: "calf", name: "Подъёмы на носки", primary: ["calves"], secondary: [], track: null,
    cue: "Полная амплитуда, пауза наверху и внизу." },
  { id: "carry", name: "Прогулка фермера", primary: ["forearms", "traps"], secondary: ["abs"], track: null,
    cue: "Тяжёлые гантели, плечи опущены, короткие ровные шаги." },
];

const byId = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));

// Greedy: cover every chosen muscle, prefer exercises the camera can count and that hit several chosen muscles.
export function planFor(selected, max = 5) {
  const want = new Set(selected), covered = new Set(), out = [];
  const score = (e) => e.primary.filter((m) => want.has(m) && !covered.has(m)).length * 3
    + e.secondary.filter((m) => want.has(m) && !covered.has(m)).length + (e.track ? 0.5 : 0);
  while (out.length < max && [...want].some((m) => !covered.has(m))) {
    const best = LIBRARY.filter((e) => !out.includes(e)).sort((a, b) => score(b) - score(a))[0];
    if (!best || score(best) < 1) break;
    out.push(best);
    best.primary.forEach((m) => covered.add(m));
  }
  return out;
}

// Sets of the last 7 days per muscle: 1 for a primary muscle, 0.5 for a secondary one.
const TRACK_TO_EX = Object.fromEntries(LIBRARY.filter((e) => e.track).map((e) => [e.track, e.id]));
export function weeklyLoad(sets, now = Date.now()) {
  const load = Object.fromEntries(Object.keys(MUSCLES).map((m) => [m, 0]));
  for (const s of sets) {
    if (now - s.ts > 7 * 864e5) continue;
    const e = byId[TRACK_TO_EX[s.exercise] || "bwsquat"];
    e.primary.forEach((m) => { load[m] += 1; });
    e.secondary.forEach((m) => { load[m] += 0.5; });
  }
  return load;
}
