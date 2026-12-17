// English interface. The app is written in Russian; in English mode every text node and the
// title / aria-label / placeholder attributes are translated as they appear (a MutationObserver),
// using exact phrases first, then patterns with numbers, then word-level replacements.
const KEY = "tahoe.lang";
let current = localStorage.getItem(KEY) === "en" ? "en" : "ru";
export const lang = () => current;
// Switch live, without a reload: the camera, the open view and an unsaved result all survive.
export function setLang(l) {
  if (l === current) return;
  current = l; localStorage.setItem(KEY, l);
  if (l === "en") enable(); else disable();
  dispatchEvent(new CustomEvent("langchange", { detail: l }));
}
export const speechLang = () => (lang() === "en" ? "en-US" : "ru-RU");

const EXACT = {
  // navigation, buttons, labels
  "ТРЕНИРОВКА": "TRAINING", "ИСТОРИЯ": "HISTORY", "ПРОГРЕСС": "PROGRESS", "ИНСТРУМЕНТЫ": "TOOLS", "ГИД": "GUIDE", "ПРОФИЛЬ": "PROFILE",
  "Тренировка": "Training", "История": "History", "Прогресс": "Progress", "Инструменты": "Tools", "Гид": "Guide",
  "УСТАНОВИТЬ": "INSTALL", "Установить как приложение": "Install as an app", "Language / Язык": "Language / Язык",
  "Профиль и настройки": "Profile and settings", "Боковая панель": "Side panel", "Состояние камеры": "Camera status",
  "Инструменты: 1ПМ, блины, разминка": "Tools: 1RM, plates, warm-up",
  "Камера выключена": "Camera is off", "Выключить камеру": "Turn camera off", "Камера выключена. Включите её снова или запустите демо-подход.": "Camera is off. Turn it on again or run a demo set.", "ВКЛЮЧИТЬ КАМЕРУ": "TURN ON CAMERA", "ДЕМО-ПОДХОД": "DEMO SET", "ВИДЕО-ФАЙЛ": "VIDEO FILE", "Разобрать записанное видео подхода (файл с телефона)": "Analyse a recorded set video (file from a phone)", "Загрузка модели позы…": "Loading the pose model…", "Не удалось загрузить модель позы": "Could not load the pose model", "Видео разобрано": "Video analysed", "Видео разбирается как приседания: только для них есть оценка модели": "The video is analysed as squats: the model only estimates squats",
  "Поставьте ноутбук на уровне пояса.": "Put the laptop at waist height.",
  "Встаньте под углом 45° в 2–3 м: видны голова и стопы.": "Stand at 45°, 2–3 m away: head and feet in view.",
  "Покажите 👍 в камеру — подход начнётся, 👎 — закончится.": "Show 👍 to the camera to start a set, 👎 to finish it.",
  "Видео не покидает компьютер. Демо-подход показывает работу без камеры на синтетическом человеке.": "Video never leaves the computer. The demo set shows the app working on a synthetic person, without a camera.",
  "Синтетический человек выполняет подход: проверка всего пути без камеры": "A synthetic person does a set: checks the whole pipeline without a camera",
  "ДЕМО · СИНТЕТИЧЕСКИЙ ЧЕЛОВЕК": "DEMO · SYNTHETIC PERSON", "ПРИГОТОВЬТЕСЬ": "GET READY",
  "Руки": "Arms", "Пальцы": "Fingers", "Корпус": "Torso", "Ноги": "Legs", "Стопы": "Feet", "Руки вверх": "Arms up",
  "Полный экран": "Full screen", "Режим зала: полный экран": "Gym mode: full screen", "Слушаю…": "Listening…",
  "ПОВТОРЕНИЯ": "REPS", "ПОВТ.": "REPS", "ФАЗА": "PHASE", "АМПЛИТУДА": "RANGE", "ГЛУБИНА": "DEPTH", "КОРПУС": "TORSO", "ТЕМП": "TEMPO",
  "СКОРОСТЬ": "VELOCITY", "ЛИНИЯ ТЕЛА": "BODY LINE", "УГОЛ КОЛЕНА": "KNEE ANGLE", "УГОЛ: КОЛЕНО": "ANGLE: KNEE", "УГОЛ: ЛОКОТЬ": "ANGLE: ELBOW",
  "СТОЯ": "STANDING", "ВВЕРХУ": "TOP", "ВНИЗ": "DOWN", "ВВЕРХ": "UP", "ПАУЗА": "PAUSE", "· ПОЛНАЯ": "· FULL",
  "Упражнение": "Exercise", "УПРАЖНЕНИЕ": "EXERCISE", "Программа": "Programme", "Вес, кг": "Weight, kg",
  "НАЧАТЬ ПОДХОД": "START SET", "ЗАКОНЧИТЬ ПОДХОД": "FINISH SET", "ОТМЕНА": "CANCEL", "ПРИМЕНИТЬ": "APPLY",
  "Сначала включите камеру.": "Turn on the camera first.", "Сначала включите камеру или запустите демо-подход.": "Turn on the camera or run the demo set first.",
  "+ КАМЕРА": "+ CAMERA", "+ ТОЧНОСТЬ": "+ ACCURACY", "+ ПАЛЬЦЫ": "+ FINGERS", "+ ЖЕСТЫ": "+ GESTURES", "+ УГЛЫ": "+ ANGLES",
  "+ ЗЕРКАЛО": "+ MIRROR", "+ ГОЛОС": "+ VOICE", "+ КОМАНДЫ": "+ COMMANDS", "+ ТЕМП": "+ TEMPO", "Стандарт": "Standard", "Высокая": "High",
  "Свободный": "Free", "Голосовые команды: «старт», «стоп», «оценка 15», «сохранить»": "Voice commands: “start”, “stop”, “rating 15”, “save”",
  "Подходов пока нет": "No sets yet", "Подходов сегодня нет": "No sets today", "ИТОГ ТРЕНИРОВКИ →": "WORKOUT SUMMARY →",
  "Приседания без веса": "Bodyweight squats", "Приседания со штангой": "Barbell squats", "Гоблет-присед": "Goblet squat",
  "Присед на маховике": "Flywheel squat", "Выпады": "Lunges", "Отжимания": "Push-ups",
  "ПРИСЕД": "SQUAT", "БЕЗ ВЕСА": "BODYWEIGHT", "СО ШТАНГОЙ": "BARBELL", "ГОБЛЕТ": "GOBLET", "МАХОВИК": "FLYWHEEL", "ВЫПАДЫ": "LUNGES",
  "НА МЕСТЕ": "STATIONARY", "ОТЖИМАНИЯ": "PUSH-UPS", "ОТ ПОЛА": "FROM THE FLOOR",
  "Свободная тренировка": "Free training", "3×10 · масса": "3×10 · hypertrophy", "5×5 · сила": "5×5 · strength",
  "3×15 · выносливость": "3×15 · endurance", "Пирамида 12-10-8": "Pyramid 12-10-8",
  // history / progress
  "ОТЧЁТ PDF": "PDF REPORT", "СКАЧАТЬ CSV": "DOWNLOAD CSV", "ОЧИСТИТЬ": "CLEAR", "Здесь появятся сохранённые подходы.": "Saved sets will appear here.",
  "ВРЕМЯ": "TIME", "ВЕС": "WEIGHT", "НЕПОЛНЫЕ": "PARTIAL", "МОДЕЛЬ": "MODEL", "ВАША": "YOURS", "КАЛИБР.": "CALIBR.", "ЗАМЕДЛЕНИЕ": "SLOWDOWN",
  "Удалить": "Delete", "ВАШ": "YOUR", "ПОДХОДОВ": "SETS", "ПОВТОРЕНИЙ": "REPS", "ВАША СРЕДНЯЯ ОЦЕНКА": "YOUR MEAN RATING",
  "ПОПРАВКА МОДЕЛИ": "MODEL OFFSET", "за всё время": "all time", "ваша оценка минус оценка модели": "your rating minus the model",
  "нужно 3 подхода с вашей оценкой": "needs 3 sets with your rating",
  "Регулярность": "Consistency", "Подходы по дням за 12 недель. Чем ярче клетка, тем больше подходов.": "Sets per day over 12 weeks. Brighter cell, more sets.",
  "Личные рекорды": "Personal records", "Лучший вес для упражнений с весом, иначе — больше всего повторений в подходе.": "Best weight for loaded exercises, otherwise most reps in a set.",
  "Достижения": "Achievements", "Награды за регулярность и честную работу — не за рекордный вес любой ценой.": "Rewards for consistency and honest work, not for record weight at any cost.",
  "Эксперимент: помогает ли калибровка?": "Experiment: does calibration help?",
  "Наш проект показал, что модель не знает, на каком уровне шкалы человек ставит оценки. Здесь проверяется ответ на это на ваших же подходах: для каждого подхода начиная с четвёртого три оценки строятся только по предыдущим подходам и сравниваются с вашей оценкой.":
    "Our project showed that the model cannot know at which level of the scale a person rates. This panel tests the fix on your own sets: for every set from the fourth on, three estimates are built only from earlier sets and compared with your rating.",
  "ЭКСПОРТ ДЛЯ ЭКСПЕРИМЕНТА": "EXPORT FOR EXPERIMENT", "СПОСОБ": "METHOD", "СРЕДНЯЯ ОШИБКА, БАЛЛЫ": "MEAN ERROR, POINTS", "ЧТО ЭТО": "WHAT IT IS",
  "Модель": "Model", "Модель + калибровка": "Model + calibration", "Ваша средняя оценка до этого подхода": "Your mean rating before this set",
  "как в нашем проекте, для нового человека": "as in our project, for a new person", "поправка по вашим прошлым оценкам": "offset from your earlier ratings",
  "без камеры: просто ваше среднее": "no camera: just your mean",
  "Усилие по подходам": "Effort per set", "Ваша оценка по Боргу, оценка модели и оценка после персональной калибровки.": "Your Borg rating, the model estimate and the estimate after personal calibration.",
  "Замедление подъёма": "Ascent slowdown", "Насколько дольше вы вставали в последней трети подхода, чем в первой.": "How much longer you took to stand up in the last third of the set than in the first.",
  "Объём по дням": "Volume per day", "Повторения за день; для подходов с весом — тоннаж (вес × повторения).": "Reps per day; for loaded sets, tonnage (weight × reps).",
  "Ваша оценка": "Your rating", "С калибровкой": "Calibrated", "целевая зона": "target zone", "Оценки усилия по подходам": "Effort ratings per set",
  "больше 15% — заметное утомление": "over 15%: clear fatigue", "темп стабилен": "steady tempo", "Пока нет данных.": "No data yet.",
  "Нужно хотя бы 2 сохранённых подхода.": "Needs at least 2 saved sets.",
  "Это демо-профиль: все подходы синтетические, вымышленного человека. В экспорт эксперимента они не попадают.": "This is a demo profile: all sets are synthetic, of a fictional person. They are never exported for the experiment.",
  "Рекорды появятся после первых подходов.": "Records appear after the first sets.", "Получено": "Unlocked",
  // tools
  "ЗАЛА": "", "Максимум на 1 раз (1ПМ)": "One-rep max (1RM)", "1ПМ ≈": "1RM ≈", "ИЗ ИСТОРИИ": "FROM HISTORY", "Лучший подход из истории": "Best set from history",
  "По весу и числу повторений в подходе до отказа или почти до отказа. Формулы Эпли и Бжицки; после 12 повторений оценка грубая.": "From the weight and reps of a set taken to or near failure. Epley and Brzycki formulas; above 12 reps the estimate is rough.",
  "Повторений": "Reps", "% 1ПМ": "% 1RM", "ОБЫЧНО ПОВТОРЕНИЙ": "TYPICAL REPS", "ДЛЯ ЧЕГО": "PURPOSE",
  "Блины на штангу": "Plate calculator", "Нужный вес, кг": "Target weight, kg", "Гриф": "Bar",
  "Сколько повесить на каждую сторону. Олимпийский гриф 20 кг, женский 15 кг, замки не учитываются.": "What to load on each side. Olympic bar 20 kg, women's bar 15 kg, collars not counted.",
  "Разминка": "Warm-up", "Рабочий вес, кг": "Working weight, kg", "Повторений в рабочем": "Reps in working set", "ИЗ ТРЕНИРОВКИ": "FROM TRAINING",
  "Вес с экрана тренировки": "Weight from the training screen", "ПОДХОД": "SET", "ПОВТ": "REPS", "НА СТОРОНУ": "PER SIDE", "Рабочий": "Working",
  "Подводящие подходы к рабочему весу: от пустого грифа к ~85%, с падающим числом повторений, чтобы не устать до рабочих подходов.": "Ramp-up sets to the working weight: from the empty bar to ~85%, with fewer reps each time, so you are fresh for the work sets.",
  "Расчётный 1ПМ по истории": "Estimated 1RM over time", "Лучший расчётный максимум за каждый тренировочный день. Растёт — значит, программа работает.": "Best estimated max per training day. Going up means the programme works.",
  "Расчётный 1ПМ, кг": "Estimated 1RM, kg",
  // guide
  "КАК ЭТО": "HOW IT", "Как встать": "How to stand", "Жесты": "Gestures", "Шкала Борга 6–20": "Borg scale 6–20", "Наша модель": "Our model",
  "Честно о точности": "Honest accuracy", "Скорость и техника": "Velocity and technique",
  "Под углом примерно 45° к камере: так видны обе руки и обе ноги.": "About 45° to the camera, so both arms and both legs are visible.",
  "2–3 метра от камеры, в кадре голова и стопы. Для отжиманий — боком.": "2–3 metres from the camera, head and feet in view. Side-on for push-ups.",
  "Ровный свет спереди, облегающая одежда.": "Even light from the front, close-fitting clothes.", "Все метки под видео должны гореть белым.": "All chips under the video should light up.",
  "👍 большой палец вверх, держать ~0,7 с — отсчёт и подход.": "👍 thumb up, hold ~0.7 s: countdown and set.",
  "👎 палец вниз — подход закончится и уйдёт в модель; во время отсчёта — отмена.": "👎 thumb down: the set ends and goes to the model; during the countdown it cancels.",
  "На экране результата: 👍 — сохранить, 👎 — не сохранять.": "On the result screen: 👍 saves, 👎 discards.",
  "Руки над головой тоже работают; пробел и кнопка — если стоите рядом.": "Arms above the head work too; Space and the button if you are close.",
  "Основа приложения — проект Team Tahoe. Скелет переводится в координаты тела и масштабируется по длине ноги. Приседания находятся по движению таза, а подход делится на ранние и поздние трети. Четыре модели (поза или движение × ранние или поздние повторения) обучены на 133 подходах 12 участников датасета PERSIST. Поэтому оценка RPE есть только для приседаний.":
    "The app is built on the Team Tahoe project. The skeleton is converted to body coordinates and scaled by leg length. Squats are found from pelvis motion, and the set is split into early and late thirds. Four models (posture or motion × early or late reps) were trained on 133 sets from 12 participants of the PERSIST dataset. That is why the RPE estimate exists only for squats.",
  "Для нового человека модель ошибается в среднем на 1,8 балла и почти не лучше средней оценки: люди по-разному пользуются шкалой. Поэтому приложение учится на ваших оценках: после трёх подходов с вашей оценкой появляется калибровка, а раздел «Прогресс» показывает, помогает ли она именно вам. Это не медицинский прибор.":
    "For a new person the model is off by 1.8 points on average and is hardly better than the mean rating: people use the scale differently. So the app learns from your ratings: after three rated sets a calibration appears, and the Progress page shows whether it helps you. This is not a medical device.",
  "Скорость подъёма — пиковая скорость таза (у отжиманий — плеч) в длинах ноги или руки в секунду. Когда она падает на заданный процент от лучших первых повторений, приложение предлагает закончить подход: это стандартный приём в силовом тренинге, и он согласуется с нашим выводом о замедлении к концу подхода.":
    "Ascent velocity is the peak speed of the pelvis (shoulders for push-ups) in leg or arm lengths per second. When it drops by the set percentage from the best first reps, the app suggests ending the set: a standard strength-training method that agrees with our finding of slowing down towards the end of a set.",
  // result
  "Модель анализирует подход…": "The model is analysing the set…", "РЕЗУЛЬТАТ ПОДХОДА": "SET RESULT", "ОЦЕНКА МОДЕЛИ": "MODEL ESTIMATE",
  "ВАША ОЦЕНКА ПО БОРГУ": "YOUR BORG RATING", "Насколько тяжело было? Выберите число.": "How hard was it? Pick a number.",
  "Поставьте свою оценку, чтобы получить совет по нагрузке.": "Rate the set to get load advice.",
  "Повтор повторения": "Rep replay", "Анимация скелета выбранного повторения": "Skeleton animation of the selected rep",
  "Только скелет, без видео. Красным отмечены повторения с замечаниями; по умолчанию показано самое слабое.": "Skeleton only, no video. Reps with issues are red; the weakest is shown first.",
  "СРАВНИТЬ С ЛУЧШИМ": "COMPARE WITH BEST", "выбранное": "selected", "лучшее повторение (по фазе движения)": "best rep (aligned by movement phase)",
  "Темп каждого повторения": "Tempo of each rep", "НЕ СОХРАНЯТЬ": "DISCARD", "СОХРАНИТЬ И ОТДЫХ": "SAVE & REST", "СОХРАНИТЬ": "SAVE",
  "Ранние · поза": "Early · posture", "Поздние · поза": "Late · posture", "Ранние · движение": "Early · motion", "Поздние · движение": "Late · motion",
  "ПОЛНАЯ АМПЛИТУДА": "FULL RANGE", "ПОТЕРЯ СКОРОСТИ": "VELOCITY LOSS", "самая нижняя точка": "lowest point", "все повторения полные": "all reps full",
  "без замечаний": "no issues", "последнее повторение к лучшим первым": "last rep vs best first reps", "полная амплитуда": "full range",
  "Высота столбика — время повторения: внизу спуск, сверху подъём. Синим — ранняя треть подхода, белым — поздняя.": "Bar height is rep time: descent at the bottom, ascent on top. Blue: early third of the set, white: late third.",
  "Высота столбика — время повторения: внизу спуск, сверху подъём. Повторения найдены моделью по движению таза; синим — ранняя треть, белым — поздняя.": "Bar height is rep time: descent at the bottom, ascent on top. Reps were found by the model from pelvis motion; blue: early third, white: late third.",
  "Высота столбика — время повторения: внизу опускание, сверху подъём. Синим — первая треть подхода, белым — последняя.": "Bar height is rep time: lowering at the bottom, rising on top. Blue: first third of the set, white: last third.",
  "Оценка модели есть только для приседаний: модель обучена на приседаниях из PERSIST. Для этого упражнения — счёт, техника, темп и скорость.": "The model estimate exists only for squats: the model was trained on PERSIST squats. For this exercise: counting, technique, tempo and velocity.",
  // rest, summary, profile
  "ОТДЫХ": "REST", "СТОП": "STOP", "ИТОГ ТРЕНИРОВКИ": "WORKOUT SUMMARY", "ОТЛИЧНАЯ РАБОТА": "GREAT WORK", "КОПИРОВАТЬ ТЕКСТ": "COPY TEXT", "СКАЧАТЬ КАРТИНКУ": "DOWNLOAD IMAGE",
  "НАСТРОЙКИ": "SETTINGS", "Кто тренируется": "Who is training", "+ НОВЫЙ": "+ NEW", "УДАЛИТЬ": "DELETE", "+ ДЕМО-ПРОФИЛЬ": "+ DEMO PROFILE",
  "Профиль вымышленного человека с 4 неделями тренировок": "A fictional person's profile with 4 weeks of training",
  "Имя": "Name", "Ваше имя": "Your name", "Целевая зона, от": "Target zone, from", "до": "to", "Отдых по умолчанию, с": "Default rest, s",
  "Обратный отсчёт, с": "Countdown, s", "Порог потери скорости, %": "Velocity loss threshold, %",
  "Автостоп: закончить подход при потере скорости или по цели программы": "Auto-stop: end the set on velocity loss or at the programme target",
  "Все данные хранятся только в этом браузере. Видео никуда не отправляется: на локальный сервер уходят только координаты суставов готового подхода.": "All data stay in this browser. Video is never sent anywhere: only the joint coordinates of a finished set go to the local server.",
  "Закрыть": "Close", "Без имени": "No name", "Алекс": "Alex",
  // Borg
  "Никакого напряжения": "No exertion at all", "Чрезвычайно легко": "Extremely light", "Очень легко": "Very light", "Легко": "Light",
  "Довольно тяжело": "Somewhat hard", "Тяжело": "Hard", "Очень тяжело": "Very hard", "Чрезвычайно тяжело": "Extremely hard", "Максимальное усилие": "Maximal exertion",
  // toasts, cues, speech
  "Подход сохранён": "Set saved", "Подход сохранён. Ставьте оценку — на ней работает калибровка.": "Set saved. Add your rating: calibration learns from it.",
  "Подход удалён": "Set deleted", "Профиль сохранён": "Profile saved", "Профиль удалён": "Profile deleted", "Сначала закончите подход": "Finish the set first",
  "Камера переключена": "Camera switched", "Не удалось переключить камеру": "Could not switch camera", "Загружаю модель позы…": "Loading the pose model…",
  "Загружаю модель рук…": "Loading the hand model…", "Высокая точность включена": "High accuracy on", "Стандартная точность": "Standard accuracy",
  "Полный экран недоступен": "Full screen not available", "Последний профиль удалить нельзя": "The last profile cannot be deleted",
  "Программа на сегодня выполнена — отличная работа": "Today's programme done: great work", "Пока нечего печатать": "Nothing to print yet",
  "Текст итога скопирован": "Summary copied", "Не удалось скопировать": "Could not copy", "На экране тренировки вес не указан": "No weight on the training screen",
  "В истории нет подходов с весом для этого упражнения": "No loaded sets of this exercise in the history",
  "Демо-подход — приседания: только для них есть оценка модели": "The demo set is squats: only they have a model estimate",
  "Для этого упражнения — счёт, техника и скорость, без оценки модели": "For this exercise: counting, technique and velocity, no model estimate",
  "Нет подходов приседаний с оценкой модели": "No squat sets with a model estimate", "Нет настоящих подходов: демо-профили в экспорт не входят": "No real sets: demo profiles are not exported",
  "Зеркало включено": "Mirror on", "Зеркало выключено": "Mirror off", "Голос включён": "Voice on", "Голос выключен": "Voice off",
  "Пальцы отслеживаются": "Fingers tracked", "Пальцы выключены — быстрее": "Fingers off: faster", "Углы суставов на экране": "Joint angles shown", "Углы скрыты": "Angles hidden",
  "Жесты включены: 👍 — начать, 👎 — закончить (или руки над головой)": "Gestures on: 👍 start, 👎 finish (or arms above the head)", "Жесты выключены": "Gestures off",
  "Глубже": "Deeper", "Ниже": "Lower", "Медленнее": "Slower", "Грудь выше": "Chest up", "Корпус ровнее": "Torso upright", "Держите тело ровно": "Keep your body straight",
  "Цель выполнена": "Target reached", "Медленнее вниз": "Slower down", "Начали": "Go", "Стоп": "Stop", "Десять секунд": "Ten seconds",
  "Новый личный рекорд": "New personal record", "Программа выполнена": "Programme complete",
  "Отдых окончен. Покажите палец вверх, чтобы начать подход.": "Rest is over. Show a thumb up to start the set.", "Отдых окончен. Следующий подход.": "Rest is over. Next set.",
  "Отменено.": "Cancelled.", "Человек не найден: отойдите, чтобы было видно всё тело": "No person found: step back so your whole body is visible",
  "Стопы не в кадре: отойдите дальше": "Feet out of view: step back", "Голова обрезана: отойдите или опустите камеру": "Head cut off: step back or lower the camera",
  "👍 Начать подход": "👍 Start set", "👎 Закончить подход": "👎 Finish set", "👎 Отменить отсчёт": "👎 Cancel countdown", "👍 Сохранить подход": "👍 Save set",
  "👎 Не сохранять": "👎 Discard", "Начать подход": "Start set", "Закончить подход": "Finish set",
  "Голосовые команды включены": "Voice commands on", "Голосовые команды выключены": "Voice commands off",
  "Микрофон недоступен": "Microphone not available", "Этот браузер не поддерживает распознавание речи": "This browser does not support speech recognition",
  "Приложение установлено": "App installed", "Темп свободный": "Free tempo", "Живой счётчик не нашёл полных повторений.": "The live counter found no full reps.",
  "ЭТО ЛУЧШЕЕ · СРАВНЕНИЕ С ДРУГИМ": "THIS IS THE BEST · COMPARED WITH ANOTHER",
  "Голосовые команды: «старт», «стоп», «оценка 15», «сохранить», «отмена», «отдых».\n\nВнимание: в Chrome распознавание речи работает на серверах Google — пока команды включены, звук с микрофона уходит туда. Видео и данные тренировок по-прежнему остаются на компьютере.\n\nВключить?":
    "Voice commands: “start”, “stop”, “rating 15”, “save”, “cancel”, “rest”.\n\nNote: in Chrome speech recognition runs on Google's servers, so while commands are on, microphone audio is sent there. Video and training data still stay on the computer.\n\nTurn on?",
};

// patterns with numbers and names (whole text)
// 3D muscle picker
Object.assign(EXACT, {
  "Усталость по подходам сегодня": "Fatigue across today's sets",
  "Этот подход в сравнении с первым подходом упражнения сегодня. Прогноз — по тренду ваших оценок за день; это подсказка, а не проверенная модель.": "This set compared with today's first set of the exercise. The forecast follows the trend of today's ratings; it is a hint, not a validated model.",
  "СВЕЖИЙ": "FRESH", "УСТАЛОСТЬ НАРАСТАЕТ": "FATIGUE BUILDING", "НАКОПИЛАСЬ УСТАЛОСТЬ": "FATIGUED", "база": "base",
  "Следующий подход ≈": "Next set ≈", "по Боргу": "on the Borg scale", "Прогноз появится, когда у подходов будут оценки.": "The forecast appears once sets have ratings.",
  "Полоса — пиковая скорость подъёма · % — к подходу 1 · время подъёма · оценка": "Bar: peak lifting speed · %: vs set 1 · ascent time · rating",
  "Вес менялся — сравнение скорости грубое.": "The weight changed, so the speed comparison is rough.",
  "Следующий подход, скорее всего, выйдет за целевую зону. Снизьте вес на 5–10% или закончите упражнение.": "The next set will probably go above the target zone. Lower the weight by 5–10% or finish the exercise.",
  "Накопилась усталость. Отдохните дольше обычного или снизьте вес.": "Fatigue has built up. Rest longer than usual or lower the weight.",
  "Усталость нарастает. Следующий подход будет тяжелее: увеличьте отдых.": "Fatigue is building. The next set will be harder: rest longer.",
  "Первые признаки усталости. Можно продолжать с тем же весом.": "First signs of fatigue. You can continue with the same weight.",
  "Признаков усталости нет, и нагрузка ниже цели — можно добавить вес.": "No signs of fatigue and the load is below target: you can add weight.",
  "Признаков усталости нет — темп и скорость как в первом подходе.": "No signs of fatigue: tempo and speed match the first set.",
  "Все упражнения": "All exercises", "подходов": "sets", "повторений": "reps", "тоннаж": "tonnage", "средняя оценка": "mean rating",
  "тренировочных дней": "training days", "Пока пусто": "Nothing yet",
  "Здесь появятся сохранённые подходы. Начните с тренировки или запустите демо-подход.": "Saved sets appear here. Start a workout or run a demo set.",
  "Время": "Time", "Упражнение": "Exercise", "Вес": "Weight", "Повт.": "Reps", "Неполные": "Partial", "Модель": "Model", "Ваша": "Yours",
  "Калибр.": "Calibr.", "Замедление": "Slowdown", "Удалить подход": "Delete set", "ОТМЕНИТЬ": "UNDO", "демо": "demo",
  "Камера": "Camera", "Точность": "Accuracy", "Углы": "Angles", "Зеркало": "Mirror", "Голос": "Voice", "Команды": "Commands",
  "Настройки камеры и подсказок": "Camera and cue settings",
  "Загружаю Python в браузер (один раз, ~15 МБ)…": "Loading Python into the browser (once, ~15 MB)…", "Считаю признаки и модели…": "Computing features and models…",
  "Нет сети: модели загружаются из интернета при первом анализе.": "No network: the models download from the internet on the first analysis.",
  "МЫШЦЫ": "MUSCLES", "Мышцы": "Muscles", "Мышцы: 3D-модель и план": "Muscles: 3D model and plan",
  "Загрузка 3D-модели…": "Loading the 3D model…", "СПЕРЕДИ": "FRONT", "СЗАДИ": "BACK", "НАГРУЗКА ЗА НЕДЕЛЮ": "WEEKLY LOAD", "СБРОСИТЬ": "CLEAR",
  "Подсветка по подходам за последние 7 дней": "Shade by sets in the last 7 days",
  "Тяните, чтобы повернуть. Нажмите на мышцу, чтобы выбрать её.": "Drag to rotate. Click a muscle to select it.",
  "Что качаем": "What we train", "План на сегодня": "Today's plan",
  "Нажмите на мышцы на модели или в списке — здесь появится план.": "Click muscles on the model or in the list, and a plan appears here.",
  "КАМЕРА СЧИТАЕТ": "CAMERA COUNTS", "НАЧАТЬ С КАМЕРОЙ": "START WITH CAMERA",
  "Чем светлее мышца, тем больше подходов на неё за 7 дней": "The lighter the muscle, the more sets it got in 7 days",
  "3D недоступно в этом браузере (нужен WebGL). Выберите мышцы списком справа.": "3D is not available in this browser (WebGL needed). Pick muscles from the list.",
  "Грудь": "Chest", "Плечи": "Shoulders", "Бицепс": "Biceps", "Трицепс": "Triceps", "Предплечья": "Forearms", "Пресс": "Abs",
  "Косые мышцы": "Obliques", "Трапеции": "Traps", "Широчайшие": "Lats", "Поясница": "Lower back", "Ягодицы": "Glutes",
  "Квадрицепсы": "Quads", "Бицепс бедра": "Hamstrings", "Икры": "Calves",
  "Приседания со штангой": "Barbell squats", "Приседания без веса": "Bodyweight squats", "Гоблет-присед": "Goblet squat", "Выпады": "Lunges",
  "Отжимания": "Push-ups", "Жим лёжа": "Bench press", "Жим стоя": "Overhead press", "Махи гантелями в стороны": "Lateral raises",
  "Подтягивания": "Pull-ups", "Тяга штанги в наклоне": "Bent-over row", "Становая тяга": "Deadlift", "Румынская тяга": "Romanian deadlift",
  "Ягодичный мост": "Glute bridge", "Гиперэкстензия": "Back extension", "Шраги": "Shrugs", "Сгибания на бицепс": "Biceps curls",
  "Обратные отжимания от скамьи": "Bench dips", "Французский жим": "Skull crushers", "Планка": "Plank", "Скручивания": "Crunches",
  "Боковая планка": "Side plank", "Подъёмы на носки": "Calf raises", "Прогулка фермера": "Farmer's walk",
  "Колени по линии носков, спина нейтральна, бедро до параллели.": "Knees track the toes, neutral back, thighs to parallel.",
  "Вес на всей стопе, руки вперёд для баланса.": "Weight on the whole foot, arms forward for balance.",
  "Гиря или гантель у груди, локти между коленями внизу.": "Kettlebell or dumbbell at the chest, elbows between the knees at the bottom.",
  "Шаг достаточно длинный, заднее колено почти касается пола.": "A long enough step, the back knee almost touches the floor.",
  "Тело одной линией, локти под 45° к корпусу.": "Body in one line, elbows at 45° to the torso.",
  "Лопатки сведены, штанга опускается к нижней части груди.": "Shoulder blades pinched, the bar comes down to the lower chest.",
  "Ягодицы и пресс напряжены, гриф идёт вертикально над серединой стопы.": "Glutes and abs tight, the bar travels straight over mid-foot.",
  "Лёгкий вес, локти чуть согнуты, до уровня плеч.": "Light weight, elbows slightly bent, up to shoulder height.",
  "Начинайте движение лопатками, подбородок над перекладиной.": "Start with the shoulder blades, chin over the bar.",
  "Спина ровная, тяните к поясу, локти вдоль корпуса.": "Flat back, pull to the waist, elbows along the body.",
  "Гриф у голеней, спина нейтральна, толкайте пол ногами.": "Bar close to the shins, neutral back, push the floor away.",
  "Таз назад, колени слегка согнуты, гриф скользит по бёдрам.": "Hips back, knees soft, the bar slides along the thighs.",
  "Пауза наверху, рёбра вниз, не прогибайте поясницу.": "Pause at the top, ribs down, do not arch the lower back.",
  "Без рывков, наверху корпус на одной линии с ногами.": "No jerking, at the top the torso is in line with the legs.",
  "Плечи прямо вверх к ушам, без вращения.": "Shoulders straight up to the ears, no rolling.",
  "Локти прижаты, без раскачки корпусом.": "Elbows tucked, no swinging.",
  "Спина близко к скамье, локти назад, не разводите их.": "Back close to the bench, elbows go back, not out.",
  "Плечи неподвижны, работает только локоть.": "Upper arms still, only the elbow moves.",
  "Ягодицы напряжены, таз не провисает.": "Glutes tight, hips do not sag.",
  "Подъём за счёт пресса, а не рывка шеей.": "Lift with the abs, not by yanking the neck.",
  "Плечо над локтем, тело одной линией.": "Shoulder over the elbow, body in one line.",
  "Полная амплитуда, пауза наверху и внизу.": "Full range, pause at the top and bottom.",
  "Тяжёлые гантели, плечи опущены, короткие ровные шаги.": "Heavy dumbbells, shoulders down, short even steps.",
});

const PATTERNS = [
 [/^Разрешите камеру в браузере \(значок в адресной строке; на телефоне — настройки сайта\)\. Браузер не даёт камеру: откройте сайт по https:\/\/ \(на телефоне http:\/\/ не работает\)\.$/, "Allow the camera in the browser (address-bar icon; on a phone: site settings). The browser gives no camera: open the site over https:// (http:// does not work on a phone)."],
 [/^Разрешите камеру в браузере \(значок в адресной строке; на телефоне — настройки сайта\)\. ?(.*)$/, "Allow the camera in the browser (address-bar icon; on a phone: site settings). $1"],
 [/^Разбор видео «(.+)» \(×0\.5\)\. Подход закончится сам в конце ролика\.$/, "Analysing video “$1” (×0.5). The set ends by itself at the end of the clip."], [/^Видео не открылось: (.+)$/, "The video did not open: $1"],
  [/^(\d+) повторений$/i, "$1 reps"], [/^(\d+) ПОВТОРЕНИЙ$/, "$1 REPS"], [/^(\d+) ПОВТОРЕНИЯ$/, "$1 REPS"], [/^(\d+) ПОВТОРЕНИЕ$/, "$1 REP"],
  [/^· ([\d.]+) С$/, "· $1 S"], [/^Отдых (\d+:\d+)$/, "Rest $1"], [/^ПОДХОД (\d+) · СЕГОДНЯ · ОЦЕНКА RPE$/, "SET $1 · TODAY · RPE ESTIMATE"],
  [/^ПОДХОД (\d+) · СЕГОДНЯ · СЧЁТ И ТЕХНИКА$/, "SET $1 · TODAY · COUNT & TECHNIQUE"],
  [/^Между «(.+)» и «(.+)»$/, (m, a, b) => `Between “${tr(a)}” and “${tr(b)}”`],
  [/^(\d+) — (.+)$/, (m, n, t) => `${n} — ${tr(t)}`],
  [/^Скорость упала на (\d+)% — можно заканчивать$/, "Velocity dropped by $1%: you can stop"],
  [/^Скорость упала на (\d+) процентов$/, "Velocity dropped by $1 percent"],
  [/^Профиль: (.+)$/, (m, n) => `Profile: ${tr(n)}`], [/^Создан профиль «(.+)»$/, "Profile “$1” created"],
  [/^Достижение: (.+)$/, (m, n) => `Achievement: ${tr(n)}`], [/^Достижение\. (.+)$/, (m, n) => `Achievement. ${tr(n)}`],
  [/^Вес (.+) кг$/, "Weight $1 kg"], [/^Темп (.+): метроном во время подхода$/, "Tempo $1: metronome during the set"],
  [/^СРАВНЕНИЕ С ЛУЧШИМ \(№(\d+)\)$/, "COMPARED WITH BEST (#$1)"], [/^Услышано: (.+)$/, "Heard: $1"],
  [/^Схема из программы «(.+)»\. Упражнения с меткой «камера» можно сразу начать\.$/, (m, n) => `Scheme from the “${tr(n)}” programme. Exercises marked “camera” can start right away.`],
  [/^(\d+) подх\. · (\d+) повт\.(?: · ([\d\u00a0 ,]+) кг)?$/, (m, a, b, c) => `${a} sets · ${b} reps${c ? ` · ${c} kg` : ""}`],
  [/^ПОКАЗАТЬ ЕЩЁ \((\d+) ДН\.\)$/, "SHOW MORE ($1 DAYS)"],
  [/^Упражнение: (.+)$/, (m, n) => `Exercise: ${tr(n)}`],
  [/^Демо-профиль «Алекс»: (\d+) синтетических подходов за 4 недели$/, "Demo profile “Alex”: $1 synthetic sets over 4 weeks"],
];

// word and phrase replacements for composite strings (longest first)
const WORDS = [
  ["Сегодня:", "Today:"], ["подх.", "sets"], ["повт.", "reps"], ["ПОВТ.", "REPS"], ["подход", "set"], ["из", "of"], ["цель", "target"], ["зона", "zone"],
  ["выполнено", "done"], ["доп.", "extra"], ["отличная работа", "great work"], ["целевая зона", "target zone"], ["Свободная тренировка", "Free training"],
  ["В прошлый раз", "Last time"], ["сегодня", "today"], ["в целевой зоне", "in the target zone"], ["было легко", "felt light"], ["чуть ниже цели", "slightly below target"],
  ["было тяжело — держите вес", "felt hard: keep the weight"], ["было слишком тяжело", "felt too hard"], ["Подход", "Set"], ["кг", "kg"], ["т", "t"],
  ["тренировочных дней", "training days"], ["подходов с оценкой", "rated sets"], ["Серия:", "Streak:"], ["недель подряд", "weeks in a row"], ["недели подряд", "weeks in a row"],
  ["неделя подряд", "week in a row"], ["на этой неделе тренировок:", "workouts this week:"], ["на прошлой —", "last week:"], ["новый", "new"],
  ["полный", "full"], ["неполный", "partial"], ["ровно", "straight"], ["наклон", "lean"], ["провис", "sag"], ["скорость", "velocity"], ["с", "s"],
  ["не дошли до", "did not reach"], ["с замечанием", "with an issue"], ["Повторение", "Rep"], ["Колено в нижней точке:", "Knee at the bottom:"],
  ["Локоть в нижней точке:", "Elbow at the bottom:"], ["полная амплитуда", "full range"], ["Корпус:", "Torso:"], ["Линия тела:", "Body line:"], ["в норме", "fine"],
  ["замечание", "issue"], ["Время", "Time"], ["от лучших первых", "vs the best first reps"], ["МИН. УГОЛ · КОЛЕНО", "MIN. ANGLE · KNEE"], ["МИН. УГОЛ · ЛОКОТЬ", "MIN. ANGLE · ELBOW"],
  ["Калибровка появится после 3 подходов с вашей оценкой (сейчас", "Calibration appears after 3 sets with your rating (now"],
  ["Средняя оценка в обучающих данных —", "Mean rating in the training data:"], ["для нового человека модель обычно близка к ней.", "for a new person the model is usually close to it."],
  ["С вашей калибровкой:", "With your calibration:"], ["поправка", "offset"], ["по", "from"], ["вашим оценкам", "of your ratings"],
  ["Подъём в последней трети:", "Ascent in the last third:"], ["против", "vs"], ["в первой", "in the first"], ["Заметное замедление — признак утомления.", "Clear slowdown: a sign of fatigue."],
  ["К концу подхода вы ускорились.", "You sped up towards the end."], ["Темп почти не изменился.", "Tempo barely changed."],
  ["Живой счётчик насчитал", "The live counter counted"], ["модель по движению таза —", "the model from pelvis motion:"],
  ["Легко.", "Light."], ["В следующем подходе можно добавить вес или 2–3 повторения.", "Next set you can add weight or 2–3 reps."],
  ["Чуть ниже цели.", "Slightly below target."], ["Можно немного добавить нагрузку.", "You can add a little load."], ["В целевой зоне.", "In the target zone."],
  ["Сохраните вес и число повторений.", "Keep the weight and reps."], ["Тяжело.", "Hard."], ["Сохраните вес и отдохните подольше.", "Keep the weight and rest longer."],
  ["Очень тяжело.", "Very hard."], ["Снизьте вес или закончите упражнение на сегодня.", "Lower the weight or finish this exercise for today."],
  ["Больше половины повторений были неполными: сначала добейтесь амплитуды, потом добавляйте вес.", "More than half the reps were partial: get the range first, then add weight."],
  ["по вашей оценке", "from your rating"], ["по калиброванной оценке модели", "from the calibrated model estimate"],
  ["Новый рекорд:", "New record:"], ["1ПМ", "1RM"], ["Лучший подход:", "Best set:"], ["Экспортировано", "Exported"], ["подходов", "sets"], ["демо-профили пропущены:", "demo profiles skipped:"],
  ["На каждую сторону:", "Per side:"], ["Итого", "Total"], ["Только гриф:", "Bar only:"], ["Точно не собрать: получится", "Cannot load exactly: you get"],
  ["Меньше веса грифа", "Less than the bar"], ["по подходу", "from set"], ["это и есть максимум", "this is the max"], ["после 12 повторений оценка грубая", "above 12 reps the estimate is rough"],
  ["сила, 1–3 повт.", "strength, 1–3 reps"], ["сила, 3–6 повт.", "strength, 3–6 reps"], ["масса, 6–12 повт.", "hypertrophy, 6–12 reps"], ["выносливость, техника", "endurance, technique"],
  ["пустой гриф", "empty bar"], ["гриф", "bar"], ["Было", "Was"], ["стало", "now"], ["за", "over"], ["тренировок", "workouts"],
  ["Нужно хотя бы 2 дня с подходами с весом в этом упражнении.", "Needs at least 2 days with loaded sets of this exercise."],
  ["Лучше всего на ваших данных:", "Best on your data:"], ["Калибровка снизила ошибку модели на", "Calibration lowered the model error by"], ["балла", "points"],
  ["Калибровка пока не помогла.", "Calibration has not helped yet."], ["Подходов в сравнении:", "Sets compared:"], ["это мало, вывод предварительный.", "too few, the conclusion is preliminary."],
  ["Нужно минимум 4 подхода приседаний с вашей оценкой (сейчас", "Needs at least 4 squat sets with your rating (now"], ["Ставьте оценку после каждого подхода.", "Rate every set."],
  ["Первый подход", "First set"], ["Сохраните первый подход", "Save your first set"], ["10 тренировок", "10 workouts"], ["Тренируйтесь в 10 разных дней", "Train on 10 different days"],
  ["1000 повторений", "1000 reps"], ["Всего повторений за всё время", "Total reps of all time"], ["10 тонн", "10 tonnes"], ["Суммарный тоннаж: вес × повторения", "Total tonnage: weight × reps"],
  ["Месяц без пропусков", "A month without gaps"], ["4 недели подряд хотя бы с одной тренировкой", "4 weeks in a row with at least one workout"], ["Честная шкала", "Honest scale"],
  ["20 подходов с вашей оценкой по Боргу — на них учится калибровка", "20 sets with your Borg rating: calibration learns from them"], ["Чистая техника", "Clean technique"],
  ["25 подходов без неполных повторений и замечаний", "25 sets without partial reps or issues"], ["Присед 80+", "Squat 80+"], ["Расчётный 1ПМ в приседе 80 кг и больше", "Estimated squat 1RM of 80 kg or more"],
  ["30 отжиманий", "30 push-ups"], ["30 отжиманий в одном подходе", "30 push-ups in one set"], ["из", "of"],
  ["пн", "Mon"], ["ср", "Wed"], ["пт", "Fri"], ["Пн", "Mon"], ["Ср", "Wed"], ["Пт", "Fri"], ["подх", "sets"], ["Скорость", "Velocity"],
  ["ДЕМО-ПОДХОД · СИНТЕТИЧЕСКИЙ ЧЕЛОВЕК", "DEMO SET · SYNTHETIC PERSON"], ["РЕЗУЛЬТАТ ПОДХОДА", "SET RESULT"], ["ПРИСЕДАНИЯ БЕЗ ВЕСА", "BODYWEIGHT SQUATS"],
  ["ПРИСЕДАНИЯ СО ШТАНГОЙ", "BARBELL SQUATS"], ["ГОБЛЕТ-ПРИСЕД", "GOBLET SQUAT"], ["ПРИСЕД НА МАХОВИКЕ", "FLYWHEEL SQUAT"], ["ВЫПАДЫ", "LUNGES"], ["ОТЖИМАНИЯ", "PUSH-UPS"],
  ["ДЕМО", "DEMO"], ["Демо:", "Demo:"], ["синтетический человек делает 10 приседаний, к концу медленнее. Подход закончится сам.", "a synthetic person does 10 squats, slower towards the end. The set ends by itself."],
  ["Работаем.", "Working."], ["Закончить:", "Finish:"], ["руки над головой", "arms above the head"], ["пробел или кнопка", "Space or the button"], ["Покажите 👍 — начнётся подход (или руки над головой, или пробел).", "Show 👍 to start a set (or arms above the head, or Space)."],
  ["Пробел или кнопка — начать подход.", "Space or the button starts a set."], ["Пробел или кнопка — закончить.", "Space or the button finishes."], ["Займите позицию…", "Get into position…"],
  ["к/с", "fps"], ["Календарь", "Calendar"], ["Признаки:", "Signs:"], ["скорость подъёма", "lifting speed"], ["к подходу 1", "vs set 1"], ["подъём медленнее на", "ascent slower by"], ["оценка выросла с", "rating rose from"], ["повторений меньше:", "fewer reps:"], ["против", "vs"], ["за подход", "per set"], ["модель", "model"], ["до", "to"], ["Штанга с блинами", "Barbell with plates"], ["Расчётный", "Estimated"], ["Отжимания", "Push-ups"], ["модель + калибровка", "model + calibration"], ["калибровка", "calibration"], ["масса", "hypertrophy"], ["АЛЕКС", "ALEX"], ["Алекс", "Alex"], ["Замедление подъёма", "Lifting slowdown"], ["подходам", "sets"], ["вниз", "down"], ["вверх", "up"], ["Медленнее вниз", "Slower down"], ["цель", "target"], ["Темп", "Tempo"],
];

const CYR = /[А-Яа-яЁё]/;
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD_RES = WORDS.sort((a, b) => b[0].length - a[0].length)
  .map(([ru, en]) => [new RegExp(`(?<![А-Яа-яЁё])${esc(ru)}(?![А-Яа-яЁё])`, "g"), en]);
const cache = new Map();

export function tr(s) {
  if (lang() !== "en" || !s || !CYR.test(s)) return s;
  if (cache.has(s)) return cache.get(s);
  const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
  let out = EXACT[core];
  if (out == null) for (const [re, rep] of PATTERNS) if (re.test(core)) { out = core.replace(re, rep); break; }
  if (out == null) { out = core; for (const [re, en] of WORD_RES) out = out.replace(re, en); }
  out = lead + out + tail;
  if (cache.size > 5000) cache.clear();
  cache.set(s, out); cache.set(out, out);   // idempotent: a translated string is never translated again
  return out;
}

const ATTRS = ["title", "aria-label", "placeholder"];
const SKIP = "script,style,input,textarea";
const ruText = new WeakMap(), enText = new WeakMap();   // text node -> Russian source / what we wrote
const ruAttr = new WeakMap();                           // element -> { attr: Russian source }
function translateNode(n) {
  if (n.nodeType === 3) {
    const v = n.nodeValue;
    if (CYR.test(v) && !n.parentElement?.closest(SKIP)) {
      const t = tr(v);
      if (t !== v) { ruText.set(n, v); enText.set(n, t); n.nodeValue = t; }
    }
    return;
  }
  if (n.nodeType !== 1) return;
  for (const a of ATTRS) {
    const v = n.getAttribute?.(a);
    if (v && CYR.test(v)) {
      const t = tr(v);
      if (t !== v) { const o = ruAttr.get(n) || {}; o[a] = v; ruAttr.set(n, o); n.setAttribute(a, t); }
    }
  }
  if (n.childNodes.length) n.childNodes.forEach(translateNode);
}
function restore(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (enText.get(n) === n.nodeValue) n.nodeValue = ruText.get(n);
  root.querySelectorAll("[title],[aria-label],[placeholder]").forEach((el) => {
    const o = ruAttr.get(el); if (!o) return;
    for (const a of ATTRS) if (o[a] != null && el.getAttribute(a) === tr(o[a])) el.setAttribute(a, o[a]);
    ruAttr.delete(el);
  });
}

const HEADS = { "ИСТОРИЯ <em>ПОДХОДОВ</em>": "SET <em>HISTORY</em>", "ВАШ <em>ПРОГРЕСС</em>": "YOUR <em>PROGRESS</em>",
  "ИНСТРУМЕНТЫ <em>ЗАЛА</em>": "GYM <em>TOOLS</em>", "КАК ЭТО <em>РАБОТАЕТ</em>": "HOW IT <em>WORKS</em>",
  "ВЫБЕРИТЕ <em>МЫШЦЫ</em>": "PICK YOUR <em>MUSCLES</em>" };
let observer = null, ruTitle = "";
function enable() {
  document.documentElement.lang = "en";
  document.querySelectorAll("h2").forEach((h) => { const k = h.innerHTML.trim(); if (HEADS[k]) { h.dataset.ru = k; h.innerHTML = HEADS[k]; } });
  translateNode(document.body);
  ruTitle = ruTitle || document.title; document.title = "Tahoe Gym";
  let writes = 0;   // guard: stop a runaway rewrite loop instead of freezing the page
  observer = observer || new MutationObserver((muts) => {
    if (++writes > 200) { if (writes === 201) console.warn("i18n: too many rewrites"); return; }
    queueMicrotask(() => setTimeout(() => { writes = 0; }));
    for (const m of muts) {
      if (m.type === "characterData" || m.type === "attributes") translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
function disable() {
  observer?.disconnect();
  document.documentElement.lang = "ru";
  document.querySelectorAll("h2[data-ru]").forEach((h) => { h.innerHTML = h.dataset.ru; delete h.dataset.ru; });
  restore(document.body);
  if (ruTitle) document.title = ruTitle;
}
export function startTranslation() { if (current === "en") enable(); }
