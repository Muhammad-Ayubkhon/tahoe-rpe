// Voice commands with the browser's speech recognition (Chrome: webkitSpeechRecognition).
// Note: in Chrome the recognition runs on Google's servers, so the audio leaves the computer while
// commands are on. That is why the feature is off by default and asks before it starts.

const RU_NUM = { "шесть": 6, "семь": 7, "восемь": 8, "девять": 9, "десять": 10, "одиннадцать": 11, "двенадцать": 12, "тринадцать": 13,
  "четырнадцать": 14, "пятнадцать": 15, "шестнадцать": 16, "семнадцать": 17, "восемнадцать": 18, "девятнадцать": 19, "двадцать": 20 };
const EN_NUM = { six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };

// whole words only; JavaScript's \b does not understand Cyrillic, so words are delimited by spaces
const W = (alts) => new RegExp(`(?:^|\\s)(?:${alts})(?=\\s|$)`);
const RULES = [
  ["start", W("старт|начать|начинаем|начали|поехали|погнали|start|go|begin")],
  ["stop", W("стоп|хватит|закончил|закончить|закончили|финиш|все|stop|done|finish")],
  ["save", W("сохрани|сохранить|сохраняй|запиши|save|keep")],
  ["discard", W("удали|удалить|отмена|отменить|cancel|discard|delete")],
  ["rest", W("отдых|rest")],
  ["demo", W("демо|demo")],
];
const RATE = W("оценк[а-я]*|борг[а-я]*|rpe|rating|rate|score");

// "оценка пятнадцать", "15", "rating 14" → {cmd:"rate", value}; "стоп" → {cmd:"stop"}; else null.
export function parseCommand(text) {
  const t = ` ${String(text).toLowerCase().replace(/ё/g, "е").replace(/[.,!?]/g, " ")} `;
  const digits = t.match(/\b(\d{1,2})\b/);
  let n = digits ? +digits[1] : null;
  if (n == null) for (const [w, v] of Object.entries({ ...RU_NUM, ...EN_NUM })) if (t.includes(` ${w} `)) { n = v; break; }
  const rateWord = RATE.test(t);
  if (n != null && n >= 6 && n <= 20 && (rateWord || t.trim().split(/\s+/).length <= 2)) return { cmd: "rate", value: n };
  if (/не сохраня/.test(t)) return { cmd: "discard" };
  if (/пропусти|хватит отдыха|(^|\s)skip(\s|$)/.test(t)) return { cmd: "skip" };
  for (const [cmd, re] of RULES) if (re.test(t)) return { cmd };
  return null;
}

export function voiceSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

// Continuous listening that restarts itself (Chrome stops after silence).
export function createVoice({ lang = "ru-RU", onCommand, onHeard, onState }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  let rec = null, want = false, lastCmd = 0;
  const start = () => {
    rec = new SR();
    rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim();
        onHeard?.(text, e.results[i].isFinal);
        const c = parseCommand(text);
        // act on the first recognisable result; interim results make commands feel instant
        if (c && (e.results[i].isFinal || c.cmd !== "rate") && Date.now() - lastCmd > 1200) { lastCmd = Date.now(); onCommand?.(c, text); }
      }
    };
    rec.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { want = false; onState?.("denied"); } };
    rec.onend = () => { if (want) setTimeout(() => { try { start(); } catch (err) { /* already running */ } }, 250); else onState?.("off"); };
    rec.start(); onState?.("on");
  };
  return {
    start() { if (!want) { want = true; start(); } },
    stop() { want = false; try { rec?.stop(); } catch (e) { /* not running */ } },
    setLang(l) { lang = l; if (want) { try { rec?.stop(); } catch (e) { /* restart in onend */ } } },
  };
}
