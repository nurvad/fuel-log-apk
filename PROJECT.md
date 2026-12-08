# «Топливо» (FuelLog) — карта проекта для работы с ИИ

Файл-конспект. Читать целиком перед любой правкой. Если правка противоречит разделу
«Инварианты» — остановиться и спросить, а не переделывать.

Пакет: `ru.multitool.fuellog`. Текущая версия: 2.0.10 (первая строка `version.txt`).
За последними изменениями (2.0.1 — стили экрана, 2.0.2 — фиксы UI, 2.0.3 — контраст и логи,
2.0.4 — отступы модулей, 2.0.5 — динамика спидометра и графиков, 2.0.6 — примерка,
2.0.7 — тап по прибору, 2.0.8 — сравнение периодов, CSV, логи,
2.0.9 — поддержка автора, 2.0.10 — Сбер отдельной строкой) следить по `CHANGELOG` в `config.js`.
Экран — WebView, вёрстка и логика в `js/`, нативная часть генерируется `gen.py` на Java.

---

## 1. Структура

Исходники лежат в корне репозитория, а не в `assets/`. `gen.py` собирает из них
gradle-проект (`app/` — сгенерированная папка, в git не попадает) и копирует
`index.html`, `styles.css` и **все** `js/*.js` в `app/src/main/assets`.

```
корень
gen.py          генератор gradle-проекта, в том числе нативный Java
  index.html      вёрстка, все id элементов, инлайн-скрипт темы в <head>;
                  главный экран — два контейнера: #dashClassic и #dashAlt
  styles.css      оформление, CSS-переменные темы (--amber, --surface и др.),
                  стили главного экрана (2.0.1)
  version.txt     строка 1 — версия, строка 2 — ссылка на APK
  js/
    config.js     константы, CHANGELOG, APP_VERSION, адрес обновления, STYLES  ~18 КБ
    core.js       утилиты DOM, форматирование, даты                     ~2 КБ
    store.js      данные, IndexedDB, нормализация, ревизия             ~13 КБ
    parse.js      разбор текста и голоса                               ~8,5 КБ
    analyze.js    расчёты с кэшем, сроки напоминаний                    ~8 КБ
    charts.js     SVG-графики: линия, столбцы, спидометр               ~8,5 КБ
    report.js     копии, экспорт JSON, PDF-отчёт, сравнение версий     ~8,7 КБ
    voice.js      голосовой ввод                                       ~6,5 КБ
    ui.js         диалоги, тосты, буфер обмена, тема, initStyle        ~5,5 КБ
    entries.js    сохранение и отмена записи, демо-данные, онбординг    ~3 КБ
    dashboard.js  главный экран: renderByStyle и стили (2.0.1)         ~29 КБ
    screens.js    расходы, напоминания, гараж, настройки, правка записи ~14 КБ
    wizard.js     мастер ввода, фото чека, справка «Как писать»        ~8 КБ
    update.js     проверка и установка обновлений                      ~4,5 КБ
    import.js     импорт JSON и защита от двойного чтения файла        ~3 КБ
    events.js     все подписки на события (bindEvents)                ~18,8 КБ
    app.js        режимы экрана и публичный API модулей                  ~0,6 КБ
    main.js       перехват логов, запуск проверки обновления, init()   ~1,6 КБ
```

Порядок подключения задан в `index.html` и важен: файл, чьи функции вызываются при
загрузке (`app.js` присваивает `FL.*`), должен идти **после** файла с этими функциями.

```
config → core → store → parse → analyze → charts → report → voice
       → ui → entries → dashboard → screens → wizard → update → import
       → events → app → main
```

Добавили новый файл — добавьте его в `index.html` до `app.js`. `gen.py` подхватит его сам.

## 2. Кто за что отвечает

- **config.js** — `LS_KEY`, `DEFAULT_VEHICLE_ID`, `ADMIN_EMAIL` (адрес для кнопки
  «Отправить админу»), `FUELS` (с регэкспами для голоса) и
  `FUEL_COLORS`, `FUEL_ALIASES` (старые метки → новые), `FUEL_LIST` (варианты в мастере),
  `EXPENSE_CATEGORIES`/`EXPENSE_BY_ID`,
`REMINDER_TYPES`/`REMINDER_BY_ID`, `ICON_EDIT`, `ICON_DEL`, `CHANGELOG`, `VOICE_ERRORS`,
  `APP_VERSION`, `UPDATE_INFO_URL`, `DEFAULT_STYLE`, `STYLES` (массив `{id, name, desc}`:
  `classic`, `gauges`, `buckets`, `diagnostic`, `compare`, `panel`),
  `DONATE` (ссылки `sbp` — общая СБП-страница и `sbpSber` — страница Сбера по номеру
  телефона, получатель `recipient` и `banks` — `{id, name, mark,
  account, bik, corr, bank}` для перевода по реквизитам). Функций нет.
- **core.js** — `FL.el(id)`, `FL.fmt(v,d)`, `FL.esc(s)`, `FL.uid()`, `FL.num(v)`,
  `FL.pad2(n)`, `FL.plural(n,...)`, `FL.isoLocal`, `FL.dateShort`, `FL.dateFull`,
  `FL.dateStamp`, `FL.timeOf`, `FL.monthShort`, `FL.nfCache`.
- **store.js** — состояние `FL.entries`, `FL.expenses`, `FL.reminders`, `FL.vehicles`,
  `FL.activeVehicleId`, `FL.vehicle`, `FL.editingVehicleId`, `FL.storageOk`;
  нормализация (`normalizeEntry`, `normalizeExpense`, `normalizeReminder`,
  `normalizeVehicle(s)`, `sanitizePhoto`), `saveState`, `loadState`, `syncVehicle`,
  `getVehicleById`, выборки (`FL.store.activeList`, `activeExpenses`, `activeReminders`,
  `vehicleEntriesCount`, `vehicleLabel`, `expenseLabel`, `expenseColor`), `revision()`.
  `saveState(source)` логирует размер, источник и ревизию и предупреждает о пустом
  сохранении; `loadState` не подменяет непустые данные пустым состоянием, демо создаёт
  только при реально первом запуске.
  Поля напоминания: `dueDate`, `dueOdo`, `everyKm`, `everyMonths`, `lastDone`,
  `lastOdo`, `doneDate` (подробно — §8).
  Низкоуровневый IndexedDB спрятан в `FL._db = {open, get, put, snapshot}`.
- **parse.js** — `parseFill(text)` → `{odo, vol, cost, ppl, fuel, full}`; числа словами,
  склейка тысяч, относительные даты, топливо на слух.
- **analyze.js** — `FL.analyze.analyze()` с кэшем по `store.revision()`,
  `invalidate()`, `maxOdoValue()`, `maxTank()`, `tankEstimate(a)`, `countCosted()`,
  `ownershipStats()`; напоминания: `reminderDue(r)` (эффективный срок),
  `reminderStatus(r,a)`, `reminderTarget(r)`, `addMonthsIso(iso, months)`. Модель срока — §8.
- **charts.js** — `renderLine`, `renderBars`, `renderGauge`. Режим графика живёт в
  `FL.chartMode` (`consumption` / `price` / `odo` / `sum`), данные готовит `dashboard.js`.
- **report.js** — `FL.report.exportJSON`, `download`, `autoBackup(force)`,
  `canAutoBackup`, `printReport`, `compareVersions`. Копии — `Downloads/Топливо/`.
- **voice.js** — `startVoice`, `stopVoice`, `applyVoice`, `showRec`, `setRecText`,
  `fabState`; мост `window.AndroidVoice` либо `SpeechRecognition`. Нативные колбэки:
  `__voiceOnStart`, `__voiceOnResult`, `__voiceOnEnd`, `__voiceOnError`.
  Ошибки распознавания нормализуются через `voiceErr(code)` — словарь поверх
  `FL.VOICE_ERRORS` (коды «6»/«7»/«8» → «доступ запрещён/речь не обнаружена/
  микрофон недоступен»). В `applyVoice`, если распознан объём, но не пробег,
  пробег авто-подставляется из `FL.analyze.maxOdoValue()` (история, без `commit()`).
  Диалог ответа (`showVoiceAnswer`) открывается через `FL.openDialog` (§3.2),
  безопасный перезапуск `onend` — только при `listening && !finishing`.
- **ui.js** — `FL.toast`, `FL.openDialog`, `FL.closeDialog`, `initTheme`, `applyTheme`
  (внутренняя), `systemIsNight`, `FL.applyThemeFromSystem`, `FL.themeMode`/`FL.themeActual`,
  `breakdownRows` (общая разбивка), `copyLegacy`, `FL.copyText` (буфер с откатом на
  `execCommand`), `shareText`, `emailText(to, subject, text)`
  (мост `AndroidFiles.emailText`, иначе `mailto:`). В режиме auto `data-theme` ставится
  по фактическому системному флагу, а не только через CSS-медиазапрос.
  `initStyle` читает `localStorage["fuel-log.style"]`, проверяет id по `FL.STYLES` и
  пишет результат в `FL.styleMode` (по умолчанию `FL.DEFAULT_STYLE`).
- **entries.js** — `saveEntry`, `undoLast`, `recentEntries`, `lastFuel`, `lastPpl`,
  `markOnboarded`, `dropDemo`, `maybeOnboard` (онбординг; вызывается из `main.js`),
  `maybeKeyMigration` — предупреждение о смене ключа подписи; работает только в 1.7.9
  и только при наличии реальных записей (не демо).
- **dashboard.js** — `renderAll()` → `renderByStyle()` и всё для главного экрана.
  `renderByStyle()` переключает контейнеры `#dashClassic`/`#dashAlt` через `hidden`:
  для `classic` вызывает полный набор блоков (`renderVehicle`, `renderKpis`,
  `renderTank`, `renderOwnership`, `renderMainChart`, `renderMonths`, `renderBreakdown`,
  `renderTable`); для остальных стилей — рендер одного из вариантов:
  `renderGaugesStyle` (Слои), `renderBucketsStyle` (Баки), `renderDiagnosticStyle`
  (Диагностика), `renderCompareStyle` (Сравнение), `renderPanelStyle` (Пульт),
  плюс хелперы `stTile`, `maxTankCap`, `stylePrev`, `segStats`, `prevStats`, `curStats`.
  «Слои» и «Диагностика» берут прошлый расход из `prevStats` (все отрезки полного бака,
  кроме последнего), «Сравнение» — прошлые отрезки `↦` последний (`segStats` считает
  заправки между `from` и `to` отрезка).
  Также `renderKpis`, `renderTank`, `renderMainChart`, `renderMonths`, `renderBreakdown`,
  `renderOwnership`, `renderTable`, `renderDemoBanner`, `renderReminderBanner`,
  `commit()`. `renderTable` отличает «записей нет» от «поиск отсеял всё» и показывает
  общее число записей.
- **screens.js** — расходы, напоминания, гараж/авто, настройки, «Что нового»,
  `openEdit`/`deleteEntry`; `completeReminder` переносит `lastDone`/`lastOdo` на сегодня
  и текущий пробег и продлевает `dueDate`/`dueOdo` (или ставит `doneDate` для разовых).
  `renderLogMeta()` (вызывается из `openSettings`) пишет рядом с кнопкой «Лог телефона»
  число строк и размер лога. `openSettings` также вызывает `renderStyleSelect()`:
  `#styleSelect` заполняется из `FL.STYLES`, текущий — `FL.styleMode`.
  Поддержка автора: `openDonate`/`closeDonate` (шторка `#donateDialog` через
  `FL.openDialog`), `renderDonate` (реквизиты из `FL.DONATE.banks`), `openDonateUrl`
  (мост `AndroidFiles.openUrl`, иначе `window.open`) с обёртками `openDonateSber`
  (`FL.DONATE.sbpSber`) и `openDonateSbp` (`FL.DONATE.sbp`), `donateBankText`.
- **wizard.js** — `var wiz` (шаг и данные), `openWizard`, `renderWizard`, `wizNext`,
  `closeWizard`, `readPhoto`, `openPhoto`, `helpContent`.
- **update.js** — `checkUpdate`, `installUpdate`, `checkUpdateAtStart`,
  `scheduleStartupUpdate`; мост `AndroidFiles`:
  `fetchText(callback, url)` и `downloadAndInstall(url, name)` — без токена и заголовков
  авторизации. При входе выполняется одна проверка за запуск (`scheduleStartupUpdate` →
  `checkUpdateAtStart`): молча, после онбординга и только когда нет открытых диалогов.
  Если версия новее, открывается `#updateDialog` с предложением обновить, установка
  начинается по кнопке «Скачать и установить». Ручная кнопка использует тот же диалог.
- **import.js** — `importTextFile(text)` (JSON), `importCsvText(text)` (CSV),
  `importAnyText(text)` (JSON по первому символу `{`/`[`, иначе CSV); общий
  `window.__importGuard` против двойного чтения (нативный мост и `<input type=file>`
  в одном кадре). CSV: разделитель `;`, tab или `,` (выбирается по числу колонок в
  первой строке), шапка необязательна; колонки по названиям (дата/пробег/литры/
  топливо/полный бак/сумма) или позиционно `дата;пробег;литры;топливо;полный;сумма`;
  даты `ГГГГ-ММ-ДД` и `ДД.ММ.ГГГГ`, десятичная запятая, `да/1/true` для полного бака.
  Дубликаты (vol+date+odo) пропускаются.
- **events.js** — `bindEvents()`: FAB, мастер, экраны, формы, лог, импорт, resize;
  FAB-жест изолирован в объекте `fabTag = {timer, pressing, recording}` (короткий тап →
  `openWizard(null)`, удержание 520 мс → `FL.voice.startVoice()`, отпускание/`pointercancel`/
  `pointerleave` → `FL.voice.stopVoice()`); при `visibilitychange` (hidden) и `blur` окна
  запись голоса сбрасывается, чтобы распознавание не зависло фоновым;
  `#styleSelect` (change) пишет `FL.styleMode` и `localStorage["fuel-log.style"]`,
  логирует `style: -> <id>` и вызывает `FL.renderByStyle()` — без `commit()`;
  в форме напоминания подставляет якоря `lastDone`/`lastOdo` (см. §8); `logMail`
  собирает письмо админу — шапка с версией и датой плюс весь текст лога (§9);
  `keyMigrationExport`/`keyMigrationLater` — экспорт JSON и закрытие предупреждения
  о смене ключа. С 2.0.3 точечно логирует действия: добавление/правку/удаление
  записи, расхода и напоминания, смену авто, экспорт и автобэкап.
- **app.js** — `FL.chartMode`, `FL.tableQuery` и публичный API: `FL.openWizard`,
  `FL.saveEntry`, `FL.renderAll`, `FL.openReminders`, `FL.bindEvents`, `FL.lastFuel`,
  `FL.initTheme`, `FL.initStyle`, `FL.renderByStyle`, `FL.renderStyleSelect`,
  `FL.maybeOnboard`, `FL.maybeKeyMigration`.
- **main.js** — перехват `console.*`, `error`, `unhandledrejection` в `FL.log`
  (уходит в нативный лог), `init()` по `DOMContentLoaded`; после `bindEvents`,
  `initTheme` и `initStyle` загружает состояние и после онбординга вызывает
  `FL.maybeKeyMigration()` (только 1.7.9) и `FL.scheduleStartupUpdate()` (см. §2 update.js).

## 3. Инварианты — не нарушать

1. **В коде нет токенов и ключей.** Проверка обновлений и скачивание APK идут без
   заголовков авторизации: `version.txt` и релиз публичные. Секретов в `js/`,
   `index.html` и `gen.py` быть не должно; в workflow допустимы только ссылки
   `secrets.*`. Ключ подписи и пароль передаются через Actions secrets
   `FUEL_LOG_KEYSTORE_B64` / `FUEL_LOG_STORE_PASS`; keystore и пароль в репозиторий
   не коммитить. Старый ключ остался в публичной истории и скомпрометирован —
   использовать его для новых сборок нельзя (см. §7).
2. **Диалоги открываются только через `FL.openDialog(d)`, закрываются через
   `FL.closeDialog(d)`.** Не писать `d.showModal()`, `d.setAttribute("open","")` и
   `d.close()` в новом коде.
3. **Любое изменение данных идёт через `commit()`.** Он делает: `invalidate`, лог,
   `saveState`, `renderAll`, `autoBackup`.
4. **Правка данных без `saveState` требует `FL.analyze.invalidate()`.** Обычно это не
   нужно: `saveState()` поднимает `revision()`, и кэш сам себя сбрасывает.
5. **Не переименовывать** ключи `localStorage` (`fuel-log.*`), имена IndexedDB,
   `DEFAULT_VEHICLE_ID`, id записей — это миграция пользовательских данных.
   Метку топлива можно переименовать только через `FUEL_ALIASES` + `normalizeEntry`,
   иначе старые записи молча станут «АИ-95».
6. **`bindEvents` не должен падать на отсутствующем элементе.** Подписка только
   через хелпер `on(id, ev, fn)`, который молча пропускает `null`; FAB и
   `ResizeObserver` проверяются на наличие элемента отдельно.
7. **Порядок веток разбора чисел в `parse.js` менять только с тестами.**
   Приоритет: явные единицы (л / ₽ / км) → вычисление цены из суммы и объёма →
   догадки. Неоднозначное число без единиц — цена только если объёмы уже найдены.
8. **Нативная часть (`MainActivity`, `FilesBridge`, `VoiceBridge`, `ThemeBridge`) правок
   из JS не требует.** Если кажется, что нужна — сначала доказать логом.
9. **Один модуль — одна зона ответственности.** Новая функция идёт в модуль по
   смыслу, а не в `app.js`. `app.js` — только режимы и публичный API.
10. **Стиль главного экрана — только представление.** Хранится в
    `localStorage["fuel-log.style"]` + `FL.styleMode`, переключается через
    `renderByStyle()` и никогда не трогает данные: не вызывать `commit()` при смене
    стиля. Видимость контейнеров задаёт только `hidden`; не менять `display` напрямую
    (см. §4).

## 4. Хрупкие места (проверять после каждой правки)

- `FL.openDialog` — был рекурсивным вызовом. Сейчас тело: `showModal`, иначе `open`.
- `bindEvents` — список подписок должен совпадать с id в `index.html`;
  блок FAB обёрнут в `if(fab)`, иначе падение на отсутствующем `#fab`.
- FAB-жест — состояние в `fabTag = {timer, pressing, recording}`; долгое нажатие (520 мс)
  стартует голос, отпускание/`pointercancel`/`pointerleave` останавливают и НЕ открывают
  мастер, короткий тап открывает `openWizard(null)`. Сброс записи при `visibilitychange`
  (hidden) и `window blur`. Не возвращать простой `setTimeout` без флага `recording` —
  иначе долгий тап откроет мастер после отпускания.
- `stopVoice` — гонка между отпусканием кнопки и колбэком завершения; защита
  флагом `finishing` + `voiceFinal`. Не убирать без воспроизведения сценария.
- `saveEntry` → `normalizeEntry` — запись молча отбрасывается, если `vol <= 0`.
- Кэш `analyze()` — живёт по `revision()`, легко отдать старые цифры.
- `reminderDue` — фиксированные `dueDate`/`dueOdo` приоритетнее интервалов; интервал без
  якоря (`lastDone`/`lastOdo`) срока не даёт. Новое поле срока требует правки
  `normalizeReminder`, формы, `completeReminder`, `reminderTarget` и §8.
- `addMonthsIso` — день прижимается к концу месяца (31.01 + 1 мес → 28.02), `months <= 0`
  возвращает `null`; не заменять на голый `setMonth`, он перекатывает день вперёд.
- `wizNext` — между шагами держит состояние в `wiz.data`; при правке мастера
  проверять все пять шагов, а не один.
- `importTextFile` — защита `__importGuard` на 1,5 с; без неё файл разбирается дважды
  (нативный мост + `input file`).
- `gen.py` — копирует все `js/*.js` и подменяет `APP_VERSION` по `version.txt`;
  файл, добавленный в `js/`, но не подключённый в `index.html`, просто не загрузится.
- `gen.py:pickAssetUrl` — GitHub API отдаёт **компактный** JSON
  (`"browser_download_url":"https://…"`). Кавычку надо искать с позиции маркера
  (`json.indexOf('"', find)`), а не `find + 1`: иначе берётся закрывающая кавычка и
  установка падает с `no asset in release`.
- `installApk` — если ассет в ответе API не найден, APK качается напрямую по ссылке из
  `version.txt`. Правки нативной загрузки действуют только после установки версии,
  которая их содержит: починить обновление «снаружи» уже установленного APK нельзя.
- `maybeKeyMigration` — предупреждение о смене ключа. Жёстко ограничено проверкой
  `FL.APP_VERSION === "1.7.9"`: в 1.7.9 показывается, в 2.0.0 — нет. Не снимать
  проверку версии, иначе предупреждение появится у уже переустановившихся.
- Подпись в CI: `gen.py` берёт ключ из `FUEL_LOG_KEYSTORE_B64` и пароль из
  `FUEL_LOG_STORE_PASS`; без них сборка падает. Не добавлять fallback на ключ,
  закоммиченный в репозиторий.
- 2.0.0 не устанавливается поверх 1.7.9 — другая подпись. Это ожидаемо: экспорт JSON,
  удаление 1.7.9, установка 2.0.0, импорт. Не «чинить» это переподписью старого APK.
- `scheduleStartupUpdate` — одна проверка за запуск, через 1,2 с после `init()`; пока
  открыт любой `dialog[open]`, ждёт (до 6 попыток по 1,5 с). Ошибки при старте молчат.
  Не вызывать `checkUpdate` напрямую из `init()` — это покажет тосты и сломает «тихий»
  сценарий. Флаг — `FL._updateChecked`.
- `renderLogMeta` — значение рядом с кнопкой считается из `AndroidFiles.getLog()` при
  открытии настроек и после «Очистить». `#logMeta` лежит внутри `#btnShowLog`; не
  заменять `textContent` кнопки целиком, иначе span пропадёт.
- `emailText` (мост) — `createChooser` без единого почтового приложения бросает
  исключение, поэтому есть откат на `text/plain` и оба `startActivity` в try/catch.
  Не убирать откат и не заменять прямой `startActivity` предварительным
  `queryIntentActivities`: на Android 11+ для запроса нужен блок `<queries>`, а старт
  `Intent` работает и без него.
- `AndroidTheme` — мост системной темы: при смене `uiMode` Java вызывает
  `FL.applyThemeFromSystem()`; в режиме «как в системе» атрибут `data-theme` ставится по
  фактическому флагу. Не убирать `uiMode` из `configChanges` — без него смена темы
  применится только после перезапуска.
- Тема в `styles.css` — два независимых блока: `:root[data-theme="dark"]{…}` и
  `@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]){…} }`.
  Их нельзя перечислять через запятую в одном селекторе: браузер выбрасывает весь
  блок, и переключение темы молча перестаёт работать.
- Контрастные переменные (2.0.3) — `--row-hover`, `--row-hover-2`, `--track-bg`,
  `--seg-bg`, `--ghost-hover`, `--ghost-hover-bd`, `--icon`, `--icon-hover`,
  `--danger-hover`, `--badge-part-bg`, `--badge-full-bd`, `--axis`, `--grid-stroke` —
  продублированы в светлой `:root`, тёмной `:root[data-theme="dark"]` и медиаблоке.
  При правке менять во всех трёх местах, иначе одна из тем потеряет контраст.
- Стили главного экрана (2.0.1) — `#dashAlt{display:flex}` перебивает атрибут
  `hidden`, поэтому нужен жёсткий `#dashAlt[hidden],#dashClassic[hidden]{display:none!important}`.
  Без него скрытый контейнер остаётся видимым поверх другого и перехватывает клики
  (фикс 2.0.2). Ширину спидометра ограничивают media-правила `.hero-gauge` (260/240 px) —
  не убирать, иначе он заезжает на блоки «Пробег» и «Залито».
- Отступы модулей (2.0.4) — `#dashClassic{display:flex;flex-direction:column;gap:16px}`
  задаёт вертикальный ритм «Классики»; без него карточки соприкасаются. Горизонтальный
  отступ содержимого карточки — 18 px (на ≤1023 он тоже 18: `.panel-head`,
  `.breakdown`, `.set-row`, `.chart`, `.chart-foot`, `.search-input`), в таблице
  крайние ячейки имеют 14 px из-за `padding` у `.table-wrap`. Менять эти значения
  только вместе, иначе левые края текста снова разъедутся.
- Сравнение периодов (2.0.8) — не возвращать деление журнала пополам: первая половина
  включала объём первой заправки (он остаётся в баке) и расход завышался (15,63 вместо
  11,87 на данных 40067→41041). Считать только по отрезкам `a.ff`: `prevStats` — все,
  кроме последнего, `curStats` — последний; `segStats` берёт заправки между `s.from`
  и `s.to` через `indexOf` по `activeList`. `stylePrev` = `prevStats().l100` (не
  `avg + delta`, иначе «прошлый 2,06» и «рост на 444%»).
- Шкала спидометра (2.0.5) — `renderGauge` в `charts.js` не должна возвращаться к
  фиксированным `MIN=4, MAX=16`: при реальном расходе ниже 4 л/100 км стрелка упиралась
  в минимум и казалась неподвижной. Границы считаются от `avg` с паддингом 30 %,
  всегда кратны 2, минимальный размах 4; шаг делений — от размаха. При `avg === null`
  остаются дефолтные 4…16. Переключатель `.seg button` слушает `getAttribute("data-mode")`
  циклом, а не `forEach` по `NodeList` — старые WebView этого не умеют.
- Интерактивный спидометр (2.0.6–2.0.7) — тап по `#gauge` вызывает `FL.animateGauge`
  (`dashboard.js`): 900 мс ease-out от 0 до `a.avg`, на каждом кадре `paintGaugeValue`
  обновляет «Средний расход», «Цену километра» и сам SVG через `renderGauge(avg, shown)`.
  Второй аргумент — только для кадров анимации; постоянного состояния примерки нет
  (`FL.gaugeValue` удалён в 2.0.7), данные не меняются. Повторный тап перезапускает
  анимацию с нуля. Не добавлять сюда ползунок/сброс — пользователь их убрал.

## 5. Правила правки (для ИИ)

- Одна задача — одна правка. Рефакторинг — отдельная задача с отдельным ревью.
- Перед правкой прочитать функцию целиком и её вызовы через `grep` по `js/`.
- После правки: `node --check` на каждом изменённом файле (если node нет локально —
  проверка в CI или загрузка `index.html` в браузер без ошибок в консоли).
- Затем: `grep -o 'FL\.el("[^"]*")' js/*.js | sort -u` и сверить с id из `index.html`.
- После UI-правки — проверить, что обработчик в `bindEvents` действительно есть.
- Не трогать файлы, не относящиеся к задаче. Не «попутно улучшать».
- Если для правки нужен новый элемент в вёрстке — добавить его и в HTML, и в CSS.
- Отвечать диффом + списком рисков. Не пересказывать весь файл.

## 6. Чек-лист перед выдачей сборки

1. Синтаксис всех изменённых JS: `node --check` (локально или шагом CI).
2. `index.html` в браузере: в консоли нет `Uncaught`/`ReferenceError`, главный экран
   отрисован (KPI, таблица, графики).
3. Нет новых `FL.el("x")` без соответствующего id в `index.html` (кроме создаваемых
   динамически: `wizInput`, `wizPhoto`, `btnOpenReminders`).
4. Нет утечек: `grep -riE 'ghp_|github_pat_|BEGIN [A-Z ]*PRIVATE KEY|STORE_PASS\s*=\s*"' js/ index.html gen.py .github`
   — пусто. Ссылки `secrets.*` и имена `FUEL_LOG_*` секретами не являются.
5. Первый запуск на чистом устройстве: онбординг открывается.
6. Все окна открываются: расходы, сроки, авто, редактирование, лог, обновление
   (диалог с предложением установки).
7. Напоминание «повтор 6 мес», срок пустой → цель «до <дата + 6 мес> · +6 мес»,
   «Готово» переносит срок на 6 месяцев от текущего дня.
8. Напоминание «повтор 10 000 км» → цель «на <пробег + 10 000> км», при остатке ≤ 500 км
   в списке «через N км».
9. Мастер: пробег → литры → топливо → цена → сохранить.
9а. FAB: короткий тап открывает мастер заправки; удержание (≈520 мс) запускает голос,
    отпускание останавливает и НЕ открывает мастер; сворачивание приложения во время
    записи не оставляет голос висеть (сброс по `visibilitychange`).
10. Голос: «41 литр, 78 рублей, 45 250» → 45250 / 41 / 78.
11. Голос без единиц: «сорок один, семьдесят восемь» → цена 78, не объём.
11а. Голос без пробега («41 литр 78 рублей аи 95») → пробег авто-подставлен из истории
    (`odo = maxOdoValue`), мастер открывается с заполненным пробегом и объёмом.
11б. Голос-команды: «сколько я потратил» → сводка, «когда замена масла» → напоминания;
    мастер при этом не открывается.
12. Тема «Тёмная» переживает перезапуск.
13. Настройки → «Стиль главного экрана»: переключение на «Слои», «Баки», «Диагностика»,
    «Сравнение», «Пульт» сразу меняет главный экран; возврат в «Классику» показывает
    полный экран без остатков другого стиля; выбор переживает перезапуск, данные не меняются.
14. В логе телефона нет `E uncaught`, есть `I commit: saving N entries` и
    `I style: -> <id>` после смены стиля.
15. Кнопка «Проверить обновление»: если версия новее, открывается диалог «Доступна
    версия …»; после «Скачать и установить» в логе `installApk: asset …`, затем
    `installApk: downloaded`, открывается системный установщик. Если версия актуальна —
    тост «У вас последняя версия …». В релизе рядом с APK лежит `app-release.apk.sha256`.
16. «Отправить админу» в окне лога: открывается почтовый клиент, адрес
    `nurv_ad@mail.ru`, в теме версия и дата, в теле — весь текст лога.
17. Запуск: проверка версии одна за запуск (`checkUpdate: startup`); при актуальной
    версии диалога нет, при новой — диалог с предложением обновить, повторно за запуск
    проверка не идёт.
18. Настройки → «Лог телефона»: рядом с подписью `N строк · X КБ`, пустой лог — «пусто»,
    после «Очистить» значение обновляется.
19. 1.7.9: при реальных записях открывается «Смена ключа подписи», кнопка
    «Экспортировать данные» сохраняет JSON, «Позже» закрывает; при следующем запуске
    предупреждение появляется снова.
20. 2.0.0 не устанавливается поверх 1.7.9 (разная подпись). После удаления 1.7.9 и
    установки 2.0.0 онбординг предлагает «Восстановить из файла» и импорт JSON.
21. Настройки → «Импорт CSV»: файл `дата;пробег;литры;топливо;полный бак;сумма`
    (десятичная запятая допустима) добавляет записи, дубли по vol+date+odo
    пропускаются, в логе `I importCsv: added=N skipped=M`.
22. «Поддержать проект» есть внизу главного экрана и на экранах «Расходы», «Сроки»,
    «Настройки»; на главной кнопка не пересекается с FAB. Шторка открывается поверх
    любого экрана и в любой теме; «Сбербанк» открывает страницу Сбера, «Другой банк» —
    общую страницу СБП (`AndroidFiles.openUrl`), в логе `I screen: donate`.
    В общей СБП-странице Сбера нет — не убирать отдельную строку Сбербанка.
    По нажатию на банк раскрываются реквизиты, «Скопировать реквизиты» кладёт блок
    в буфер и закрывает шторку с тостом. Футер остаётся видимым при смене стиля
    главного экрана (`#dashClassic`/`#dashAlt` не должны его скрывать).

## 7. Сборка

```
py gen.py            # Windows; в CI — python3 gen.py
                     # создаёт app/, копирует assets, подставляет версию
gradle :app:assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

- `gen.py` читает версию из первой строки `version.txt` и сам подставляет
  `APP_VERSION` в `assets/js/config.js` и `versionCode` в `app/build.gradle`.
- Подпись: keystore и пароль передаются через Actions secrets
  `FUEL_LOG_KEYSTORE_B64` и `FUEL_LOG_STORE_PASS`; локально можно указать
  `FUEL_LOG_KEYSTORE_PATH`. `gen.py` пишет keystore в `app/` и никогда не сохраняет
  его в репозитории. В CI без ключа или пароля сборка падает — unsigned-релиз не
  публикуется.
- Ротация ключа завершена: 1.7.9 — последняя сборка со старым (скомпрометированным)
  ключом, 2.0.0 подписана новым ключом RSA 4096. APK с другой подписью не ставится
  поверх: пользователи экспортируют JSON, удаляют приложение, ставят 2.0.0 и
  импортируют данные. v3-ротация (`apksigner rotate`) при скомпрометированном старом
  ключе не помогает — цепочку можно подделать. Старый ключ остаётся в публичной
  истории; для новых сборок его использовать нельзя.
- Резервная копия нового ключа: `Documents/MultiTool/fuel-log/signing-new/`
  (`fuellog-new.p12` + `fuellog-new.pass`), вне репозитория. Секреты GitHub после
  загрузки не читаются — без копии следующая ротация снова потребует переустановки.
- Обновления: репозиторий и релиз публичные, проверка идёт по
  `raw.githubusercontent.com/.../version.txt`, скачивание — через API релиза с откатом
  на прямую ссылку. Токены в приложении не используются; секреты нужны только подписи.
- CI — `.github/workflows/build-apk.yml`: две job. `build` (права `contents: read`)
  собирает APK, `release` (права `contents: write`, environment `release`) скачивает
  артефакт, считает `app-release.apk.sha256` и публикует релиз `v<версия>`, если
  такого релиза ещё нет. Экшены закреплены по полному SHA; в workflow только ссылки
  `secrets.*`, значений секретов нет. Пуш в `main` запускает сборку и публикацию.
- Защита репозитория: `main` защищён от force-push и удаления (правила действуют и на
  админов), включены secret scanning + push protection, Dependabot alerts и security
  updates, CodeQL, private vulnerability reporting, обязательный SHA-пиннинг экшенов,
  права workflow по умолчанию `read`.
- Выпуск версии: поднять первую строку `version.txt`, поправить ссылку во второй
  строке, добавить запись `{version, date, items}` в `CHANGELOG` (`config.js`).
- Локально `py gen.py` работает (Python 3.15), но без ключа из env собирает
  `signed: False`; `gradle`, `java`, `adb`, `node` и `git` на рабочей машине нет,
  APK собирается только в CI.

## 8. Напоминания: модель срока

Напоминание — запись `FL.reminders` (`vehicleId` + `type` из `REMINDER_TYPES`).

Поля срока:

- фиксированные: `dueDate` (`YYYY-MM-DD`), `dueOdo` (км);
- повтор: `everyMonths`, `everyKm` (`null`/0 — повтора нет);
- якоря цикла: `lastDone` (дата последнего ТО), `lastOdo` (пробег на момент ТО);
- `doneDate` — только для разовых: заполнен → напоминание не попадает в статусы.

`reminderDue(r)` даёт эффективный срок:

```
date = dueDate || (lastDone + everyMonths)
odo  = dueOdo  || (lastOdo  + everyKm)
```

`reminderStatus(r, a)` сравнивает срок с `Date.now()` и `a.odoMax`: ≤ 30 дней или
≤ 500 км — уровень 1, просрочка — 2; причины склеиваются, уровень берётся максимальный.
`reminderTarget(r)` показывает ближайший срок и интервалы
(«до 04.06.2027 · на 56 430 км · +6 мес · +10 000 км»), без срока — «без срока».

«Готово» (`completeReminder`): `lastDone` = сегодня, `lastOdo` = текущий пробег;
для повторяющихся `dueDate` = сегодня + `everyMonths`, `dueOdo` = текущий пробег +
`everyKm`; у разовых ставится `doneDate`.

Форма (`events.js`): если задан повтор, а фиксированного срока и якоря нет —
`lastDone` = сегодня, `lastOdo` = `maxOdo` (для километрового повтора). Существующие
якоря при правке не перезаписываются.

Старые записи не мигрируют: отсутствующие `lastDone`/`lastOdo` нормализуются в `""`/`null`,
цикл начинается после первого «Готово». Переименовывать существующие поля нельзя (§3.5),
добавлять новые — можно.

## 9. Лог телефона и «Отправить админу»

Окно `#logDialog` (кнопка «Лог телефона» в настройках) показывает `#logText`, который
заполняется из `AndroidFiles.getLog()`. Кнопки: «Скопировать», «Поделиться», «Очистить»,
«Отправить админу» (`#logMail`), «Закрыть».

Рядом с подписью кнопки в настройках выводится `#logMeta`: число строк и размер
(`137 строк · 6,3 КБ`), пустой лог — «пусто», без Android-моста — пусто. Значение
считает `renderLogMeta()` при открытии настроек и после «Очистить».

`#logMail` вызывает `emailText(FL.ADMIN_EMAIL, subject, body)`:

- тема — `Топливо: лог <версия> от <ДД.ММ.ГГГГ>`;
- тело — шапка `Топливо <версия>`, дата и время, пустая строка, затем `#logText` целиком;
- пустой лог («Логов пока нет.») — только тост, письмо не открывается.

Нативно (`gen.py`) метод `emailText` моста `AndroidFiles` собирает `ACTION_SEND` с типом
`message/rfc822` и `EXTRA_EMAIL` / `EXTRA_SUBJECT` / `EXTRA_TEXT`, запускает
`createChooser`, при ошибке повторяет с `text/plain`. Приложение ничего не отправляет
само: письмо уходит только после подтверждения в почтовом клиенте. SMTP-учётных данных
в APK нет и быть не может (§3.1), поэтому отправку выполняет системное приложение.

В браузере и на десктопе `emailText` уходит в `mailto:` и обрезает тело до 8000
символов — это отладочный путь, на телефоне используется нативный мост.

