/* test/units.test.js — единицы видов топлива и нормализация АЗС.
   Запуск: node test/units.test.js (CI — до Gradle, в обоих job).
   config/core/store грузятся без DOM: в браузере window === global, поэтому
   подменяем window на global и получаем тот же FL. */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");
require("../js/store.js");
var FL = global.FL;

/* U-1: единица выводится из метки */
assert.equal(FL.fuelUnit("АИ-95"), "л");
assert.equal(FL.fuelUnit("Газ"), "л");
assert.equal(FL.fuelUnit("КВт·ч"), "кВт·ч");
assert.equal(FL.isEnergy("КВт·ч"), true);
assert.equal(FL.isEnergy("АИ-95"), false);
assert.equal(FL.fuelPer100("КВт·ч"), "кВт·ч/100 км");
assert.equal(FL.fuelPriceUnit("КВт·ч"), "₽/кВт·ч");
assert.equal(FL.tankPlace("КВт·ч"), "В батарее");
assert.equal(FL.tankPlace("АИ-95"), "В баке");

/* U-2: метка кВт·ч распознаётся в любом регистре и записи */
assert.equal(FL.store.normalizeFuel("КВт·ч"), "КВт·ч");
assert.equal(FL.store.normalizeFuel("кВт·ч"), "КВт·ч");
assert.equal(FL.store.normalizeFuel("кВтч"), "КВт·ч");
assert.equal(FL.store.normalizeFuel("kWh"), "КВт·ч");
assert.equal(FL.store.normalizeFuel("КВТ·Ч"), "КВт·ч");

/* U-3: регистр больше не ломает метки из CSV и голоса */
assert.equal(FL.store.normalizeFuel("газ"), "Газ");
assert.equal(FL.store.normalizeFuel("дт"), "ДТ");
assert.equal(FL.store.normalizeFuel("  АИ-95 "), "АИ-95");
assert.equal(FL.store.normalizeFuel("АИ-100"), "АИ-G100");
assert.equal(FL.store.normalizeFuel("солярка"), "");

/* U-4: АЗС — обрезка, кавычки, ключ сравнения */
assert.equal(FL.store.normalizeStation("  «Лукойл»  "), "Лукойл");
assert.equal(FL.store.normalizeStation("Лукойл\n 123"), "Лукойл 123");
assert.equal(FL.store.normalizeStation("   "), "");
assert.equal(FL.store.stationKey(" Лукойл "), FL.store.stationKey("ЛУКОЙЛ"));
assert.notEqual(FL.store.stationKey("Лукойл"), FL.store.stationKey("Лукойл 123"));

/* U-5: station и кВт·ч переживают нормализацию записи (applyData пересобирает
   объекты через normalizeEntry — всё неперечисленное теряется) */
var e = FL.store.normalizeEntry({vol: 40, fuel: "кВт·ч", station: " Лукойл ",
  date: "2026-05-01T09:00", full: true, cost: 480});
assert.equal(e.fuel, "КВт·ч");
assert.equal(e.station, "Лукойл");
assert.equal(e.vol, 40);
assert.equal(e.vol2, 0);

/* U-6: второе топливо кВт·ч не обнуляется проверкой «то же топливо» */
var e2 = FL.store.normalizeEntry({vol: 40, fuel: "АИ-95", vol2: 30, fuel2: "КВт·ч",
  date: "2026-05-01T09:00"});
assert.equal(e2.fuel2, "КВт·ч");
assert.equal(e2.vol2, 30);

/* U-7: предзаполнение АЗС — последняя непустая, не демо */
FL.store.activeList = function(){
  return [
    {date: "2026-05-01T09:00", station: "Лукойл",   demo: false, odo: 1000},
    {date: "2026-05-15T09:00", station: "Татнефть", demo: false, odo: 1700},
    {date: "2026-05-10T09:00", station: "",         demo: false, odo: 1500},
    {date: "2026-05-20T09:00", station: "Газпром",  demo: true,  odo: 2000}
  ];
};
assert.equal(FL.store.lastStation(), "Татнефть");
FL.store.activeList = function(){ return [{date: "2026-05-01T09:00", station: "", demo: false}]; };
assert.equal(FL.store.lastStation(), "");

console.log("units tests: OK");
