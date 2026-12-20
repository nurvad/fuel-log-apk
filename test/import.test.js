/* test/import.test.js — импорт CSV/JSON через публичный API (FL.importCsvText /
   FL.importAnyText). Запуск: node test/import.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");
require("../js/store.js");
require("../js/import.js");
var FL = global.FL;

function reset(){
  FL.entries = [];
  FL.expenses = [];
  FL.reminders = [];
  FL.vehicles = [FL.store.defaultVehicle()];
  FL.vehicles[0].tank = 60;
  FL.vehicles[0].extra = 8;
  FL.vehicles[0].tank2 = 0;
  FL.vehicles[0].fuel = "АИ-95";
  FL.vehicles[0].fuel2 = "";
  FL.vehicles[0].ratio = 1;
  FL.activeVehicleId = FL.DEFAULT_VEHICLE_ID;
  FL.store.syncVehicle();
  FL.toast = function(){};
  FL.log = function(){};
  FL.closeDialog = function(){};
  FL.el = function(){ return null; };
}
var commits = 0, onboarded = 0;
global.commit = function(){ commits++; };
global.renderGarage = function(){};
global.markOnboarded = function(){ onboarded++; };

/* I-1: CSV с «;», шапка, десятичная запятая, «да» для полного бака,
   колонка «цена» не попадает в сумму, выбор колонок по шапке */
reset();
var csv1 = [
  "Дата;Пробег;Объём;Топливо;Полный бак;Цена;Сумма;АЗС",
  "01.05.2026;1000;40,5;АИ-95;да;62,5;2531,25;Лукойл",
  "15.05.2026;1500;35;АИ-95;нет;60;2100;Лукойл"
].join("\n");
var r1 = FL.importCsvText(csv1);
assert.equal(r1.added, 2);
assert.equal(r1.skipped, 0);
assert.equal(FL.entries.length, 2);
var e1 = FL.entries[0];
assert.equal(e1.date, "2026-05-01T09:00");
assert.equal(e1.odo, 1000);
assert.equal(e1.vol, 40.5);
assert.equal(e1.fuel, "АИ-95");
assert.equal(e1.full, true);
assert.equal(e1.station, "Лукойл");
assert.equal(e1.cost, 2531.25);

/* I-2: повторный импорт того же CSV — дубли (допуск 0,06 л / 0,6 км) */
var r2 = FL.importCsvText(csv1);
assert.equal(r2.added, 0);
assert.equal(r2.skipped, 2);

/* I-3: старый округлённый CSV (40,5 вместо 40,54; 1000 вместо 1000,4) — дубль */
FL.entries[0].vol = 40.54;
FL.entries[0].odo = 1000.4;
var csvOld = [
  "Дата;Пробег;Объём;Топливо;Полный бак;Цена;Сумма;АЗС",
  "01.05.2026;1000;40,5;АИ-95;да;62,5;2531,25;Лукойл"
].join("\n");
assert.equal(FL.importCsvText(csvOld).added, 0);

/* I-4: разделитель «,» и табуляция, позиционная строка без шапки */
reset();
var r3 = FL.importCsvText("01.06.2026,2000,30,АИ-92,1,1500,Татнефть");
assert.equal(r3.added, 1);
assert.equal(FL.entries[0].fuel, "АИ-92");
assert.equal(FL.entries[0].cost, 1500);

/* I-5: два вида топлива: vol2/литры2/топливо2; fuel2 по умолчанию из настроек */
reset();
FL.vehicles[0].fuel2 = "Газ";
FL.store.syncVehicle();
var r4 = FL.importCsvText("Дата;Пробег;Объём;Топливо;Объём 2;Топливо 2;Полный бак;Сумма\n01.07.2026;3000;40;АИ-95;30;Газ;да;2700");
assert.equal(r4.added, 1);
assert.equal(FL.entries[0].vol2, 30);
assert.equal(FL.entries[0].fuel2, "Газ");
var r5 = FL.importCsvText("Дата;Пробег;Объём;Топливо;Объём 2;Полный бак;Сумма\n01.08.2026;3500;40;АИ-95;25;да;2400");
assert.equal(r5.added, 1);
assert.equal(FL.entries[1].vol2, 25);
assert.equal(FL.entries[1].fuel2, "Газ");

/* I-6: колонки «автомобиль»/«АЗС»; враждебный id нормализуется */
reset();
FL.vehicles.push({id: "v2", name: "Газель", model: "Next", tank: 80, extra: 0, tank2: 0, fuel: "АИ-95", fuel2: "", ratio: 1});
FL.store.syncVehicle();
var r6 = FL.importCsvText("Автомобиль;Дата;Пробег;Объём;Топливо;Полный бак;Сумма;АЗС\nГазель · Next;01.09.2026;500;50;АИ-95;да;3000;Газпром");
assert.equal(r6.added, 1);
assert.equal(FL.entries[0].vehicleId, "v2");
assert.equal(FL.entries[0].station, "Газпром");
var evil = FL.store.normalizeEntry({id: "\"><img src=x onerror=alert(1)>", vol: 10});
assert.ok(evil && /^[A-Za-z0-9_-]{1,64}$/.test(evil.id));

/* I-7: JSON-массив и плоско {entries:…}; круговорот своего CSV — 0 добавленных */
reset();
var json1 = JSON.stringify([{date: "2026-05-01T09:00", odo: 1000, vol: 40, fuel: "АИ-95", full: true, cost: 2400}]);
FL.importAnyText(json1);
assert.equal(FL.entries.length, 1);
FL.importAnyText(JSON.stringify({entries: FL.entries}));
assert.equal(FL.entries.length, 1);

reset();
var csvEx = [
  "автомобиль;дата;пробег;объём;топливо;полный бак;сумма;цена;АЗС;Δ км;расход;объём 2;топливо 2",
  "Мой автомобиль;2026-05-01T09:00;1000;40,5;АИ-95;да;2531,25;62,5;Лукойл;0;0;0;"
].join("\n");
assert.equal(FL.importCsvText(csvEx).added, 1);
assert.equal(FL.importCsvText(csvEx).added, 0);

/* I-8: на первом запуске с реальным CSV демо удаляется; пустой CSV — нет */
reset();
FL.entries = [{id: "d1", vehicleId: FL.DEFAULT_VEHICLE_ID, date: "2026-04-01T09:00", odo: 100, vol: 10, fuel: "АИ-95", full: true, cost: 600, demo: true}];
var r8 = FL.importCsvText("Дата;Пробег;Объём;Топливо;Полный бак;Сумма\n01.05.2026;1000;40;АИ-95;да;2400");
assert.equal(r8.added, 1);
assert.ok(!FL.entries.some(function(e){ return e.demo; }));

reset();
FL.entries = [{id: "d2", vehicleId: FL.DEFAULT_VEHICLE_ID, date: "2026-04-01T09:00", odo: 100, vol: 10, fuel: "АИ-95", full: true, cost: 600, demo: true}];
var r9 = FL.importCsvText("Дата;Пробег;Объём;Топливо;Полный бак;Сумма\n01.05.2026;1000;;АИ-95;да;");
assert.equal(r9.added, 0);
assert.equal(FL.entries.length, 1);

/* I-9: активное авто с записями выбирается, если текущее пусто */
reset();
FL.vehicles.push({id: "v2", name: "Газель", model: "", tank: 80, extra: 0, tank2: 0, fuel: "АИ-95", fuel2: "", ratio: 1});
FL.activeVehicleId = "v2";
FL.store.syncVehicle();
FL.importCsvText("Автомобиль;Дата;Пробег;Объём;Топливо;Полный бак;Сумма\nМой автомобиль;01.05.2026;1000;40;АИ-95;да;2400");
assert.equal(FL.activeVehicleId, FL.DEFAULT_VEHICLE_ID);

/* I-10: пустой ввод — ошибка */
var threw = false;
try{ FL.importCsvText("   "); }catch(err){ threw = /empty/.test(String(err && err.message)); }
assert.ok(threw);
assert.ok(commits > 0);
assert.ok(onboarded > 0);

console.log("import tests: OK");
