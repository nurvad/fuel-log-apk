# «Топливо» (FuelLog) — карта проекта для работы с ИИ

Файл-конспект. Читать целиком перед любой правкой. Если правка противоречит разделу
«Инварианты» — остановиться и спросить, а не переделывать.

Пакет: `ru.multitool.fuellog`. Текущая версия: 2.3.8 (первая строка `version.txt`).
За последними изменениями (2.0.1 — стили экрана, 2.0.2 — фиксы UI, 2.0.3 — контраст и логи,
2.0.4 — отступы модулей, 2.0.5 — динамика спидометра и графиков, 2.0.6 — примерка,
2.0.7 — тап по прибору, 2.0.8 — сравнение периодов, CSV, логи,
2.0.9 — поддержка автора, 2.0.10 — Сбер отдельной строкой,
2.0.11 — голос и ошибки распознавания, 2.0.12 — пустой экран/импорт, подписи баз,
мягкий флаг расхода, камера, 2.0.13 — runtime-доступ к камере,
2.0.14 — донат без реквизитов, 2.0.15 — перевод по номеру в Сбере,
2.0.16 — безопасность импорта, приватность логов, политика, старые WebView,
2.0.17 — два вида топлива и газ, 2.0.18 — раздельный учёт бензина и газа,
2.0.19 — экранирование ввода и меток топлива, снят BOM из index.html,
2.0.20 — плавный спидометр, шкала от 0, цвета топлива,
2.0.21 — надёжность хранилища, каскадное удаление авто, отмена последней записи,
снятие tap-highlight спидометра) следить по `CHANGELOG` в `config.js`.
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
    config.js     константы, CHANGELOG, APP_VERSION, адрес обновления, STYLES ~28 КБ
    core.js       утилиты DOM, форматирование, даты, localStorage       ~2,5 КБ
    store.js      данные, IndexedDB, нормализация, топливо, ревизия    ~15 КБ
    parse.js      разбор текста и голоса, два вида топлива             ~12 КБ
    analyze.js    расчёты с кэшем, приведённый объём, сроки            ~11 КБ
    charts.js     SVG-графики: линия, столбцы, спидометр                ~15 КБ
    report.js     копии, экспорт JSON, PDF-отчёт, сравнение версий     ~10 КБ
    voice.js      голосовой ввод                                      ~10 КБ
    ui.js         диалоги, тосты, буфер обмена, тема, initStyle         ~6 КБ
    entries.js    сохранение и отмена записи, демо-данные, онбординг    ~4 КБ
    dashboard.js  главный экран: renderByStyle, классика, commit       ~20 КБ
    styles.js     стили главного экрана: Слои, Баки, Диагностика,      ~16 КБ
                  Сравнение, Пульт (render*Style, segStats, stTile)
    screens.js    расходы, напоминания, гараж, правка записи           ~13 КБ
    settings.js   настройки, «Что нового», политика, поддержка автора   ~4 КБ
    wizard.js     мастер ввода, второе топливо, фото чека, справка     ~11 КБ
    update.js     проверка и установка обновлений                       ~6 КБ
    import.js     импорт JSON/CSV, два вида топлива, защита от двойного ~8 КБ
    saf.js        резервная копия/восстановление через SAF-мост Android ~6 КБ
    year.js       «Мой год на дороге»: годовая статистика и обзор      ~15 КБ
    widget.js     снимок для виджетов рабочего стола, deep-link       ~7 КБ
    notify.js     расписание уведомлений о напоминаниях, мост AndroidNotify ~8 КБ
    events.js     все подписки на события (bindEvents)                ~23,5 КБ
    app.js        режимы экрана и публичный API модулей                  ~0,6 КБ
    main.js       перехват логов, запуск проверки обновления, init()   ~1,6 КБ
```

Порядок подключения задан в `index.html` и важен: файл, чьи функции вызываются при
загрузке (`app.js` присваивает `FL.*`), должен идти **после** файла с этими функциями.

```
config → core → store → parse → analyze → charts → report → voice
       → ui → entries → dashboard → styles → screens → settings → wizard
       → update → import → saf → year → widget → notify → events → app → main
```

Добавили новый файл — добавьте его в `index.html` до `app.js`. `gen.py` подхватит его сам.

## 2. Кто за что отвечает

- **config.js** — `LS_KEY`, `DEFAULT_VEHICLE_ID`, `ADMIN_EMAIL` (адрес для кнопки
  «Отправить админу»), `FUELS` (с регэкспами для голоса; «Газ» ловит
  `газ[а-я]*`, `гбо`, `пропан`, `метан`) и
  `FUEL_COLORS`, `FUEL_ALIASES` (старые метки → новые), `FUEL_LIST` (варианты в мастере),
  `EXPENSE_CATEGORIES`/`EXPENSE_BY_ID`,
`REMINDER_TYPES`/`REMINDER_BY_ID`, `ICON_EDIT`, `ICON_DEL`, `CHANGELOG`, `VOICE_ERRORS`,
  `APP_VERSION`, `ANOMALY` (marginPct/minL100 для мягкого флага расхода), `UPDATE_INFO_URL`, `DEFAULT_STYLE`, `STYLES` (массив `{id, name, desc}`:
  `classic`, `gauges`, `buckets`, `diagnostic`, `compare`, `panel`),
  `DONATE` — только ссылки перевода: `payUrl` (страница Сбера по номеру
  телефона автора) и `sbp` (общая СБП-страница). Реквизитов для ручного ввода
  и данных карты в приложении нет; номер телефона — публичный параметр ссылки.
  Реквизиты живут на странице проекта. Функций нет.
- **core.js** — `FL.el(id)`, `FL.fmt(v,d)`, `FL.esc(s)`, `FL.uid()`, `FL.num(v)`,
  `FL.pad2(n)`, `FL.plural(n,...)`, `FL.isoLocal`, `FL.dateShort`, `FL.dateFull`,
  `FL.dateStamp`, `FL.timeOf`, `FL.monthShort`, `FL.nfCache`; `FL.lsGet(key, fallback)` /
  `FL.lsSet(key, value)` — единственный способ читать и писать `localStorage`
  (кроме инлайн-скрипта темы в `index.html` и `store.js`, где нужен признак переполнения).
- **store.js** — состояние `FL.entries`, `FL.expenses`, `FL.reminders`, `FL.vehicles`,
  `FL.activeVehicleId`, `FL.vehicle`, `FL.editingVehicleId`, `FL.storageOk`;
  нормализация (`normalizeEntry`, `normalizeExpense`, `normalizeReminder`,
  `normalizeVehicle(s)`, `normalizeFuel`, `normalizeRatio`, `sanitizePhoto`),
  `saveState`, `loadState`, `syncVehicle`,
  `getVehicleById`, выборки (`FL.store.activeList`, `activeExpenses`, `activeReminders`,
  `vehicleEntriesCount`, `vehicleLabel`, `expenseLabel`, `expenseColor`), `revision()`.
  Топливные поля (2.0.17): у авто `fuel` (основное, по умолчанию `АИ-95`), `fuel2`
  (второе или `""`), `ratio` (поле 0,3…3, по умолчанию 1; с 2.2.1 хранится для
  совместимости и в формулы расхода/остатка не входит),
  `tank2`/`extra2` (бак второго топлива); у записи `vol`/`fuel` и `vol2`/`fuel2`
  (второе топливо необязательно: `vol2 > 0` только вместе с валидным `fuel2 != fuel`).
  Старые записи и авто без второго топлива читаются как раньше: `vol2 = 0`, `fuel2 = ""`,
  `ratio = 1`.
  `saveState(source)` логирует размер, источник и ревизию и предупреждает о пустом
  сохранении; `loadState` не подменяет непустые данные пустым состоянием, демо создаёт
  только при реально первом запуске. `applyData` выбирает `activeVehicleId` по машине
  с записями (`bestVehicleByEntries`), если в данных нет валидного `activeVehicleId`;
  явный id пользователя имеет приоритет.
  Поля напоминания: `dueDate`, `dueOdo`, `everyKm`, `everyMonths`, `lastDone`,
  `lastOdo`, `doneDate` (подробно — §8).
  Низкоуровневый IndexedDB спрятан в `FL._db = {open, get, put, snapshot, latestSnapshot}`;
  `dbDelete` используется внутри `store.js` для удаления осиротевших ключей `photo:*`
  (в `FL._db` не экспортируется — это норма, не менять API);
  состояние хранилища — `FL.storage = {db, reason, readFailed}`, предупреждение для
  баннера — `FL.storageWarning` (2.0.21). `touch(source)` — единственный источник
  `revision()`. `purgeVehicle(id)` удаляет авто вместе с его записями, расходами и
  напоминаниями; `dropDemo()` / `noteAdded(id)` / `lastAdded()` / `clearLastAdded()` —
  демо и «Отменить последнюю добавленную».
- **parse.js** — `parseFill(text)` → `{odo, vol, vol2, cost, ppl, fuel, fuel2, full}`;
  числа словами, склейка тысяч, относительные даты, топливо на слух.
  `fuelVolumes(text)` привязывает объёмы к названиям топлива («40 литров 95-го и
  30 литров газа») выбором пар один-к-одному по минимальному расстоянию; при двух
  видах `vol2/fuel2` заполняются, цена за литр из общей суммы не выводится.
  С 2.3.6 `fuelMatch` не считает голое число маркой в контексте цены/объёма
  («по 95 рублей» — цена, «95 л» — объём), а формы слова «газ» не ловят
  «Газпромнефть». С 2.3.7 `fuelMatch` пропускает число и перед единицами
  энергии (`кВт·ч`/`kWh`/`киловатт`): `parseFill("95 кВт·ч")` → `fuel="КВт·ч"`,
  `vol=95`; тезис 2.2.0 о защите порядком в `FL.FUELS` был ошибочным.
  Следствие: голое «95 литров» тоже не считается маркой (метка остаётся
  пустой/по умолчанию авто) — ожидаемое поведение после P5.0.
- **analyze.js** — `FL.analyze.analyze()` с кэшем по `store.revision()`.
  С 2.3.6 расход считается раздельно по **типам** топлива: `fuelGroup(label)`
  объединяет марки бензина (`АИ-*`, кроме явно заданной `vehicle.fuel2`) в
  группу `__АИ`; газ, ДТ, кВт·ч и второе топливо из настроек идут отдельно.
  `groupByFuel()` собирает записи по группам; `fuelConsumption(label, list, chainList)`
  считает `ff`/`avg`/`method` и `rows` по общей цепочке `chain`, а объёмы, цены
  и `fills` — по своей метке `list`. `a.rows` собираются из `groupRows` по
  группам без дублирования строк; `fuelGroup` экспортирована для `report.js` и
  тестов. Старые чеки с двумя топливами в одной записи (`vol2/fuel2`) разводятся
  на две синтетические записи без потери литров. Доминантный по объёму вид — первый
  (`byFuel[0]`), его `avg` — главный показатель. `fuelRatio()`/`entryEqVol()` —
  наследие прежней модели и больше в расчёт не входят.
  Итоги `analyze()`: `byFuel[]` (по каждой метке `{label, avg, totalVol, totalCost,
  avgPrice, fills, ff, delta}`, где `avg/ff` — из общей цепочки группы),
  `avg`/`ff`/`best`/`worst`/`delta` — по доминантному,
  `avg2`/`ff2` — по второму, `totalVol` (доминантный), `totalVol2` (второй),
  `totalLitres` (все литры), `totalCost`, `avgPrice`, `costPerKm` (при двух видах —
  `totalCost / totalDist`, иначе расход доминантного × средняя цена).
  `tankEstimate` считает остаток по каждому баку своей цепочки: `level/pct/cap`
  (основное топливо `vehicle.fuel`, всё без `vehicle.fuel2` — смешанные марки
  бензина не обнуляют бак) и `level2/pct2/cap2` (второе топливо `vehicle.fuel2`,
  ёмкость `vehicle.tank2`, без отсечки; легаси-чек `vol2/fuel2` тоже входит).
  С 2.2.1 у каждого бака свой `pkm` (`pkm1` — расход основного, `pkm2` —
  второго), остатки и запасы хода не складываются; `range = level1 / pkm1`,
  `range2 = level2 / pkm2` (если своего расхода нет — `range2 = null`).
  С 2.0.24 между записями уровень уменьшается на пройденный пробег × `pkm`
  своего бака, поэтому «полный» бак больше не остаётся полным навсегда.
  Отрезки «полный бак → полный бак» — по методу полного бака (§4/пред. версии).
  С 2.3.3: если завершённых отрезков `dist > 0` нет (только частичные или все
  `incomplete`), расход считается предварительно через `segmentAvg(list)`:
  база — первая по времени запись с одометром (её объём не входит), пробег —
  `totalDistance`, топливо — сумма `vol` записей после базы; при < 2 записей с
  пробегом или пробеге ≤ 0 `avg = null`. `method` ставится по фактическому
  источнику: `"full"` только при `seg.dist > 0`, иначе `"segment"`. Единая
  подпись метода — `FL.analyze.methodLabel(a)` (`"по методу полного бака"` /
  `"предварительно · по частичным заправкам"`), она же в `basisNote(a)` и PDF.
- **charts.js** — `renderLine`, `renderBars`, `renderGauge`, `updateGaugeNeedles`.
  Режим графика живёт в `FL.chartMode` (`consumption` / `price` / `odo` / `sum`),
  данные готовит `dashboard.js`. `renderGauge(primary, secondary)` принимает объекты
  `{v, label, color}` (числа тоже понимает — тогда прежние янтарь/синий) и строит
  скелет SVG один раз: шкала от 0 с шагом 2, верхняя граница кратна 2 и растёт под
  максимум. Стрелки и дуги двигаются через `transform` и `stroke-dashoffset`
  (`updateGaugeNeedles`), `innerHTML` по кадрам не пересобирается. Цвет стрелки,
  дуги и центра — `FL.FUEL_COLORS` вида топлива; второй вид рисуется по внутреннему
  радиусу, чтобы дуги не перекрывались.
- **report.js** — `FL.report.exportJSON`, `exportJsonManual`, `backupPayload`,
  `exportCsv`, `exportExcel`, `download`, `autoBackup(force)`, `canAutoBackup`,
  `printReport`, `compareVersions`. Копии — `Downloads/Топливо/`.
  С 2.3.1 CSV/Excel выгружают весь автопарк (13 колонок, `csvRawNum` — десятичная
  запятая, кавычки для `;`/кавычек/переносов, Excel `Number`/`FL.esc`).
  PDF/HTML-отчёт печатает литры и кВт·ч раздельно, «АИ-95 + Газ» в колонке
  топлива; расход — по типам/меткам (марки бензина — одна группа, газ/ДТ/кВт·ч
  отдельно), подпись «Второе топливо (…) учитывается отдельно».
- **voice.js** — `startVoice`, `stopVoice`, `applyVoice`, `showRec`, `setRecText`,
  `fabState`; мост `window.AndroidVoice` либо `SpeechRecognition`. Нативные колбэки:
  `__voiceOnStart`, `__voiceOnResult`, `__voiceOnEnd`, `__voiceOnError`.
  Ошибки распознавания нормализуются через `voiceErr(code)` поверх
  `FL.VOICE_ERRORS` по кодам Android `SpeechRecognizer` (6 — таймаут речи,
  7 — не расслышал, 8 — распознаватель занят, 9 — нет доступа к микрофону);
  `__voiceOnError` завершает сессию для любого кода, иначе индикатор записи
  остаётся включённым. В `applyVoice`, если распознан объём, но не пробег,
  пробег авто-подставляется из `FL.analyze.maxOdoValue()` (история, без `commit()`).
  Диалог ответа (`showVoiceAnswer`) открывается через `FL.openDialog` (§3.2).
  С 2.3.6 `stopVoice` не финализирует пустой текст сразу: ставит
  `stopRequested/finishing`, ждёт `__voiceOnResult`/`__voiceOnEnd`/`onend` до
  1200 мс (`stopTimer`), хранит промежуточный `voiceInterim`; `finalizeVoice`
  применяет текст один раз (`finalized`), поэтому короткие фразы не теряются,
  а ошибка без текста показывает тост. Перезапуск `onend` — только при
  `listening && !finishing && !stopRequested`.
- **ui.js** — `FL.toast`, `FL.openDialog`, `FL.closeDialog`, `initTheme`, `applyTheme`
  (внутренняя), `systemIsNight`, `FL.applyThemeFromSystem`, `FL.themeMode`/`FL.themeActual`,
  `breakdownRows` (общая разбивка), `copyLegacy`, `FL.copyText` (буфер с откатом на
  `execCommand`), `shareText`, `emailText(to, subject, text)`
  (мост `AndroidFiles.emailText`, иначе `mailto:`). В режиме auto `data-theme` ставится
  по фактическому системному флагу, а не только через CSS-медиазапрос.
  `initStyle` читает `localStorage["fuel-log.style"]`, проверяет id по `FL.STYLES` и
  пишет результат в `FL.styleMode` (по умолчанию `FL.DEFAULT_STYLE`).
- **entries.js** — `saveEntry`, `undoLast`, `recentEntries`, `lastFuel`, `lastPpl`,
  `markOnboarded`, `dropDemo`, `maybeOnboard` (онбординг; вызывается из `main.js`).
  `saveEntry` проставляет `vehicleId` активного авто и прогоняет запись через
  `normalizeEntry`, поэтому `vol2/fuel2` не могут сохраниться без объёма и валидной
  метки; id добавленной записи запоминается (`FL.store.noteAdded`/`lastAddedList`,
  пакет двух видов). С 2.3.6 `undoLast` удаляет только записи из `lastAdded*`,
  спрашивает `confirm` с датой и объёмом и после успеха очищает список; fallback
  на самую новую запись убран — повторное нажатие пишет «Нет только что
  добавленной записи». `maybeKeyMigration` удалена в 2.0.21 (предупреждение 1.7.9
  больше не актуально).
- **dashboard.js** — `renderAll()` → `renderByStyle()` и всё для «Классики».
  `renderByStyle()` переключает контейнеры `#dashClassic`/`#dashAlt` через `hidden`:
  для `classic` вызывает полный набор блоков (`renderVehicle`, `renderKpis`,
  `renderTank`, `renderOwnership`, `renderMainChart`, `renderMonths`, `renderBreakdown`,
  `renderTable`); для остальных стилей зовёт рендер из `styles.js` (по имени стиля).
  Также `renderKpis`, `renderTank`, `renderMainChart`, `renderMonths`, `renderBreakdown`,
  `renderOwnership`, `renderTable`, `renderDemoBanner`, `renderStorageBanner`,
  `renderReminderBanner`, `emptyJournal`, `basisNote(±Html)`, `anomalyMarginPct`,
  `animateGauge`, `commit()`.
  «Залито» и разбивка по видам используют `totalLitres` (фактические литры),
  расход — приведённый `avg`; `renderTank` показывает второй бак (`#tankLine2`)
  только когда у авто есть второе топливо. `renderTable` отличает «записей нет» от
  «поиск отсеял всё», печатает оба топлива и литры «40,0 + 30,0». С 2.0.19 метки
  видов топлива (`secondary.label` в `renderKpis` и `s.label` в `renderMainChart`)
  прогоняются через `FL.esc`, чтобы враждебная метка не внедрила разметку.
- **styles.js** — альтернативные стили главного экрана: `renderGaugesStyle` (Слои),
  `renderBucketsStyle` (Баки), `renderDiagnosticStyle` (Диагностика),
  `renderCompareStyle` (Сравнение), `renderPanelStyle` (Пульт) и их хелперы
  `stTile`, `fillsSub`, `maxTankCap`, `stylePrev`, `segStats`, `prevStats`, `curStats`.
  «Слои» и «Диагностика» берут прошлый расход из `prevStats` (все отрезки полного бака,
  кроме последнего), «Сравнение» — прошлые отрезки `↦` последний (`segStats` считает
  заправки между `from` и `to` отрезка и приводит объём второго топлива). «Баки»
  считают число баков по `totalEq`, а подпись показывает фактические литры.
  Стили ничего не сохраняют: данные трогает только `commit()` в `dashboard.js`.
- **screens.js** — расходы, напоминания, гараж/авто, правка записи,
  `openEdit`/`deleteEntry`; `fillSelectOptions` заполняет списки категорий и типов;
  `vehicleFuelsLine` печатает «АИ-95 · бак 55 л + Газ 44 л»; форма авто хранит
  `fuel`, `fuel2`, `tank2`, `extra2`, `ratio`; `openEdit` подставляет `vol2/fuel2`.
  `completeReminder` переносит `lastDone`/`lastOdo` на сегодня
  и текущий пробег и продлевает `dueDate`/`dueOdo` (или ставит `doneDate` для разовых).
- **settings.js** — `openSettings`/`closeSettings` (закрывает и листы
  `closeSettingsSheets`), «Что нового» (`FL.toggleChangelog`, список
  `#changelog` в диалоге `#changelogDialog`), `renderStyleSelect` и
  `renderStyleDesc` (`#styleSelect` из `FL.STYLES`, текущий — `FL.styleMode`,
  описание стиля — `#styleDesc`), `renderLogMeta` (число строк и размер лога
  рядом с «Лог телефона»), политика конфиденциальности (`openPrivacy`) и
  поддержка автора: `openDonate`/`closeDonate` (шторка `#donateDialog` через
  `FL.openDialog`), `openDonateUrl` (мост `AndroidFiles.openUrl`, иначе
  `window.open`), `openDonatePay`.
- **wizard.js** — `var wiz` (шаг и данные), `openWizard`, `renderWizard`, `wizNext`,
  `closeWizard`, `readPhoto`, `openPhoto`, `helpContent`, `wizFuelOptions`,
  `wizNumberField`. Пять шагов прежние; если у авто задано второе топливо, на шаге
  «Сколько залито» появляется поле `#wizInput2`, на шаге «Топливо» — второй ряд
  `data-fuel2` с вариантом «Нет», на шаге цены — вторая цена. `cost` пишется как
  `ppl*vol + ppl2*vol2`; при пустом втором объёме запись сохраняется без `vol2/fuel2`.
  С 2.0.19 `wizNumberField` и поле пробега прогоняют введённое значение через
  `FL.num()` (только число) и `FL.esc(id/unit)` — значения приходят из голосового
  разбора, т.е. контролируются вводом; без экранирования атрибут `value`
  был уязвим к HTML-инъекции.
- **update.js** — `checkUpdate`, `installUpdate`, `checkUpdateAtStart`,
  `scheduleStartupUpdate`, `safeUpdateUrl` (только `https` и хосты GitHub —
  `github.com`, `objects.githubusercontent.com`, `raw.githubusercontent.com`);
  мост `AndroidFiles`:
  `fetchText(callback, url)` и `downloadAndInstall(url, name)` — без токена и заголовков
  авторизации. При входе выполняется одна проверка за запуск (`scheduleStartupUpdate` →
  `checkUpdateAtStart`): молча, после онбординга и только когда нет открытых диалогов.
  Если версия новее, открывается `#updateDialog` с предложением обновить, установка
  начинается по кнопке «Скачать и установить». Ссылка на APK проверяется ещё раз
  в `installUpdate`; чужой хост — отказ с тостом. Ручная кнопка использует тот же диалог.
- **import.js** — `importTextFile(text)` (JSON), `importCsvText(text)` (CSV),
  `importAnyText(text)` (JSON по первому символу `{`/`[`, иначе CSV); общий
  `window.__importGuard` против двойного чтения (нативный мост и `<input type=file>`
  в одном кадре). CSV: разделитель `;`, tab или `,` (выбирается по числу колонок в
  первой строке), шапка необязательна; колонки по названиям (дата/пробег/литры/
  топливо/полный бак/сумма) или позиционно `дата;пробег;литры;топливо;полный;сумма`;
  с 2.0.17 понимаются `литры2`, `топливо2` и отдельная колонка `газ` (объём второго
  топлива, метка берётся из настроек авто, если не задана).
  даты `ГГГГ-ММ-ДД` и `ДД.ММ.ГГГГ`, десятичная запятая, `да/1/true` для полного бака.
  Дубликаты определяются по `vehicleId + fuel + дата (после normCsvDate) +
  объём/пробег с допуском (0,06 л / 0,6 км)`: повторный импорт своего CSV даёт
  0 добавленных, старый округлённый CSV тоже распознаётся как дубль. Импорт
  реальных записей удаляет демо (`demo:true`) и выбирает активной машину с
  записями (`bestVehicleByEntries`), чтобы после импорта журнал не оставался пустым.
- **saf.js** — `FL.saf`: `backupName(d)` (имя `FuelLog_Backup_YYYY-MM-DD_HH-mm.json`),
  `parseBackup(text)` (плоский формат, конверт `data` и старый массив), `backup()`
  (мост `AndroidFiles.safSave(name, mime, text)`), `share()` — та же копия во
  временный файл `cache/share` и системный лист `ACTION_SEND` через
  `AndroidFiles.shareFile(name, "application/json", base64)` (для Яндекс.Диска и
  других целей «Поделиться»), `openRestore()` (мост
  `AndroidFiles.safOpen()`), `handleRestoreText(text)` (валидация и диалог
  подтверждения замены), `confirmRestore()` (замена через `FL.store.applyData` +
  `commit()`), `cancelRestore()`. Нативные колбэки: `__flSafExportDone(ok, code)`,
  `__flSafImportText(text)`, `__flSafImportError(code)`. Без Android-моста
  сохранение идёт через `FL.report.download`, восстановление — через скрытый
  `<input type=file id="fileRestore">`. Данные не дописываются, а заменяются;
  перед заменой показывается `#safRestoreDialog`, ошибки — `#safErrorDialog`.
- **widget.js** — `FL.widget`: `build()` (снимок JSON v1: расход, дельта, бак,
  запас хода, тренд; только агрегаты, без фото/заметок/АЗС), `push(force)` — отдать
  снимок в мост `AndroidWidget.pushState` с дедупликацией по строке, `consume()` —
  забрать одноразовое действие (`add[|fuel]`/`voice`) через `AndroidWidget.takeAction`,
  `markReady()`. Снимок отдаётся в `commit()` после `renderAll()` и один раз при старте.
  Нативная часть (в `gen.py`): `WidgetStore` (SharedPreferences `fuel_widget`),
  `WidgetBridge` (мост `AndroidWidget`), `WidgetViews` (RemoteViews + Canvas-спидометр
  и спарклайн), `FuelWidgetBase` и четыре провайдера `FuelGaugeWidget`,
  `FuelCompactWidget`, `FuelDualWidget`, `FuelTrendWidget`; deep link
  `fuellog://add?fuel=…` и `fuellog://voice` в `MainActivity` (`capture` до `loadUrl`,
  `onNewIntent` → `window.__flWidgetAction`). Виджет — только чтение.
- **notify.js** — `FL.notify`: `buildTriggers(reminders, a, now, snooze)` — чистая
  функция расписания (только будущие `at`, дата за `FL.NOTIFY.leadDays` дней до
  срока в 09:00, пробег при остатке ≤ `leadKm`, снуз на `snoozeDays` вне модели
  напоминания). С 2.3.6 `sampleReminders()` берёт все `FL.reminders` (не только
  активное авто), `sync()` передаёт `ctx.odoByVehicle = maxOdoByVehicle()` и
  каждый автомобиль считает km-триггер по своему пробегу; в заголовке при
  нескольких авто добавляется их название (`vehiclePrefix`). km-триггер
  срабатывает при `left <= leadKm`, включая просрочку (`left <= 0`, текст
  «Пора: …»), с дедупом по `fuel-log.notifyKm`; `sync()` — отдать расписание в
  мост `AndroidNotify.sync(json)`, `consume()` — забрать одноразовое действие
  `done|id` / `snooze|id` / `reminders` через `AndroidNotify.takeAction`,
  `setEnabled`, `requestPermission`, `clearSnooze`. `done` вызывает
  `completeReminder(id)` → `commit()`; нативный слой данные не меняет. Нативная часть (`gen.py`): `NotifyStore` (SharedPreferences
  `fuel_notify`: enabled, schedule, action), `NotifyBridge` (мост `AndroidNotify`,
  валидация JSON и обрезка полей), `NotifyScheduler` (AlarmManager
  `setAndAllowWhileIdle`, без `SCHEDULE_EXACT_ALARM`), `NotifyHelper` (канал
  `fuel_reminders`), `NotifyReceiver` (показ уведомления, кнопки, перенос
  следующего будильника), `NotifyBootReceiver` (`BOOT_COMPLETED` /
  `MY_PACKAGE_REPLACED`), drawable `ic_stat_fuel`; `MainActivity` — мост
  `AndroidNotify`, `REQUEST_NOTIFY_PERM` (8006), `capture` до `loadUrl` и в
  `onNewIntent`, `requestNotifyPermission`, снятие моста в `onDestroy`.
- **events.js** — `bindEvents()`: FAB, мастер, экраны, формы, лог, импорт, resize;
  FAB-жест изолирован в объекте `fabTag = {timer, pressing, recording}` (короткий тап →
  `openWizard(null)`, удержание 520 мс → `FL.voice.startVoice()`, отпускание/`pointercancel`/
  `pointerleave` → `FL.voice.stopVoice()`); при `visibilitychange` (hidden) и `blur` окна
  запись голоса сбрасывается, чтобы распознавание не зависло фоновым;
  `#styleSelect` (change) пишет `FL.styleMode` и `localStorage["fuel-log.style"]`,
  логирует `style: -> <id>` и вызывает `FL.renderByStyle()` — без `commit()`;
  в форме напоминания подставляет якоря `lastDone`/`lastOdo` (см. §8); `logMail`
  собирает письмо админу — шапка с версией и датой плюс весь текст лога (§9).
  С 2.0.3 точечно логирует действия: добавление/правку/удаление
  записи, расхода и напоминания, смену авто, экспорт и автобэкап. С 2.0.21 удаление
  авто идёт через `FL.store.purgeVehicle` (записи, расходы и напоминания удаляются
  вместе с ним), журнал изменений раскрывается делегированием по `data-clg`, поиск
  в таблице срабатывает после паузы 150 мс (`tableSearch`).
  С 2.0.17 форма авто отправляет `fuel/fuel2/tank2/extra2/ratio` (при `fuel2 = ""`
  баки второго топлива обнуляются), мастер ловит `data-fuel2` и сбрасывает `vol2/ppl2`
  при выборе «Нет», правка записи сохраняет/сбрасывает `vol2/fuel2`.
  В 2.3.5: `#styleSelect` после `renderByStyle()` вызывает `renderStyleDesc()`;
  `btnDataBackupOpen`/`btnDataImportOpen`/`btnChangelogOpen` открывают
  `#dataBackupDialog`/`#dataImportDialog`/`#changelogDialog`, кнопки
  `dataBackupClose`/`dataImportClose`/`changelogClose` закрывают их;
  `btnCloudShare` вызывает `FL.saf.share()`; экран настроек разбит на группы
  «Оформление», «Напоминания», «Отчёты», «Данные», «О приложении».
- **app.js** — `FL.chartMode`, `FL.tableQuery` и публичный API: `FL.openWizard`,
  `FL.saveEntry`, `FL.renderAll`, `FL.openReminders`, `FL.bindEvents`, `FL.lastFuel`,
  `FL.initTheme`, `FL.initStyle`, `FL.renderByStyle`, `FL.renderStyleSelect`,
  `FL.maybeOnboard`.
- **main.js** — перехват `console.*`, `error`, `unhandledrejection` в `FL.log`
  (уходит в нативный лог), `init()` по `DOMContentLoaded`; после `bindEvents`,
  `initTheme` и `initStyle` загружает состояние и после онбординга вызывает
  `FL.scheduleStartupUpdate()` (см. §2 update.js).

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
3. **Любое изменение данных идёт через `commit()`.** Он делает: `touch` (инвалидация
   кэша), лог, `saveState`, `renderAll`, `autoBackup`.
4. **Ревизию состояния поднимает `FL.store.touch(source)`, а не `saveState()`.**
   `commit()` вызывает `touch()` перед сохранением, `applyData()` — после загрузки.
   `saveState()` ревизию не меняет. Кэш `analyze` привязан к `revision()`: мутация
   без `touch()` оставит расчёт устаревшим.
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
11. **CSP в `index.html` не ослаблять.** `default-src 'none'`, скрипты и стили только
    свои (`'self'` + `file:` + `'unsafe-inline'` для инлайн-скрипта темы), сеть —
    только `https://raw.githubusercontent.com` и `https://api.github.com`. Внешние
    скрипты, шрифты, CDN и фреймы не подключать: в WebView есть Java-мост, и любая
    сторонняя загрузка становится каналом доступа к файлам и установщику.
12. **Сетевые и файловые мосты проверяют вход.** `FilesBridge.fetchText` ходит только
    на `raw.githubusercontent.com`, `github.com`, `api.github.com`,
    `objects.githubusercontent.com`; `installApk` — только `github.com` и
    `objects.githubusercontent.com` и проверяет сигнатуру `PK\x03\x04`; имена файлов
    проходят `safeFileName` (без `/`, `\`, `..` и управляющих символов). Не ослаблять:
    эти методы вызываются из JS, где возможна инъекция.
13. **Второе топливо — аддитивные поля, семантика раздельного учёта.** У авто
    `fuel2` (пусто — одно топливо) и `tank2` (ёмкость второго бака, без отсечки);
    поле `ratio` хранится, но в формулы не входит (с 2.2.1 — включая остаток
    и запас хода). У записи `vol2/fuel2` допустимы
    и учитываются как отдельная цепочка расхода. Расход и графики считаются
    раздельно по типам топлива: бензиновое семейство (все `АИ-*`, кроме метки,
    явно назначенной `vehicle.fuel2`), газ, ДТ, кВт·ч. Марки бензина внутри
    семейства (АИ-92/95/98/G95/G100) идут одной цепочкой полных заправок и дают
    общий расход и запас хода; разбивка объёмов, цен и таблица показывают метки
    как есть. Бензин с газом/ДТ/кВт·ч не объединять; «Залито» — по фактическим
    литрам обоих видов. Не переименовывать поля: это миграция данных.
14. **Виджет — только чтение.** `js/widget.js` не вызывает `commit()`, не пишет
    в localStorage/IndexedDB и не меняет записи. Снимок отдаётся через
    `FL.widget.push()` после `renderAll()` в `commit()` и один раз при старте.
    В снимке только агрегаты (расход, бак, запас хода, тренд) — без АЗС, фото
    и заметок; deep link `fuellog://add?fuel=…` валидирует метку по
    собственным ключам `FL.FUEL_COLORS` и открывает мастер, а не пишет данные сам.
15. **Уведомления о напоминаниях — только расписание и показ.** Единственный
    владелец сроков — `FL.analyze.reminderDue/reminderStatus` в JS; нативный слой
    не читает IndexedDB и не меняет `FL.reminders`. Действия из уведомления
    возвращаются в JS deep link (`done|id` / `snooze|id` / `reminders`), где
    `done` идёт через `completeReminder(id)` → `commit()`, а `snooze` хранится
    вне записи (`fuel-log.notifySnooze`). Снуз сбрасывается при «Готово»,
    удалении и правке напоминания. Точные будильники (`SCHEDULE_EXACT_ALARM`) не
    запрашивать; `POST_NOTIFICATIONS` — только по тумблеру в настройках; новые
    Java-классы не класть в блок `// >>> updater` (RuStore-сборка его вырезает).

## 4. Хрупкие места (проверять после каждой правки)

- `store.touch()` — единственный источник `revision()`. Не возвращать `_revision++`
  в `saveState`: кэш `analyze` перестанет реагировать на изменения без сохранения.

- `FL.openDialog` — был рекурсивным вызовом. Сейчас тело: `showModal`, иначе `open`.
- `bindEvents` — список подписок должен совпадать с id в `index.html`;
  блок FAB обёрнут в `if(fab)`, иначе падение на отсутствующем `#fab`.
- FAB-жест — состояние в `fabTag = {timer, pressing, recording}`; долгое нажатие (520 мс)
  стартует голос, отпускание/`pointercancel`/`pointerleave` останавливают и НЕ открывают
  мастер, короткий тап открывает `openWizard(null)`. Сброс записи при `visibilitychange`
  (hidden) и `window blur`. Не возвращать простой `setTimeout` без флага `recording` —
  иначе долгий тап откроет мастер после отпускания.
- `stopVoice` (2.3.6) — гонка между отпусканием кнопки и колбэком завершения:
  `stopRequested` + `stopTimer` (1200 мс), `finalized` не даёт применить текст
  дважды, `voiceInterim` сохраняет промежуточный веб-результат, `finalizeVoice`
  применяет `(voiceFinal + voiceInterim)` один раз. Не финализировать пустой
  текст сразу в `stopVoice` и не убирать таймер/флаги без воспроизведения сценария.
- `saveEntry` → `normalizeEntry` — запись молча отбрасывается, если `vol <= 0`.
  С 2.0.17 здесь же обнуляются `vol2/fuel2`, если нет объёма или метка совпала
  с основным топливом.
- Второе топливо (2.0.17) — расход считается **раздельно по типам топлива**
  (с 2.3.6: марки бензина — одна группа, газ/ДТ/кВт·ч отдельно; `byFuel` —
  разбивка по фактическим меткам), а не приведением через `ratio`. `vol2/fuel2`
  в одной записи — легаси: при подсчёте разводятся на отдельную цепочку, чтобы
  литры газа не терялись. Поле `ratio` в настройках авто сохраняется, но в
  формулы расхода больше не влияет. `avgPrice` — ₽ за фактический литр по всем
  чекам; `costPerKm` при двух видах — `totalCost / totalDist`.
- Отрезки «полный бак → полный бак» строятся **внутри своего типа**: газовые
  заправки не создают отрезок с бензиновыми, а марки бензина идут общей цепочкой.
  Первая заправка цепи — якорь, её объём в расход не входит (только заправка
  `to`), иначе расход завышается.
- Остаток второго бака (2.2.1) — `tankEstimate.level2` из заправок второго
  вида (`vehicle.fuel2`) с потолком `vehicle.tank2` (без отсечки). У каждого
  баланса свой `pkm`: `pkm1` — расход основного вида, `pkm2` — второго;
  остатки и запасы хода **не складываются** (`ratio` не применяется), вторая
  строка показывает свой `range2`. Если расхода своего вида нет, `pkm1`
  берётся у главного вида (`a.avg`), `range2` остаётся пустым.
- Разбивка «По видам топлива» — стоимость чека не делится между видами: ₽/л
  показывается только у заправок одним видом. Не «улучшать» делением суммы.
- Голос: `fuelVolumes` сопоставляет объёмы и названия один-к-одному, порядок слов
  свободный. Менять эвристику только с прогоном фраз с единицами у каждого объёма:
  «40 литров 95-го и 30 литров газа», «95-й 40 литров, 92-й 30 литров»,
  «аи 95 40 литров газа 30 литров». Фразы без единицы у второго объёма
  («95-й 40 литров, 92-й 30», «аи 95 40 литров газа 30») текущий парсер не
  поддерживает — известное ограничение (P5.3/TODO), не считать их рабочими.
  С 2.3.7 число перед `кВт·ч`/`kWh`/`киловатт` — не марка; следствие P5.0:
  «95 литров» без явной марки даёт `fuel=null` (метка из настроек авто при
  сохранении), а не АИ-95 — это не потеря объёма.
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
- `maybeKeyMigration` — удалена в 2.0.21 вместе с обработчиками `keyMigrationLater`/
  `keyMigrationExport`. Разметка `#keyMigrationDialog` удалена в 2.3.7;
  не возвращать функцию в `app.js`/`main.js` без разметки и наоборот.
- Подпись в CI: `gen.py` берёт ключ из `FUEL_LOG_KEYSTORE_B64` и пароль из
  `FUEL_LOG_STORE_PASS`; без них сборка падает. Не добавлять fallback на ключ,
  закоммиченный в репозиторий.
- 2.0.0 не устанавливается поверх 1.7.9 — другая подпись. Это ожидаемо: экспорт JSON,
  удаление 1.7.9, установка 2.0.0, импорт. Не «чинить» это переподписью старого APK.
- `scheduleStartupUpdate` — одна проверка за запуск через `FL.whenDialogsFree`:
  старт через 1,2 с, пока открыт любой `dialog[open]` — до 6 попыток по 1,5 с.
  Ошибки при старте молчат. Не вызывать `checkUpdate` напрямую из `init()` — это
  покажет тосты и сломает «тихий» сценарий. Флаг — `FL._updateChecked`.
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
- Спидометр (2.0.20) — `renderGauge` в `charts.js` строит скелет один раз, дальше
  двигаются только `<g id="gn1|gn2">` (transform) и `<path id="ga1|ga2">`
  (stroke-dashoffset). Не возвращать пересборку `innerHTML` по кадрам и фиксированную
  шкалу 4…16: шкала всегда от 0, шаг делений 2, верх = `ceil((max+2)/2)*2`; при
  `avg === null` шкала 0…2 и подпись «Расход ещё не рассчитан». Дуга второго вида — по
  радиусу `R-15` (иначе короткая дуга перекрывает основную), стрелки `R-24` / `R-38`.
  `renderGauge` вызывается только из `renderKpis`; анимация — `updateGaugeNeedles`.
  Переключатель `.seg button` слушает `getAttribute("data-mode")` циклом, а не
  `forEach` по `NodeList` — старые WebView этого не умеют.
- Интерактивный спидометр (2.0.6–2.0.7, переписан в 2.0.20) — тап по `#gauge` вызывает
  `FL.animateGauge` (`dashboard.js`): стрелки мгновенно уводятся в 0
  (`updateGaugeNeedles(…, true)`), затем через 16 мс едут к цели CSS-переходом 0,6 с,
  а «Средний расход» и «Цену километра» досчитывает `paintGaugeText` кадрами по 16 мс.
  `_gaugeAnim` отменяет предыдущую анимацию; данные не меняются. Повторный тап
  перезапускает анимацию с нуля. Не добавлять сюда ползунок/сброс и перетаскивание —
  пользователь их убрал.
- `bestVehicleByEntries` / `applyData` (2.0.12) — активная машина выбирается по
  записям, только если в данных нет валидного `activeVehicleId`. Импорт переключает
  активную машину, только когда у текущей 0 записей; не переключать насильно, иначе
  пользователь потеряет выбранный пустой автомобиль.
- Флаг расхода (2.0.12) — `segmentHigh` и `ANOMALY` (`marginPct` 25, `minL100` 10).
  Не возвращать жёсткие пороги 12 / 12 %: нормальный отрезок при высоком личном
  среднем не должен краснеть, а пометка значит «проверьте», не «ошибка».
- Подписи баз (2.0.12) — `basisNote(a)`/`#basisNote` и `<small>` в PDF должны совпадать
  с фактическими формулами `analyze()`: расход и ₽/км — по ff, остальное — по всем
  заправкам. Не подписывать среднюю цену «по полным бакам» — она по всем чекам.
  С 2.3.3 подпись метода везде берётся из `FL.analyze.methodLabel(a)`
  (`"по методу полного бака"` / `"предварительно · по частичным заправкам"`);
  `basisNote(a)`/`basisNoteHtml(a)` различают `full` и `segment` (и пустой журнал).
  Не хардкодить «по полным отрезкам» в стилях и PDF.
- Частичные заправки (2.3.3) — при отсутствии завершённых отрезков `avg` даёт
  `segmentAvg(list)`: база — первая по времени запись с одометром, её объём не
  входит, пробег — `totalDistance` (без скачка на `odoReset`), топливо — сумма
  `vol` после базы. Метод `full` приоритетен при `seg.dist > 0`; все `incomplete`
  дают `method = "segment"` (не `"full"`). `best/worst/delta` по `incomplete`
  не трогали — отдельная задача.
- Камера (2.0.13) — `CAMERA` объявлен в манифесте, поэтому `ACTION_IMAGE_CAPTURE`
  без runtime-гранта бросает `SecurityException`. Не убирать запрос
  `REQUEST_CAMERA_PERM` и откат `launchPicker`: при отказе пользователь всё равно
  может выбрать фото из файлов.
- Стили вынесены в `styles.js` (2.0.16+) — `renderByStyle()` остался в `dashboard.js`
  и выбирает вариант по `FL.styleMode`. Новый стиль: функция `render*Style` в
  `styles.js`, запись в `FL.STYLES` (`config.js`) и ветка в `renderByStyle()`. Хелперы
  `stTile`/`segStats`/`basisNoteHtml` общие для стилей и «Классики» — не дублировать.
- Столбики «Слоёв» — высота `20…96 %` от шкалы 4…16 л/100 км. Без ограничения при
  расходе выше 16 столбик вылезал за пределы блока; при правке формулы сохранять clamp.
- `safeUpdateUrl` (2.0.16+) — ссылка на APK из `version.txt` принимается только с
  `https://github.com`, `objects.githubusercontent.com`, `raw.githubusercontent.com`.
  Смена домена релиза требует правки `UPDATE_HOSTS`, иначе обновление отклонится.
- `safeFileName` в `FilesBridge` — имя файла из JS чистится до безопасного; expo:
  `Downloads/Топливо/`. Не заменять на `new File(dir, name)` без проверки.
- `installApk` проверяет сигнатуру скачанного файла (`PK\x03\x04`): HTML-страница
  ошибки или чужой файл до установщика не дойдут. Не убирать проверку — иначе
  при сбое GitHub API установщик откроет мусор.
- Коды голоса — Android `SpeechRecognizer` (6 таймаут, 7 нет совпадения, 8 занято,
  9 нет доступа). `FL.VOICE_ERRORS` — единственный источник текстов; не возвращать
  прежнюю путаницу (6 → «доступ запрещён»), из-за неё ошибки молчали.
- BOM в начале `index.html` (2.0.19) — снят `U+FEFF` перед `<!doctype html>`. На части
  прошивок webview срывался в quirks-режим и ломал вёрстку (белый экран). Файлы
  должны оставаться UTF-8 без BOM; при пересборке не возвращать символ обратно.
- Виджеты (2.3.0) — `WidgetStore.capture()` вызывается в `MainActivity.onCreate`
  ДО `loadUrl()`, иначе действие с рабочего стола потеряется при холодном старте;
  тёплый старт идёт через `onNewIntent` + `evaluateJavascript("window.__flWidgetAction…")`.
  Код виджет-моста и `capture` не класть внутрь блока `// >>> updater … // <<< updater`
  — RuStore-сборка вырезает его регуляркой. `RemoteViews` понимает только
  `LinearLayout`/`TextView`/`ImageView`/`ProgressBar`, спидометр и спарклайн — `Bitmap`
  через `Canvas`. `updatePeriodMillis` не меньше 30 минут (1800000) — это ограничение
  платформы; тёмная тема виджета — `res/values-night/colors.xml`, атрибуты Android 12+
  (`targetCellWidth`, `previewLayout`, `description`) — только в `res/xml-v31/`.
  В `WidgetViews` строка бака на «Приборе» видима и без данных: в ней заглушка
  «Добавьте заправку». Метка из deep link проверяется `hasOwnProperty` по
  `FL.FUEL_COLORS`, а не истинностью (`"toString"`/`"__proto__"` иначе проходят).
- Уведомления (2.3.2) — `buildTriggers` не создаёт триггер для даты, если окно
  `leadDays` уже началось (`at <= now`), и для просроченных: это осознанная
  семантика (повтор о просрочке — баннер `renderReminderBanner`). km-триггер
  срабатывает только при `sync()` (открытие/запись пробега) с `at = now + 2 с`
  и дедуплицируется массивом ключей `fuel-log.notifyKm`; при добавлении нового
  km-напоминания ключ другой, уведомление возможно снова. Снуз хранится в
  `fuel-log.notifySnooze` (`{id: untilMs}`), очищается при `completeReminder`,
  удалении и правке. `setAndAllowWhileIdle` неточный (без разрешения), в Doze
  окно может задержаться; после force-stop будильники платформой снимаются до
  следующего запуска, после перезагрузки расписание восстанавливает
  `NotifyBootReceiver`. `MainActivity` остаётся `exported=true` (лаунчер), поэтому
  явный intent с `fuellog://reminder-done` от другого приложения технически
  возможен — id проверяется по `FL.reminders` в `consume()`, но не по источнику.
- Фото (2.3.6) — новые фото сжимаются до 900 px, JPEG q 0.6, цель 300 КБ
  (жёсткий лимит `MAX_PHOTO_BYTES` 2 МБ остаётся для старых/импортируемых).
  Data-url не хранятся в `state`, снапшотах и localStorage: фото лежат в `kv`
  ключах `photo:e:<id>` / `photo:x:<id>`, в состоянии только `photoIds`;
  `loadState` догидратирует их в память. При удалении записи/расхода осиротевший
  ключ удаляет `syncPhotos`. `backupPayload`/SAF-копия по-прежнему включают фото.
- Остаточные риски 2.3.6 (приняты, не чинить без ТЗ) — битый, но существующий
  `state` не восстанавливается из снапшота; `dbPromise` не переоткрывается до
  перезапуска после сбоя IDB; снапшоты и localStorage не содержат data-url фото
  (из старого снапшота без ключей `photo:*` фото теряются; старые снапшоты с
  фото вытесняются после 10 сохранений); без IndexedDB фото в localStorage не
  сохраняются; после force-stop будильники снимаются до запуска/перезагрузки;
  `REQUEST_INSTALL_PACKAGES` на части прошивок требует системного подтверждения.

## 5. Правила правки (для ИИ)

- Одна задача — одна правка. Рефакторинг — отдельная задача с отдельным ревью.
- Перед правкой прочитать функцию целиком и её вызовы через `grep` по `js/`.
- После правки: `node --check` на каждом изменённом файле (если node нет локально —
  проверить синтаксис через `esprima` в Python: `py -m pip install esprima` и
  `esprima.parseScript(open(file,encoding='utf-8').read())`, либо полагаться на CI).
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
13. Настройки → «Главный экран»: переключение на «Слои», «Баки», «Диагностика»,
    «Сравнение», «Пульт» сразу меняет главный экран, описание под списком обновляется;
    возврат в «Классику» показывает полный экран без остатков другого стиля; выбор
    переживает перезапуск, данные не меняются.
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
19. С 2.3.7 диалога «Смена ключа подписи» и его разметки нет (удалена `#keyMigrationDialog`);
    `grep -rn keyMigration js/ index.html gen.py styles.css` — пусто (только история в `PROJECT.md`).
20. 2.0.0 не устанавливается поверх 1.7.9 (разная подпись). После удаления 1.7.9 и
    установки 2.0.0 онбординг предлагает «Восстановить из файла» и импорт JSON.
21. Настройки → Импорт и восстановление → Импорт CSV: файл `дата;пробег;литры;топливо;полный бак;сумма`
    (десятичная запятая допустима) добавляет записи; дубли определяются по
    `vehicleId + fuel + дата (после normCsvDate) + объём/пробег с допуском
    (0,06 л / 0,6 км)`, в логе `I importCsv: added=N skipped=M`.
22. «Поддержать проект» есть внизу главного экрана и на экранах «Расходы», «Сроки»,
    «Настройки»; на главной кнопка не пересекается с FAB. Шторка открывается поверх
    любого экрана и в любой теме, в логе `I screen: donate`. С 2.0.14 в шторке одна
    кнопка `#donatePay` — открывает `FL.DONATE.payUrl` (Сбер, перевод по номеру) через
    `AndroidFiles.openUrl`, иначе `window.open`; списка банков в приложении нет,
    кнопка открывает страницу Сбера по номеру телефона автора. Футер остаётся видимым при смене стиля главного экрана
    (`#dashClassic`/`#dashAlt` не должны его скрывать).
23. Импорт копии, где записи лежат на другом авто: активной становится машина с
    записями, демо исчезает, журнал показывает импортированные заправки (не пусто).
24. Пустой журнал различает причины: «Журнал пуст — добавьте первую заправку» и
    «У этого автомобиля нет записей» (когда данные есть у других авто).
25. Мастер → «Сфотографировать» открывает камеру (при первом разе — запрос доступа),
    «Из файлов» — выбор изображения; при отказе в доступе открывается выбор файла.
    Фото прикрепляется и сохраняется в записи.
26. Главный экран и PDF подписывают базы: «по полным отрезкам» (расход, ₽/км) и
    «по всем заправкам» (пробег, литры, траты, цена). Флаг расхода — только выше
    личного среднего на 25 % с пометкой «проверьте», а не как ошибка.
27. Обновление: если вторая строка `version.txt` ведёт не на GitHub (или `http://`),
    кнопка «Проверить обновление» показывает отказ и установщик не открывается;
    в логе `checkUpdate: refused apk url`.
28. В консоли нет CSP-ошибок: скрипты и стили грузятся с `file://` (в APK) и с
    `http://` (локальная проверка), экспорт JSON скачивается, внешних запросов
    кроме `version.txt` нет.
29. Импорт копии с враждебным `id` (`"><img onerror=…>`) не создаёт элементов и не
    выполняет код; повторный импорт того же файла даёт «уже было N», а не дубли.
30. Авто с двумя видами: в гараже «АИ-95 · бак 55 л + Газ 44 л»; после сохранения
    в мастере на шаге литров два поля, на шаге топлива два ряда с «Нет», на шаге
    цены две цены. `cost = ppl*vol + ppl2*vol2`.
31. Запись «40 л АИ-95 + 30 л Газ» (при любом `ratio`, в формулы расхода он не
    входит с 2.2.1): в KPI «Залито» 70 л (фактические), расход — по типу топлива
    (марки бензина общей цепочкой, газ отдельно), в баках две строки, разбивка
    делит проценты по фактическим литрам, таблица печатает «40,0 + 30,0» и оба
    топлива.
32. Мастер с «Нет» во втором топливе сохраняет запись без `vol2/fuel2`; правка
    записи сохраняет второе топливо, если оно было, и обнуляет при пустом объёме.
33. CSV `дата;пробег;литры;топливо;литры2;топливо2;полный;сумма` импортирует оба
    вида; колонка `газ` без `топливо2` берёт метку из настроек авто. Старый CSV
    без новых колонок и старые JSON-копии читаются без ошибок.

## 7. Сборка

```
py gen.py            # Windows; в CI — python3 gen.py
                     # создаёт app/, копирует assets, подставляет версию
gradle :app:assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

- `gen.py` читает версию из первой строки `version.txt` и сам подставляет
  `APP_VERSION` в `assets/js/config.js` и `versionCode` в `app/build.gradle`.
  `versionCode = major*10000 + minor*100 + patch` (2.0.12 → 20012), поэтому при
  выпуске он растёт сам; `applicationId` и ключ подписи не меняются. Fallback на
  закоммиченный `signing.b64` удалён: без `FUEL_LOG_KEYSTORE_B64` (или
  `FUEL_LOG_KEYSTORE_PATH` локально) сборка не подпишется — тихой подписи старым
  ключом больше нет.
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
- CI — `.github/workflows/build-apk.yml`: три job. `build` (права `contents: read`)
  собирает APK, `rustore` (те же права) собирает RuStore-вариант (артефакт
  `fuel-log-rustore-apk`; в нём нет `REQUEST_INSTALL_PACKAGES`, ссылок
  `github.com/.../releases` и `assets/donate.html`), `release` (права
  `contents: write`, environment `release`) скачивает артефакт `fuel-log-apk`,
  считает `app-release.apk.sha256` и публикует релиз `v<версия>`, если такого
  релиза ещё нет. Экшены закреплены по полному SHA; в workflow только ссылки
  `secrets.*`, значений секретов нет. Пуш в `main` запускает сборку и публикацию.
- Защита репозитория: `main` защищён от force-push и удаления (правила действуют и на
  админов), включены secret scanning + push protection, Dependabot alerts и security
  updates, CodeQL, private vulnerability reporting, обязательный SHA-пиннинг экшенов,
  права workflow по умолчанию `read`.
- Выпуск версии: одновременно поднять первую строку `version.txt`, ссылку во
  второй строке, `FL.APP_VERSION` и запись `{version, date, items}` в `CHANGELOG`
  (`config.js`), `README.md`, `PROJECT.md`; при необходимости — `docs/index.html`
  (версия и ссылки APK). Особая осторожность — RuStore-подмены `gen.py` (кнопки
  `#btnUpdate`/`#updateInstall`).
- Локально `py gen.py` работает (Python 3.15), но без ключа из env собирает
  `signed: False`; `gradle`, `java`, `node` и `git` на рабочей машине нет,
  APK собирается только в CI. `adb` есть в
  `Documents/MultiTool/platform-tools/adb.exe` — телефон POCO M4 5G (Android 14,
  API 34) подключается по USB для ручной приёмки; JS-тесты локально гоняются
  Chrome-headless харнессом и `esprima`.
- Публикация идёт через GitHub REST API (git и gh недоступны локально):
  коммиты, деревья, блобы, теги, релизы, артефакты Actions. Тег и релиз создаёт
  сам workflow `Build APK` после пуша в `main`; второй job `rustore` собирает
  RuStore-APK (артефакт `fuel-log-rustore-apk`), который вручную сохраняется
  локально (`fuel-log-rustore-<версия>.apk`). См. §11 про подводные камни API.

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

## 10. Рефакторинг 09.12.2026 (2.0.16)

- Безопасность импорта: `safeId()` в `store.js` нормализует `id` записей, расходов,
  напоминаний и автомобилей до `[A-Za-z0-9_-]{1,64}`; недоверенный id заменяется на
  `FL.uid()`. В `dashboard.js` и `screens.js` id дополнительно экранируются в `data-*`.
  Это закрывает HTML-инъекцию из импортируемого JSON.
- Приватность: распознанный текст больше не пишется в лог (только длина) — `voice.js`
  и `VoiceBridge.onResults` в `gen.py`. Лог ротируется: при размере >200 КБ остаются
  последние 100 КБ.
- Автокопия: по умолчанию выключена (`#autoBackupToggle` без `checked`,
  `autoBackup()` требует `fuel-log.autoBackup === "1"`). Ручная копия работает как раньше.
- Политика конфиденциальности: в настройках раздел «О приложении» и `#privacyDialog`;
  `privacy.html` в корне — для публикации по ссылке в карточке RuStore.
- Совместимость: убраны lookbehind-регулярки из `config.js` и `parse.js`
  (WebView < Chrome 62 не парсил файл целиком).
- Машина по умолчанию — «Мой автомобиль» без модели.
- RuStore-сборка (`FUEL_LOG_STORE=rustore`): кнопки обновления ведут в карточку
  магазина, журнал изменений фильтруется с 2.0.0 (`FL.STORE_BUILD`).

## 11. Релиз 2.0.19 (09.12.2026) и допущенные ИИ-ошибки

Изменения кода в 2.0.19 (по итогам аудита):

- `js/wizard.js` — экранирование значений мастера (`wizNumberField`, поле пробега):
  ввод прогоняется через `FL.num()` и `FL.esc`, значения приходят из голосового
  разбора и `prefill`, т.е. контролируются пользователем.
- `js/dashboard.js` — метки видов топлива экранируются `FL.esc` (`secondary.label`,
  `s.label`), подпись KPI и тосты графиков больше не вставляют сырую строку в HTML.
- `index.html` — снят BOM (`U+FEFF` на первой строке); на части прошивок WebView
  срывался в quirks-режим (белый экран).
- `.gitignore` — добавлены `patchfix.py`, `*.orig`, `*.rej`.
- Версия поднята до 2.0.19 в `version.txt`, `config.js` (`APP_VERSION` + `CHANGELOG`),
  `README.md`.

Ошибки ИИ при публикации 2.0.19 (не повторять):

- **Блобы как UTF-8 вместо base64.** Первый коммит создавал блобы через Trees API с
  полем `content` = base64 без `encoding:"base64"`. GitHub принял base64-строку как
  обычный UTF-8-текст и сохранил её как есть → весь коммит (и его тег/релиз) уехал в
  base64-мусор: тег получился `vMi4wLjE5Cmh0dH…` (base64 от строки `2.0.19\nURL`).
  Правило: блоб создавать через `POST /git/blobs` с `content` = `Convert.ToBase64String`
  и `encoding:"base64"` (см. §7). Нельзя слать `encoding:"utf-8"` с русским текстом из
  PowerShell 5.1 — запрос падал `Problems parsing JSON` (тело отправлялось в неверной
  кодировке); надёжно — base64 поверх `HttpWebRequest` (правильный UTF-8).
- **Битый тег/релиз от сбойного ранна.** Раз сборка первого ранна упала по вине
  искажённого `version.txt`, GitHub Actions создал релиз/тег с именем-кракозябром.
  Их надо удалять вручную до выпуска нормального: DELETE `/releases/{id}` (найти по
  `releases?per_page=100`) и DELETE `/git/refs/tags/{tag}`.
- **`rustore` job — вторая сборка независима и не публикует релиз.** В первом ранне
  `build` и `release` прошли, а `rustore` упал на `Generate store project` (искажённая
  `version.txt`). RuStore-APK не лежит в релизе — он артефакт Actions
  (`fuel-log-rustore-apk`), скачивается отдельно через
  `GET /actions/artifacts/{id}/zip` → сохраняется как `fuel-log-rustore-<версия>.apk`.
- **В истории остался «мусорный» коммит.** Из-за первой (base64) ошибки в истории
  main есть коммит-заглушка `d3aa16d` (битые блобы) с корректным `beb44a23` поверх.
  Функционально файлы верны (проверялось raw-запросом по sha), но история нелинейна.
  Чистить `rebase` локально нечем (git нет). На будущее: сначала создать все блобы
  одним правильным проходом и сверить raw-контент нескольких файлов по
  `raw.githubusercontent.com/.../<sha>/<path>` до `PATCH refs/heads/main`.
- **raw-проверка в PowerShell искажает кириллицу.** `Invoke-WebRequest` в PS 5.1
  возвращает тело как массив байт/строк, и `$r.Content` в выводе выглядел base64;
  реальный контент в git был верный. Для проверки текста читать ответ через
  `StreamReader`/`[System.Text.Encoding]::UTF8.GetBytes(...)`, а не через `$r.Content`.

Проверка перед публикацией (сверх §6):

- версия в `version.txt` (строка 1) и `APP_VERSION` в `config.js` совпадают;
- `node`/esprima-проверка всех изменённых `js/*.js`;
- BOM отсутствует во всех текстовых файлах (`index.html` в первую очередь);
- после push дождаться, что **все три** job (`build`, `release`, `rustore`) закончились
  `success`, и только потом считаем релиз выпущенным;
- у релиза имя ровно `v<версия>` (не base64): проверить `raw version.txt`.



## 12. Спидометр 2.0.20: что изменилось относительно патча

Патч `ПАТЧ-спидометр-итоговый.md` и прототип `speedometer-prototype-smooth.html`
сверены с кодом 2.0.19. Перенесено: шкала от 0 с шагом 2, скелет один раз,
`transform` + `stroke-dashoffset`, анимация по тапу, цвет и подпись топлива
из `FL.FUEL_COLORS`.

Отличия от патча (сделано осознанно, при следующей правке не откатывать молча):

- **Дуги двух видов на разных радиусах.** В патче и прототипе обе дуги рисуются на
  одном радиусе: вторая (газ) перекрывает первую, и дуга основного топлива исчезает,
  если у второго вида расход больше. Теперь основная дуга — `R=108`, вторая —
  `R-15` с обводкой 9 px и своей фоновой дорожкой; видны оба.
- **Стрелки короче**, `R-24` и `R-38`: при длине `R-26` первая стрелка заходила на
  внутреннюю дугу.
- **Перетаскивание стрелки не добавлялось.** В патче §4 оно есть, но в 2.0.7
  пользователь убрал ползунок/примерку (см. §4). Оставлен только тап: `pointer`-
  обработчики не нужны, клик по `#gauge` вызывает `FL.animateGauge`.
- **Анимация цифр отдельно от стрелок.** Стрелки едут CSS-переходом 0,6 с, а
  «Средний расход» и «Цена километра» досчитывает `paintGaugeText` (setTimeout 16 мс,
  ease-out 0,6 с). В патче кадры анимации дёргали SVG через `innerHTML` — это и было
  причиной рывков. `paintGaugeValue` переименован в `paintGaugeText` и SVG не трогает.
- **Кэш скелета.** `host._gaugeSig` = подписи + цвета + min/max/шаг; `host._gaugeScale`
  хранит шкалу. Пересборка только при смене сигнатуры, поэтому рост `avg` в пределах
  шкалы двигает стрелку без перерисовки. При смене стиля экрана `#dashClassic`
  скрывается, но `#gauge` остаётся тем же элементом, скелет не теряется.
- **`renderGauge` понимает и числа** (прежний вызов `renderGauge(avg, null)`) — на
  случай внешних вызовов; из `renderKpis` передаются объекты `{v, label, color}`.

Цвета `FL.FUELS` заменены на яркую палитру (АИ-95 `#2ecc71`, Газ `#4aa3df`,
АИ-92 `#f3c236`, АИ-98 `#2f8bff`, АИ-G95 `#0fbf9d`, АИ-G100 `#7c5cff`, ДТ `#5a6b76`).
`FL.FUEL_COLORS` строится из `FL.FUELS`, поэтому точки в таблице, разбивка и «Слои»
получают те же цвета — отдельных правок не требуют.

Проверено в браузере на демо-данных: две стрелки (АИ-95 / АИ-G100), шкала 0…10,
рост шкалы до 0…32 при расходе 29,5, один вид без второго бака, тап — плавный
переход от 0 к значению, ошибок в консоли нет.
## 13. Релиз 2.0.21 (10.12.2026): надёжность хранилища и мелкие фиксы

Патч `ПАТЧ-2.0.21-объединённый.md` применён с тремя поправками (риск-анализ —
`риск-анализ-патча-2.0.21.md` в папке проекта, вне репозитория).

Что изменилось:

- `store.js`: состояние хранилища (`db`/`reason`/`readFailed`), предупреждение
  `FL.storageWarning` и баннер `#storageBanner`; при сбое IDB демо больше не
  засевается; при пропаже ключа `state` журнал восстанавливается из последнего
  снапшота (`dbLatestSnapshot`); `purgeVehicle` чистит записи/расходы/напоминания;
  `noteAdded`/`lastAdded` для «Отменить»; `touch()` вместо `_revision++` в
  `saveState`.
- Единый канал ошибок: `FL.err`/`FL.errOnce`/`FL.photoBytes`/`FL.whenDialogsFree`
  в `core.js`; молчаливые `catch` в `lsGet`/`lsSet`, `dbGet`/`dbPut`,
  `readLegacy`, импорте и онбординге пишут в лог один раз.
- `FL.SYSTEM` и `FL.PARSE_LIMITS` в `config.js` вместо литералов.
  **`VOL_MAX_STATED` (200) отделён от `VOL_MAX` (400):** дословная замена 200 → 400
  в `parse.js` расширила бы распознавание объёма и увела бы суммы в литры.
- Фото: лимит 2 МБ на съёмке (снижение качества по шагам) и на импорте.
- Таблица: только реальные записи, синтетическая строка газа больше не дублируется;
  поиск с паузой 150 мс.
- `styles.css`: `.hero-gauge` без tap-highlight. **`touch-action:none` и
  `cursor:grab` из патча не добавлены** — перетаскивания нет, а `touch-action:none`
  блокирует прокрутку страницы пальцем по прибору.
- Удалена `maybeKeyMigration` (`entries.js`, `app.js`, `main.js`, обработчики
  в `events.js`); разметка `#keyMigrationDialog` оставлена мёртвой.
- CI: `node --check` по всем `js/*.js` и сверка `version.txt` с `FL.APP_VERSION`
  в исходнике и в собранных ассетах.

Остаточные риски: испорченное (но существующее) значение `state` не восстанавливается
из снапшота; `dbPromise` не переоткрывается до перезапуска; снапшоты занимают квоту.
## 14. Релиз 2.0.23 (10.12.2026): раздельный учёт заправок

Патч `ПАТЧ-2.0.23-раздельные-заправки.md`. Причина четырёх жалоб одна: запись
журнала хранила два вида топлива и общую сумму чека, поэтому из чека нельзя было
вывести ни цену газа, ни его л/100 км.

Что изменилось:

- `wizard.js`: мастер спрашивает оба объёма, но сохраняет **по строке на вид** —
  `{fuel, vol, cost}` у каждой строки свои, пробег общий и может совпадать с
  предыдущей записью. Пустое поле = этого топлива в чеке нет; основным видом
  подставляется топливо из настроек авто, а не метка прошлой записи. Цена
  запрашивается только для залитого вида.
- `entries.js`: `saveEntries` пишет пакет строк одним `commit()`; `undoLast`
  снимает весь пакет по списку id.
- `store.js`: `noteAdded`/`lastAddedList` хранят массив id (`lastAdded`
  оставлен для совместимости). `normalizeEntry` не менялся.
- `analyze.js`: цена литра считается по своему виду (легаси-чек с `vol2` в цену
  не входит); `avgPrice` — цена доминантного вида, `avgPriceAll` — по всем
  литрам (для графика); газовый бак в `tankEstimate` собирается и из `vol2`;
  одинаковый пробег (`dist === 0`) не рвёт отрезок, а переносит литры в следующий
  (`carry`/`carry2`).
- `dashboard.js`: плитки цены по видам, строка-легенда прибора `#fuelLegend`
  (цвет = `FL.FUEL_COLORS`), «Цена километра» в анимации — из `costPerKm`;
  таблица показывает ₽/л и л/100 км своего вида, у легаси-чека цена с «≈».
- `report.js`: расход и ₽/км в PDF — по доминантному виду.
- `index.html`/`styles.css`: `#fuelLegend` + `.hero-fuels[hidden]{display:none}`
  (`display:flex` перебивает атрибут `hidden`).

Данные не переписываются: `vol2/fuel2` читаются как раньше. У старых совмещённых
чеков цена газа останется «—» — сумму нельзя делить между видами.
## 15. Релиз 2.0.24 (10.12.2026): остаток в баке и запас хода

Патч `ПАТЧ-2.0.24-остаток-в-баке-и-запас-хода.md` (в папке проекта, вне
репозитория). Правка только в `js/analyze.js`, функция `tankEstimate`.

Причина: `levelFor` только прибавлял топливо и упирался в ёмкость, а «полный»
бак сбрасывался в паспортную ёмкость. Поэтому бак никогда не пустел, а
`#tankRange` = ёмкость / средний расход и не реагировало на новые заправки.

Что изменилось:

- Между записями одной цепочки уровень уменьшается на пройденный пробег ×
  средний расход (`pkm` доминантного вида). Оба бака — одним расходом
  (зафиксированная модель, §4).
- Убрано «догоняющее» вычитание `top − last.odo`: расход уже учтён в цикле,
  повторное списание при записи с меньшим пробегом давало двойной счёт.
- `now2` (газовый бак) берётся из `levelFor` и теперь тоже убывает с
  пробегом, даже если газ не доминирует по объёму.
- Защиты: `e.odo >= prevOdo` (обратный пробег), пропуск записей без `odo`,
  `Math.max(0, …)` — в минус не уходит, `NaN` нет.

Проверено в браузере на данных пользователя (средний 11,19 л/100, бак 60 + 3 л):
4 «полных» — 60,0 л / ~540 км; + 10 л «неполный» через 400 км — 25,2 л / ~230 км;
+ 40 л — 55,2 л / ~490 км. Совпадает с таблицей патча. `node --check` —
  в CI.

Осознанно не вошло: отдельный `pkm` для газа (было бы изменение модели — сначала
правка PROJECT.md); исключение аномальных отрезков из `avg` (`segmentHigh`
только помечает); `pct` при полном баке остаётся 95 % (делится на `tank + extra`).

## 16. Релиз 2.0.25 (14.12.2026): расход по видам, копейки, альбомная шкала

Первый этап патча `ПАТЧ-2.0.25-2.4.0-единый.md` (этап 2.0.25, §3.1–§3.5).
Дальнейшие этапы 2.0.26–2.4.0 в этот релиз не входят.

- `js/analyze.js`:
  - `buildRows` считает `l100` по `e.vol` своего вида — без `entryEqVol`/`ratio`.
    Добавлены `noOdo` (запись без одометра больше не рвёт отрезок) и сброс
    `prev` по `odoReset`.
  - `buildSegments` не делает `break` на строке без одометра, `volEq: vol`,
    `l100: vol / dist * 100`, поле `incomplete` (по `e.missed`).
  - `summarizeSegments` суммирует только завершённые отрезки и считает
    `l100 = vol / dist * 100` без `ratio`. Используется в `report.js`.
  - `computeAnalyze`: `totalDist` — сумма приростов по времени (а не
    `odoMax − odoMin`), `costPerKm` при двух видах = `null`, если сумм нет,
    добавлен `costPartial` (в `emptyResult` — `true`).
  - Экспортированы `fuelConsumption`, `buildRows`, `buildSegments` для тестов.
- `js/parse.js`: `mergeKopecks` перед `parseDateText`; `parseFill` вызывает
  `mergeKopecks(mergeThousands(...))`. «78 рублей 77 копеек» → `78.77 рублей`,
  сумма = 27 × 78,77 = 2126,79.
- `js/dashboard.js`: `#kpiPerKm` помечается «≈» при `costPartial` (и в
  `renderKpis`, и в `paintGaugeText`, иначе анимация теряла префикс), `title` —
  «не у всех заправок указана сумма».
- `js/styles.js`: `segStats.l100` — по литрам своего вида.
- `styles.css`: блок `@media (orientation:landscape) and (min-width:560px) and
  (max-width:1180px)` в конце файла — две колонки hero и прибор
  `min(360px,80vh)`. `touch-action` не менялся.
- `test/analyze.test.js` — 8 кейсов C-1…C-8; шаг `Test analyze` в CI в обоих
  job (`build`, `rustore`) после проверки версии.

Границы этапа: `odoReset`/`missed` пока читаются только в `analyze.js` и
приходят из тестов/импорта в памяти — в `normalizeEntry` их ещё нет, поэтому
через сохранение они не проходят. Добавить в нормализатор обязательно до
выпуска 2.0.26/2.0.28, иначе `applyData` выбросит поля.

Экспорт `lastOdoValue` из §3.1 патча сознательно НЕ добавлен: функции в 2.0.25
нет (она появляется в 2.0.26), присваивание `undefined` дало бы `ReferenceError`
при загрузке `analyze.js` и белый экран.

## 17. Релиз 2.1.1 (14.12.2026): «Мой год на дороге»

Патч `ПАТЧ-2.1.x-год-на-дороге.md`. Этап 2.1.x сводного плана; от импорта
Fuelio/Drivvo (2.1.0) не зависит.

- `js/analyze.js`: `yearOf`, `splitByFuel`, `totalDistance` вынесены из
  `computeAnalyze` без смены результата; `yearStats(year)` (заправки, литры по
  видам, топливо/расходы/всего, пробег суммой приростов, `avg` доминантного
  вида, `best`/`worst` по завершённым отрезкам, средний чек, самый дорогой
  месяц, ₽/км), `yearsWithData()`, `yearMonths`. Экспорт всех трёх.
- `js/year.js` (новый): диалог `#yearDialog`, переключатель лет, счётчики,
  снег на canvas (≤70 точек, `dpr ≤ 2`, стоп на `close`/`hidden`/`pagehide`),
  гирлянда, PNG 1080×1920 через `AndroidFiles.save`. `prefers-reduced-motion`
  отключает снег, счётчики и мигание. Экран ничего не пишет, кроме ключа
  `fuel-log.yearBanner` при «Скрыть».
- `index.html`: `#yearDialog`, `#yearBanner` после `#reminderBanner`, кнопка
  `#btnYear` в настройках (блок «Отчёт»), `js/year.js` перед `events.js`.
- `styles.css`: блок 2.1.1 в конце файла; тёмная карточка в обеих темах,
  `[hidden]{display:none}` для `.year-stats`/`.ny-card`.
- `dashboard.js`: `renderYearBanner()` — плашка 1 декабря — 14 января, скрытие
  запоминается на месяц.
- `events.js`: подписки `btnYear`, `yearBannerOpen`, `yearBannerHide`,
  `yearBack`, `yearClose`, `yearShare`, `yearSwitch`; остановка анимации на
  `visibilitychange`/`pagehide`.
- `test/year.test.js` — 7 кейсов; в шаг CI `Test analyze` добавлена строка.
- `normalizeEntry` не менялся: `odoReset`/`missed` по-прежнему только в
  памяти (см. этап 2.0.26/2.0.28).



## 18. Релиз 2.1.2 (14.12.2026): «Поделиться картинкой» и сезон плашки

Этап A патча `ПАТЧ-2.1.2-2.3.0-единый.md` (кВт·ч и гибрид — следующие выпуски,
в 2.1.2 не входят).

- `gen.py`: в `file_paths.xml` добавлен `<cache-path name="share" path="share/" />`
  после `camera` — строка `updates` остаётся байт-в-байт, поэтому RuStore-замена
  (`gen.py` блок `STORE == "rustore"`) продолжает её вырезать.
- `gen.py`, `FilesBridge`: `shareFile(name, mime, base64)` — `ACTION_SEND` +
  `FileProvider` (`ru.multitool.fuellog.files`) + `FLAG_GRANT_READ_URI_PERMISSION`
  + `ClipData`; `safeShareMime` — белый список `image/png`, `image/jpeg`,
  `application/json`, `text/plain`; `cleanupShareDir` удаляет файлы старше суток,
  текущий файл не трогает. Запись атомарная: `name.tmp` → `renameTo`, иначе
  повторная отправка могла отдать получателю недописанный PNG. Метод расположен
  до `// >>> updater`, поэтому RuStore-сборка его не вырезает; проверено
  генерацией в обоих режимах (`github` и `rustore`).
- `js/year.js`: `saveYearCard` разделена на `yearCard()` (рисование и PNG),
  `shareYearCard()` (системный лист; при `false` от моста — сохранение) и
  `saveYearCard(card)` (прежнее поведение). Экспорт `FL.year.shareCard`.
- `index.html`: кнопка `#yearSave` между «Поделиться картинкой» и «Закрыть».
- `events.js`: `yearShare` → `FL.year.shareCard()`, новая подписка `yearSave`;
  «×» ставит `FL.yearBannerDismissed` (только в памяти, `localStorage` не
  пишется); на `visibilitychange` (visible) плашка пересчитывается.
- `js/dashboard.js`: `renderYearBanner` — сезон 1 декабря — 31 января, закрытие
  живёт до перезапуска; старый ключ `fuel-log.yearBanner` не читается и не
  удаляется.
- `js/app.js`: экспорт `FL.renderYearBanner`.
- Версия 2.1.2 в четырёх местах + CHANGELOG; `version.txt` — ссылка на релиз.

Ограничение проверки: Java-код компилируется только в CI (локально нет
`javac`); ручной прогон share на телефоне (Telegram, почта, отмена листа,
RuStore-сборка) выполняется после установки APK.
## 19. Релиз 2.2.0 (14.12.2026): кВт·ч и АЗС

Этап B патча `ПАТЧ-2.1.2-2.3.0-единый.md`. Гибрид двумя балансами — 2.3.0,
сюда не входит.

- `js/config.js`: `КВт·ч` в `FL.FUELS` (последним — иначе «95 кВт·ч» ловится
  как АИ-95) и в `FL.FUEL_LIST`; алиасы `кВтч`/`kWh`; хелперы `FUEL_UNITS`,
  `fuelUnit`, `isEnergy`, `fuelPer100`, `fuelPriceUnit`, `tankWord`,
  `tankPlace`. Единица **не хранится** в записи и в авто — она выводится из
  метки, иначе `unit` и `fuel` разъезжаются после импорта или правки.
- `js/store.js`: `normalizeFuel` сравнивает метки без учёта регистра (CSV
  «газ» и голос «кВтч» раньше молча становились АИ-95); `normalizeStation` /
  `stationKey`; в `normalizeEntry` добавлено поле `station` (без него
  `applyData` выбрасывает его при первой загрузке).
- `js/analyze.js`: `featured` (главный вид) — топливо из настроек авто,
  **только когда единицы разные**; `byFuel` по-прежнему сортируется по объёму
  (PROJECT.md §4, поведение 2.0.18+). `totalLitres` теперь только литры,
  добавлен `totalEnergy`; `maxTank()` не прибавляет «после отсечки» к
  батарее; `fuelRatio()` возвращает 1 для кВт·ч; `yearStats` отдаёт
  `energy`, `avgLabel`, `avgUnit`; экспортированы `totalDistance`, `isEnergy`,
  `unitOf`.
- `js/dashboard.js`: единицы во всех подписях, раздельные литры/кВт·ч в
  «Залито», доля в разбивке при разных единицах считается по деньгам
  (иначе скрывается), колонка «АЗС», единица в ячейках таблицы и поиске,
  средняя линия цены не рисуется при разных единицах.
- `js/styles.js`: шесть стилей подписываются единицей вида; стиль «Баки» у
  электромобиля считает кВт·ч, а не делит их на литры; совет про прогрев
  показывается только для топлива.
- `js/wizard.js`: единица в шагах объёма и цены, поле «АЗС» на шаге «Бак»,
  «КВт·ч» в списке только если он есть у авто, фолбэк основного топлива —
  из настроек, а не «АИ-95».
- `js/screens.js`, `js/events.js`: АЗС в правке записи; подписи ёмкостей по
  единице; для энергии `extra = 0` и `ratio = 1`.
- `index.html`: единицы hero/KPI/таблицы, колонка «АЗС», поля формы, `КВт·ч`
  в четырёх списках топлива, единицы в годовом обзоре.
- `js/report.js`: пробег — `totalDistance`, а не `odoMax − odoMin` (в PDF и на
  дашборде было разное число); расход двумя строками по видам; колонка «АЗС»;
  ₽/км — топливо на весь пробег.
- `js/year.js`: подпись объёма года и единицы PNG зависят от вида.
- `js/voice.js`, `js/charts.js`: единица в озвучке и в aria-подписи прибора.
- `js/parse.js`: «60 кВт·ч» и «за кВт·ч» распознаются как объём и цена.
- `js/import.js`: колонка «АЗС»; «кВт·ч» читается как объём только если это
  не цена и не сумма.
- `test/units.test.js` (новый) + `node test/units.test.js` в оба job CI;
  `test/analyze.test.js` — кейсы D-1…D-3 (кВт·ч, ratio, гибрид);
  `test/year.test.js` — Y-8 (объём года в кВт·ч).

Границы этапа: остаток второго баланса по-прежнему оценивается расходом
доминантного вида (`tankEstimate`), поэтому у гибрида запас хода ещё общий —
это 2.3.0. `stationStats()` и CSV-экспорт в релиз не входят.

## 20. Релиз 2.2.1 (14.12.2026): гибрид двумя балансами и остатки 2.2.0

Этап C плана ПАТЧ-2.1.2-2.3.0-единый.md выпущен как 2.2.1: новая модель
данных не появляется (поля те же, 
atio не удаляется), меняется расчёт
остатка и подписи. ersionCode 20201.

- js/analyze.js: 	ankEstimate переписан — два независимых баланса
  (uel1/uel2 из настроек авто, а не «газ»), у каждого свой pkm
  (pkmOf/vgOf), levelFor принимает расход параметром. Убраны eqNow,
  gasPrimary, 
atio из возврата; добавлен 
ange2; остатки и запасы хода
  не складываются. yearStats: главный вид года — топливо из настроек авто
  при разных единицах (как eatured на дашборде), а не yFuel[0] по объёму.
  uelRatio/entryEqVol оставлены для совместимости, в формулах не участвуют.
- js/year.js: yearHybrid (energy > 0 && litres > 0), плитка
  «Электричество» в 
enderYear, седьмая строка PNG; удалена мёртвая
  yearUnitOf.
- js/dashboard.js: #tankRange2 для второго баланса (пусто = нет данных, не
  «пора на заправку»); плашка года показывает «N л + M кВт·ч»; АЗС перенесена
  под дату, колонка убрана (colspan 11 → 10).
- js/wizard.js: wizStation.oninput синхронизирует поле с wiz.data.station
  (баг 2.2.0: перерисовка шага 4 теряла набранное); новая запись
  предзаполняет FL.store.lastStation().
- js/store.js: lastStation() — последняя непустая станция активного авто,
  демо пропускаются.
- js/report.js: «≈» у ₽/км, если суммы указаны не у всех заправок периода
  (costed/costPartial).
- js/styles.js: segStats не делит сумму чека на ol + vol2; «Траты»
  сохраняются, «Цена» отрезка — «—» при смеси единиц.
- js/parse.js: литерал 400 → FL.PARSE_LIMITS.VOL_MAX; js/config.js:
  описание стиля «Баки» — «по ёмкости»; index.html, styles.css — разметка
  и правило #yearEnergyTile[hidden].
- Тесты: nalyze.test.js E-1…E-3 (два остатка, частичный заряд, 
atio не
  влияет), year.test.js Y-9 (литры и кВт·ч, главный вид из настроек),
  units.test.js U-7 (предзаполнение АЗС).

Осознанные изменения поведения: у газового авто «хватит на ~N км» теперь только
по бензиновому баку, по газу — вторая строка (раньше баки складывались через

atio); в «Сравнении» «Траты» отрезка без смешанных чеков не меняются, а
цена единицы на легаси-чеке с ol2 не выводится. Баг H-5 (потеря АЗС) без
автотеста — только ручная приёмка: DOM-клики в CI не прогоняются.

## 21. Релиз 2.3.0 (15.12.2026): виджеты рабочего стола

Патч `ПАТЧ-2.3.0-виджеты.md`. Виджет только читает данные приложения и получает
готовый снимок агрегатов из JS; обратно с рабочего стола приходят только
одноразовые действия `fuellog://add?fuel=…` и `fuellog://voice`.

- `js/widget.js` (новый): `FL.widget.build/push/consume/markReady`. Снимок JSON v1
  (`hasData`, `primary`, `second`, `trend`), строки форматируются в JS; демо-записи
  не считаются реальными данными, тренд и шкала при них пустые.
- `js/dashboard.js`: `commit()` после `renderAll()` зовёт `FL.widget.push()`.
- `js/main.js`: при старте `push(true)` → `markReady()` → `consume()` (действие из
  deep link). `FL.whenDialogsFree` ждёт закрытия онбординга/настроек.
- `js/wizard.js`: `focusSecond` из prefill переводит фокус в `#wizInput2` на шаге
  объёма (кнопка «+ Газ» в виджете «Два топлива»).
- `index.html`: подключение `js/widget.js` между `year.js` и `events.js`.
- `gen.py`: Java-классы `WidgetStore`, `WidgetBridge`, `WidgetViews`,
  `FuelWidgetBase`, `FuelGaugeWidget`, `FuelCompactWidget`, `FuelDualWidget`,
  `FuelTrendWidget`; `MainActivity` — мост `AndroidWidget`, `capture()` до `loadUrl`,
  `onNewIntent`, снятие моста в `onDestroy`; манифест — два intent-filter VIEW
  (`fuellog://add`, `fuellog://voice`) и четыре `<receiver>`; ресурсы — строки,
  цвета, `values-night/colors.xml`, 7 drawable, 4 layout, 4 `xml` + 4 `xml-v31`.
  Новых разрешений и сетевых вызовов нет.
- `test/widget.test.js` (W-1…W-5) — в обоих job CI после `units.test.js`.
- Поправки к патчу по факту кода: `knownFuel()` проверяет `hasOwnProperty` по
  `FL.FUEL_COLORS` (иначе deep link `?fuel=__proto__` проходил проверку);
  `trend` и `gaugeMax` не берут данные демо-записей; в `WidgetViews` строка бака
  «Прибора» остаётся видимой без данных (раньше заглушка «Добавьте заправку»
  пряталась вместе с `w_tankrow`), а «Компакт» тоже показывает заглушку в единице.

Ограничение проверки: Java/ресурсы компилируются только в CI (локально нет
`javac`/`gradle`); виджеты, deep link и тёмная тема на рабочем столе — ручная
приёмка на устройстве (Android 8–15).

Правка читаемости виджетов (15.12.2026, выпущена **без смены версии 2.3.0**,
ассеты релиза `v2.3.0` перезалиты): после отзыва «виджеты мелкие, нечитаемые,
много пустого места» в `gen.py` изменены только `WidgetViews.java`, 4 layout и
новый `widget_btn_round.xml`:

- `WidgetViews.widgetSize()` читает `OPTION_APPWIDGET_MIN_WIDTH` и
  `OPTION_APPWIDGET_MAX_HEIGHT` (портрет), зажимает `w ≤ 520`, `h ≤ 320`; при
  отсутствии опций берёт `minWidth/minHeight`.
- `k = clamp(h/110)` («Прибор»/«Два топлива»), `clamp(h/40)` («Компакт»),
  `clamp(min(w,h)/110)` («Тренд»); шрифты меняются через
  `RemoteViews.setTextViewTextSize` (API 16+). **Базовые размеры при `k = 1`
  рассчитаны на `minHeight` (110/40/110 dp)** — иначе на минимальной ячейке
  контент обрезался (дефект исходного патча 2.3.1: «Прибор» 128 dp, «Два
  топлива» ~125 dp, «Тренд» без места под спарклайн).
- Макеты: тело `weight=1` + `gravity="center_vertical"`, колонки «Двух топлив»
  центрируются, спидометр — `ImageView` с весом и `fitCenter` (битмап под размер
  ячейки, `gw ≤ 150`, `gh ≤ 96` dp), спарклайн — `weight=1`/`fitCenter`
  (`sh = 0.30·h`, 14…40 dp), кнопки 30–34 dp (было 18), «+» — круглая
  `widget_btn_round` 32 dp («Компакт») и 22 dp («Тренд»), шрифт цифр
  `sans-serif-medium`.
- `js/widget.js`, снимок JSON v1, deep link, манифест, тесты и число разрешений
  не менялись; `version.txt`/`APP_VERSION` остались `2.3.0`, в `CHANGELOG`
  2.3.0 добавлен пункт о масштабировании.

## 22. Релиз 2.3.2 (15.12.2026): уведомления о напоминаниях

Патч `ПАТЧ-2.4.x-уведомления-о-напоминаниях.md` применён на базе 2.3.1 (номер
выпуска — 2.3.2). Модель: JS остаётся единственным владельцем сроков и считает
абсолютные метки `at`, нативный слой хранит расписание в SharedPreferences
`fuel_notify`, ставит один будильник AlarmManager и показывает уведомление.

Что изменилось:

- `js/notify.js` (новый) — `FL.notify.buildTriggers/sync/consume/setEnabled/
  requestPermission/clearSnooze`; `fuel-log.notifySnooze`, `fuel-log.notifyKm`.
- `js/config.js` — `FL.NOTIFY = {leadDays: 2, leadKm: 500, snoozeDays: 3}`,
  версия 2.3.2 и запись CHANGELOG.
- `index.html` — тумблер `#notifyToggle` в настройках и `js/notify.js` между
  `widget.js` и `events.js`.
- `js/settings.js` — состояние и доступность тумблера по мосту `AndroidNotify`.
- `js/events.js` — подписка `notifyToggle`, `clearSnooze` при правке напоминания.
- `js/screens.js` — `clearSnooze` при «Готово» и удалении напоминания.
- `js/dashboard.js` — `FL.notify.sync()` в `commit()` после `FL.widget.push()`.
- `js/main.js` — `consume()` + `sync()` при старте после загрузки состояния.
- `gen.py` — разрешения `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`;
  `NotifyReceiver` (exported=false), `NotifyBootReceiver` (exported=true);
  классы `NotifyStore`, `NotifyScheduler`, `NotifyHelper`, `NotifyReceiver`,
  `NotifyBootReceiver`, `NotifyBridge`; `MainActivity` — мост `AndroidNotify`,
  `REQUEST_NOTIFY_PERM=8006`, `requestNotifyPermission`, `NotifyStore.capture` в
  `onCreate` (до `loadUrl`) и `onNewIntent`, колбэк `__flNotifyAction` /
  `__flNotifyPerm`, снятие моста в `onDestroy`; drawable `ic_stat_fuel`.
- `test/notify.test.js` (N-1…N-7) — в обоих job CI после `widget.test.js`.
- Версия 2.3.2 в `version.txt` (строка 1 + ссылка), `config.js`, `README.md`,
  `PROJECT.md`.

Критический разбор патча (что исправлено относительно текста):

- **Дедуп km-целей.** Патч хранил один последний ключ `fuel-log.notifyKm`: при
  двух напоминаниях с пробегом первое срабатывало бы снова после каждой записи.
  Теперь хранится JSON-массив ключей (до 32), `buildTriggers` проверяет вхождение.
- **Снуз не очищался.** После «Готово»/удаления/правки напоминания активный снуз
  мог позже показать «Отложено» для уже закрытой цели. Добавлен
  `FL.notify.clearSnooze(id)` и вызовы в `completeReminder`, `deleteReminder` и
  сохранении формы.
- **Иконка кнопок уведомления.** В патче `addAction(0, …)`; заменено на
  `R.drawable.ic_stat_fuel` (на части прошивок нулевая иконка ломает кнопку).
- **Просроченные триггеры в расписании.** `NotifyReceiver` теперь удаляет все
  сработавшие/просроченные записи независимо от результата `post()` (при
  отозванном разрешении они не копились в prefs).
- **Валидация входа моста.** `NotifyBridge.sync` не только проверяет JSON и
  лимит 64, но и обрезает `id` (64), `title` (120), `text` (300), отбрасывает
  `at <= 0` — в SharedPreferences и уведомление не попадут длинные строки из
  импортированных данных.
- **Клик по уведомлению** теперь открывает экран «Сроки»: `fuellog://reminders`
  обрабатывается в `NotifyStore.capture` и `FL.notify.consume()` (`openReminders`).
- Остальные риски патча приняты и описаны в §4 (дата-окно `at <= now` не
  ставится; km — только при `sync`; неточный будильник; force-stop; exported
  MainActivity).

Ограничение проверки: Java и ресурсы компилируются только в CI (локально нет
`javac`/`gradle`); уведомления, разрешение Android 13+, перезагрузка и действия
из уведомления — ручная приёмка на устройстве.

## 23. Релиз 2.3.3 (15.12.2026): расход при частичных заправках

Патч `ПАТЧ-частичные-заправки.md` применён на базе 2.3.2. Метод полного бака не
меняется; при отсутствии завершённых отрезков работает явная предварительная
оценка `segmentAvg` с честной подписью.

Что изменилось:

- `js/analyze.js` — `segmentAvg(list)`, `methodLabel(a)` (экспортированы);
  `fuelConsumption` ставит `method` по фактическому источнику (`full` только
  при `seg.dist > 0`) и отдаёт `segment: est`. База `segmentAvg` — первая по
  времени запись с одометром, её объём в расход не входит; пробег —
  `totalDistance`. Убрана старая запасная ветка `sumVol/sumDist`.
- `js/dashboard.js` — `basisNote(a)`/`basisNoteHtml(a)` различают `full`,
  `segment` с данными и пустой расчёт; `renderKpis` берёт подпись метода из
  `FL.analyze.methodLabel(primary)` и передаёт `a` в `basisNote`.
- `js/styles.js` — `methodNote2`, плитки «Средний расход»/«Цена километра» и
  все `basisNoteHtml(a)` используют единый метод/подпись.
- `js/report.js` — в `consumption[]` хранится `method`; подпись KPI и описание
  отчёта выбираются по факту (частичные заправки → «предварительно»).
- `js/voice.js` — при `method === "segment"` к расходу добавляется
  «(предварительно, полных баков нет)».
- `test/analyze.test.js` — C-9…C-14 (только частичные, одна частичная,
  регрессия full, частичная + два полных, все `incomplete`, `odoReset`) и
  проверка экспорта `segmentAvg`/`methodLabel`.
- Версия 2.3.3 в `version.txt` (строка 1 + ссылка), `config.js`, `README.md`,
  `PROJECT.md`.

Критический разбор патча (что исправлено относительно текста):

- В `report.js` нет объекта `a` результата `analyze()`: подпись выбирается по
  `method` у `consumption[]`, который считается для периода отчёта (а не по
  `FL.analyze.methodLabel(a)`).
- `basisNote(a)` при пустом журнале/одной записи (`avg === null`) не пишет
  «предварительно по всем заправкам с пробегом»: добавлен нейтральный текст
  «Расход пока не рассчитан…».
- `segmentAvg` суммирует `vol` строго после индекса базы (а не `e !== first`):
  записи без одометра, идущие раньше базы, не попадают в числитель.
- При `avg === null` `methodNote` по-прежнему «нужно минимум две заправки с
  пробегом», а не подпись `methodLabel`.

Ограничение проверки: `node --check` и тесты выполняются в CI (локально node
нет); визуальная приёмка экранов/PDF/голоса — ручная в браузере/на устройстве.

## 24. Релиз 2.3.4 (16.12.2026): резервная копия через SAF

ТЗ на SAF-бэкап применено на базе 2.3.3 с поправками (см. ниже). Приложение
по-прежнему не получает новых разрешений и не подключает облачные SDK.

Что изменилось:

- `gen.py` — в `MainActivity`: `REQUEST_SAF_SAVE = 8007`, `REQUEST_SAF_OPEN = 8008`,
  `SAF_MAX_BYTES = 32 МБ`, `startSafSave(name, mime, bytes)` (`ACTION_CREATE_DOCUMENT`,
  `EXTRA_TITLE`, тип `application/json`), `startSafOpen()` (`ACTION_OPEN_DOCUMENT`,
  `CATEGORY_OPENABLE`, `*/*`), `writeSafFile` (`openOutputStream("wt")` с откатом),
  `readSafFile` (чтение в фоновом потоке, лимит 32 МБ, UTF-8), колбэки
  `notifySafExport/notifySafImportText/notifySafImportError`; `jsString` экранирует
  `U+2028/U+2029`. В `FilesBridge` — методы `safSave(name, mime, text)` (текст
  JSON без base64, `safeFileName`) и `safOpen()`. Всё вне блока `// >>> updater`,
  чтобы RuStore-сборка не вырезала SAF.
- `js/saf.js` (новый) — `FL.saf` (см. §2); колбэки `__flSafExportDone`,
  `__flSafImportText`, `__flSafImportError`; `FL.saf._busy` защищает от повторного
  запуска, `FL.saf._pending` хранит разобранную копию до подтверждения.
- `js/store.js` — экспортирован `applyData` (используется восстановлением).
- `js/report.js` — `backupPayload()` добавляет в корень `app:"FuelLog"` и
  `timestamp`; существующие поля на месте; `backupPayload` экспортирован в `FL.report`.
- `js/events.js` — подписки `btnCloudBackup`, `btnCloudRestore`,
  `safRestoreConfirm`, `safRestoreCancel`, `safErrorClose`, `fileRestore`;
  обработчик `close` у `#safRestoreDialog` сбрасывает `_pending`.
- `index.html` — кнопки `#btnCloudBackup`/`#btnCloudRestore` с пояснениями в
  «Данные», скрытый `#fileRestore`, диалоги `#safRestoreDialog`/`#safErrorDialog`,
  подключение `js/saf.js` после `import.js`, пункт 3.1 политики и дата 16.12.2026.
- `privacy.html` — тот же пункт о SAF и дата редакции.
- `test/saf.test.js` (B-1…B-6) — в обоих job CI после `notify.test.js`.
- `js/config.js` — версия 2.3.4 и запись CHANGELOG; `version.txt` (строка 1 +
  ссылка), `README.md`, `PROJECT.md`.

Критический разбор ТЗ (что исправлено относительно текста):

- **Формат JSON.** ТЗ противоречиво: требует «существующий формат» и тут же
  вложенный конверт `{app, version, timestamp, data:{...}}`. Вложенный конверт
  сломал бы импорт в версиях ≤ 2.3.3. Сделано аддитивно: метаданные `app` и
  `timestamp` добавлены в корень рядом с `entries/vehicles/...`, а чтение
  принимает и плоский формат, и конверт с `data`, и старый массив.
- **Восстановление — замена, а не импорт.** Существующий «Импорт JSON» дописывает
  и дедуплицирует; по ТЗ восстановление должно заменить данные. Сделан отдельный
  путь `FL.saf.confirmRestore()`: разбор и проверка структуры ДО подтверждения,
  затем `FL.store.applyData()` + `commit()` (инвариант §3.3/§3.4), без прямого
  `saveState()`. Битый JSON/CSV даёт «Неверный формат файла» и не трогает данные.
- **Отдельные requestCode и колбэки.** Нельзя переиспользовать `REQUEST_SAVE_FILE`/
  `REQUEST_PICK_FILE`: они привязаны к `fileCallback`/`pendingBytes` и автоимпорту
  `__fuLogImportText`; добавлены 8007/8008 и свои колбэки.
- **`ActivityResultLauncher` не нужен.** Активность обычная `android.app.Activity`
  без AppCompat; `startActivityForResult` уже используется проектом и не требует
  новой зависимости.
- **MIME при открытии.** `application/json` в `ACTION_OPEN_DOCUMENT` прячет файлы,
  которые провайдер отдаёт как `text/plain`/`application/octet-stream`; выбран
  `*/*` с `CATEGORY_OPENABLE`, а содержимое проверяется в JS.
- **Отмена и ошибки.** Старый `startSave` показывает свои Toast; для SAF результат
  возвращается в JS: отмена — тихий лог, успех — «Резервная копия успешно сохранена»,
  ошибка записи — диалог с текстом из ТЗ. Чтение из облака вынесено в фоновый поток
  (провайдер может отвечать по сети) с лимитом 32 МБ, чтобы не было ANR/OOM.
- **Приватность.** Пункт о SAF добавлен и в `privacy.html`, и в `#privacyDialog`
  (в приложении политика дублируется в двух местах).
- **Разрешения.** `INTERNET` в манифесте уже есть для проверки обновлений и
  голосового распознавания; SAF не требует ни `INTERNET`, ни
  `READ/WRITE_EXTERNAL_STORAGE`, новых разрешений в манифест не добавлялось.
  `WRITE_EXTERNAL_STORAGE` (maxSdk 28) остался для старой автокопии в Downloads.
- **UI.** Эмодзи из ТЗ (`☁️`/`📥`) не добавлены — кнопки оформлены как остальные
  `.ghost.wide`; сообщения — через `FL.toast`/`FL.openDialog`/`FL.closeDialog`
  (инвариант §3.2), а не нативные Snackbar.
- **RuStore-сборка.** Новый Java-код вне `// >>> updater`, в новом JS нет строки
  `fuel-log-apk/releases`, манифест и `AndroidFiles` allow-list не ослаблены.

Ограничение проверки: локально нет `node`/`java`, поэтому `node --check`, тесты и
компиляция Java — только в CI; выбор облачного провайдера, запись и чтение файла
через SAF, диалоги и замена данных проверяются вручную на устройстве.

## 25. Релиз 2.3.5 (16.12.2026): компактные настройки и «Поделиться в облако»

Единый патч `ПАТЧ-2.3.5-единый.md` (объединяет `ПАТЧ-поделиться-в-облако.md`
и `ПАТЧ-компактные-настройки.md`).

- `gen.py`: `FilesBridge.shareFile` для `application/json` — имя
  `fuel-log.json` по умолчанию, заголовок «Поделиться резервной копией»,
  текст ошибки «Не удалось поделиться — сохраните файл». Правки только в
  существующем методе; новых разрешений, Java-классов и путей FileProvider нет.
- `js/saf.js`: `safShare()` и экспорт `FL.saf.share` — временный JSON в
  `cache/share` + `ACTION_SEND` через `AndroidFiles.shareFile(name,
  "application/json", base64)`, откат на `FL.report.download`.
- `index.html`: `#settingsScreen` перекомпонован по разделам; чекбоксы
  `#notifyToggle`/`#autoBackupToggle` оформлены переключателями; добавлены
  `#dataBackupDialog`, `#dataImportDialog`, `#changelogDialog`; кнопка
  `#btnCloudShare` перенесена в диалог «Резервная копия и экспорт»; футер
  «Поддержать проект» (`#donateBtnSettings`) не менялся.
- `js/settings.js`: `renderStyleDesc()`, `closeSettingsSheets()`; в
  `<option>` стилей только название, описание — в `#styleDesc`.
- `js/events.js`: обработчики листов настроек, `renderStyleDesc()` при смене
  стиля, `btnCloudShare` → `FL.saf.share()`.
- `styles.css`: блок компактных настроек и листов `.set-sheet`; правила для
  `.set-block`/`.set-row` ограничены `#settingsScreen`.
- `test/saf.test.js`: проверка экспорта `FL.saf.share`.
- `js/config.js`, `version.txt`, `README.md`, `PROJECT.md`: версия 2.3.5.
- Ограничение проверки: вёрстка и диалоги — ручная приёмка в браузере и на
  устройстве; `gen.py`/Java — CI; SHA-лист и три job (`build`, `release`,
  `rustore`) проверяются после публикации.

## 26. Релиз 2.3.6 (20.12.2026): 13 замечаний пользователей

Патч `ПАТЧ-2.3.6-13-замечаний-единый.md`. Изменения:

- `js/analyze.js`: `fuelGroup`/`groupByFuel` — марки бензина (`АИ-*`, кроме
  `vehicle.fuel2`) считаются одной цепочкой расхода и остатка/запаса хода;
  `fuelConsumption(label, list, chainList)` считает `ff`/`avg` по общей цепочке,
  а объёмы/цены — по своей метке. `yearStats` и PDF (`report.js`) используют ту
  же группу. `reminderStatus` сравнивает календарные даты (UTC-полночь), а не
  время до 09:00 — «сегодня» до 9 утра больше не «через 1 день».
- `js/entries.js`: `undoLast` без fallback на самую новую запись и с `confirm`;
  `events.js` не закрывает настройки при отказе.
- `js/notify.js`: `sampleReminders` берёт все `FL.reminders` (не только активное
  авто), `maxOdoByVehicle` считает пробег каждой машины отдельно, в заголовке
  при нескольких авто появляется название; km-триггер срабатывает и при
  перескоке через срок (`left <= leadKm`, текст «Пора: …»).
- `js/voice.js`: остановка не финализирует пустой текст сразу — ждёт
  `__voiceOnResult`/`__voiceOnEnd`/`onend` до 1200 мс; сохраняется
  `voiceInterim`; `finalized`/`stopRequested` не дают двойного применения.
- `js/config.js` + `js/parse.js`: формы слова «газ» больше не ловят
  «Газпромнефть»/«газель»; `fuelMatch` не считает голое число маркой в контексте
  цены («по 95 рублей» → цена 95).
- `js/report.js` + `js/import.js`: CSV экспортирует `vol/odo/cost` без округления
  (`csvRawNum`), `sameEntry` нормализует дату и допускает старые округлённые
  CSV/разные метки; `importCsvText` удаляет демо при реальных строках, выбирает
  авто с записями, закрывает онбординг.
- `js/store.js`: фото хранятся в `kv` отдельными ключами `photo:e:<id>` /
  `photo:x:<id>`, состояние/снапшоты/localStorage без data-url (только
  `photoIds`); загрузка догидратирует фото; `touch("load:seed")` в первом
  запуске исправляет закэшированный пустой `analyze()`.
- `js/wizard.js`: новые фото 900 px, q 0.6 → целевой размер 300 КБ.
- `js/events.js`/`app.js`/`main.js` + `gen.py`: `handleBack`/`__flBack` закрывает
  диалог/мастер/экран; `MainActivity.onBackPressed` спрашивает JS и только при
  `false` завершает Activity. `REQUEST_PICK_FILE` больше не вызывает
  `__fuLogImportText` (фото из галереи не даёт тост «CSV: добавлено 0…»).
- `test/analyze.test.js` (C-15, C-16), `test/notify.test.js` (N-8, N-9),
  новый `test/parse.test.js` (P-1…P-4) — в обоих job CI.
- Ограничение проверки: локально нет node/java/adb; синтаксис и тесты — в CI,
  «Назад» и голос — ручная приёмка на устройстве. Инвариант §3.13 обновлён
  (марки бензина — одна цепочка); старые снапшоты с фото вытесняются после
  10 сохранений; без IndexedDB фото в localStorage не сохраняются (принятый риск).

## 27. Релиз 2.3.7 (20.12.2026): аудит P1–P7

Патч `ПАТЧ-2.3.7-аудит-дефектов.md`. База 2.3.6 → выпуск 2.3.7. Изменения:

- `styles.css` (P1): у `.screen` добавлены `overflow-x:hidden` и
  `overscroll-behavior-x:contain`; `.screen .table-wrap` —
  `overscroll-behavior-x:contain`; `.screen .fuel-name` —
  `overflow-wrap:break-word;word-break:break-word` (не `anywhere`: старые WebView
  его не поддерживают). Горизонтальный свайп таблицы в «Расходах»/«Сроках»
  больше не уводит экран и кнопку «Назад». Главный экран не затронут.
- `index.html` (P3): удалён мёртвый диалог `#keyMigrationDialog` (разметка
  осталась от 2.0.21, обработчиков нет). Исторический §13 не переписан.
- `js/config.js` (P4): текст CHANGELOG 2.0.14 о поддержке проекта приведён к
  `DONATE.payUrl` (страница Сбера по номеру телефона автора; реквизитов для
  ручного ввода нет). Исторические записи 2.0.9/2.0.10 и `donate.html` не
  тронуты.
- `js/parse.js` (P5.0): в проверке контекста `fuelMatch` добавлены единицы
  энергии (`квт…ч`, `kWh`, `киловатт`), поэтому `parseFill("95 кВт·ч")` даёт
  `fuel="КВт·ч", vol=95`, а не `АИ-95/vol=null`. Тезис 2.2.0 о защите от
  «95 кВт·ч» (только порядок в `FL.FUELS`) был ошибочным — исправлено здесь.
- Автотесты (P5): в `test/parse.test.js` добавлены кейсы `parseFill`
  (цена/сумма/объём, двухтопливные фразы, «95 кВт·ч») и `parseDateText`
  (даты словами и числом); новые `test/import.test.js` (CSV-круговорот, `;`/`,`,
  десятичная запятая, дубли и допуск 0,06 л/0,6 км, колонки «Цена»+«Сумма»,
  «Объём 2»/«Топливо 2» и авто-`fuel2`, «автомобиль»/«АЗС», демо-импорт,
  JSON-массив и `{entries}`, враждебный id), `test/report.test.js` (CSV
  13 колонок, десятичная запятая, `;`/кавычки, Excel `Number`/экранирование,
  `compareVersions`), `test/store.test.js` (`normalizeEntry`, `normalizeVehicle`,
  `applyData` — явное активное авто и выбор по числу записей).
  В `.github/workflows/build-apk.yml` добавлены 3 строки в оба job; итого
  10 тестовых файлов. Локально `node --check` и тесты не запускались (node нет):
  синтаксис проверен esprima, JS-тесты — Chrome-headless харнессом, итог
  подтверждён CI (run `50606669263`, `build`/`release`/`rustore` success).
- `PROJECT.md`/`README.md`/`docs/index.html` (P6/P7): блок «Остаточные риски
  2.3.6» и «Фото (2.3.6)» в §4, синхронизация §2/§3/§4/§6.2 (analyze/группы,
  voice, entries, notify, `fuelVolumes`, дедупликация CSV, `dbDelete`), уточнение
  формулировок о марках бензина; сайт обновлён до 2.3.7 (заголовок и обе
  ссылки APK).
- Версия: `version.txt` 2.3.7 + ссылка `v2.3.7`, `FL.APP_VERSION`,
  CHANGELOG 2.3.7, README, PROJECT; сайт `docs/index.html`; `versionCode 20307`.
- Публикация: commit `34c6f68`, CI run `50606669263`, релиз `v2.3.7`:
  `app-release.apk` 1 702 356 Б, SHA-256 `937ec8253b7759e69d45328e3af8c93c2b52632dc3a35fa92f09198a596c268c`;
  RuStore-артефакт `17357732559` (`fuel-log-rustore-2.3.7.apk` 1 699 228 Б,
  SHA-256 `ef3438e03f478cd639c09ef707d7787e1a75b2b60f82ae8b8a52ca98cdd2081e`);
  сайт `https://nurvad.github.io/fuel-log-apk/` отдаёт 2.3.7.
- Ручная приёмка 20.12.2026 (POCO M4 5G, Android 14, APK 2.3.7 установлен):
  главный экран и график; «Расходы» и «Сроки» — горизонтальный свайп таблицы не
  уводит экран и кнопку «Назад», вертикальный скролл работает, справка
  «Как писать» открывается; «Авто» (3 автомобиля) — удаление проверено
  пользователем на устройстве (подтверждено работает); «Настройки»; «Мой год
  на дороге»; шторка «Поддержать проект» показывает текст про перевод по
  номеру телефона автора, кнопка открывает браузер (Сбер); голос с микрофона
  и удаление проверены пользователем на телефоне — работают; аппаратная
  «Назад» закрывает экран, а не приложение; в logcat нет JS-ошибок
  (`Uncaught`/`TypeError`/`ReferenceError`). Не проверялись вручную:
  установка обновления поверх и виджеты/уведомления (логика закрыта
  кодом/тестами); приёмка 2.3.7 завершена.

## 28. Релиз 2.3.8 (30.12.2026): адаптивность сетки и топливо в «Расходах»

Патч `responsive-grid-patch.md`. База 2.3.7 → выпуск 2.3.8. Изменения:

- `styles.css` (часть 1): удалён plain-правило `.grid{grid-template-columns:minmax(0,1fr)}`
  (рядок 285, после media-правил 257–272). Оно с тем же приоритетом, что и базовая строка 84 и
  media-правила, перебивало их на все ширины — десктопная двухколоночная раскладка (контент +
  сайдбар 396px, 344px на ≤1180px, одна колонка на ≤1023px) вообще не применялась. После удаления
  срабатывают строка 84 + media 257/263/265.
- `styles.css` (часть 4): `.donate-note` — `clamp(11px, 1.5vw + 7px, 13px)`, `max-width:100%`,
  `margin:0 auto`, `text-align:center`, `overflow-wrap:break-word;word-break:break-word`.
  Надпись футера центрируется и не срезается на любых ширинах.
- `js/config.js` (часть 2): категория `{id:"fuel", label:"Топливо", color:"#b45309"}` первой в
  `FL.EXPENSE_CATEGORIES` — заправки попадают в расходы через общий dropdown и таблицу.
  `FL.APP_VERSION` → 2.3.8, CHANGELOG 2.3.8.
- `index.html` (часть 2): подпись итога «Всего кроме топлива» → «Все расходы» (топливо теперь в
  сумме); 25 тегов `<script>/<link>` с версионированием `?v=2.3.9` (кэш-барьер); текст пустого
  состояния «Расходы» → «Добавьте заправку, ТО, ремонт, страховку и другие траты.»
- `js/screens.js` (часть 3): `expensesWithFuel()` — объединяет ручные расходы и записи о топливе
  (`cost > 0`, мета-строка «Марка · объём · станция»), сортирует по дате;
  `renderExpensesScreen()` считает итог «Все расходы», число записей и «По категориям» по
  объединённому списку; строки топлива несут `data-exp-kind="entry"` и кнопки «Изменить запись»/
  «Удалить запись».
- `js/events.js` (часть 3): `expTableBody` — для `kind="entry"` edit → `openEdit(id)` (редактор
  заправки), del → `deleteEntry(id)` + перерисовка `renderExpensesScreen()`; ручные расходы —
  прежнее поведение (`openExpense`/`deleteExpense`). `editForm` (сохранение правки заправки) —
  после `commit()` вызывает `renderExpensesScreen()`.
- `pwa/build_pwa.py` (часть 2): три строки замены синхронизированы с `?v=2.3.9`.
- `docs/ios/` — те же правки в iOS-копии (index.html, js/config.js); `app/src/main/assets/`
  пересоздано `gen.py`.
- `version.txt` 2.3.8 + ссылка `v2.3.8`, `FL.APP_VERSION`, CHANGELOG 2.3.8, README, PROJECT;
  `versionCode 20308`.

Критичный разбор патча (что исправлено относительно текста):

- **Grid-часть была НЕ применена.** Патч заявлял «grid-часть применена», но plain-правило
  осталось в `styles.css` (строка 285). Удалено вручную перед сборкой; тест-сьют 10/10 и
  `node --check` на изменённых JS — всё чисто.
- **Версия `?:v=` не совпадает с релизом.** Кэш-барьеры в патче установлены на `?v=2.3.9`, а
  выпуск — 2.3.8. Это намеренное решение патча (снимает устаревший кэш), сохранено как есть.
- **iOS-сборка** `docs/ios/` пересобрана вручную до падения `shutil.rmtree` (OneDrive-атрибуты
  ReadOnly + ReparsePoint в `docs/ios/*`); файлы `docs/ios/` не удалялись. Для полного
  прогона `py pwa/build_pwa.py` нужно снять OneDrive-плейсхолдеры.

Ограничение проверки: локально есть `node` (v26), нет `java`/`gradle` — сборка APK и Java
проверяются только в CI; тесты JS — 10/10 локально; визуальная приёмка (две колонки на
десктопе, футер на 375/1000px, экран «Расходы» с топливными строками) — вручную на
устройстве/эмуляторе.
