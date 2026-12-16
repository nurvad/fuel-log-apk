/* test/saf.test.js — формат резервной копии и имя файла SAF.
   Запуск: node test/saf.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
global.localStorage = {
  getItem: function(){ return null; },
  setItem: function(){},
  removeItem: function(){}
};
require("../js/config.js");
require("../js/core.js");
require("../js/store.js");
require("../js/report.js");
require("../js/saf.js");

var FL = global.FL;

/* B-1: имя файла по шаблону FuelLog_Backup_YYYY-MM-DD_HH-mm.json */
var nm = FL.saf.backupName(new Date(2026, 11, 16, 15, 30, 0));
assert.equal(nm, "FuelLog_Backup_2026-12-16_15-30.json");
assert.equal(typeof FL.saf.share, "function");

/* B-2: плоский формат экспорта совместим со старыми версиями и несёт метаданные */
FL.vehicles = [{id: "v1", name: "Авто"}];
FL.entries = [{id: "e1", vehicleId: "v1", date: "2026-12-16T10:00", odo: 1000, vol: 40, fuel: "АИ-95", full: true, cost: 3000, photo: "", station: "", vol2: 0, fuel2: ""}];
FL.expenses = [];
FL.reminders = [];
FL.activeVehicleId = "v1";
var json = FL.report.backupPayload();
var raw = JSON.parse(json);
assert.equal(raw.app, "FuelLog");
assert.equal(raw.version, FL.APP_VERSION);
assert.ok(typeof raw.timestamp === "number" && raw.timestamp > 0);
assert.ok(Array.isArray(raw.entries));
assert.ok(!raw.data, "плоский формат без вложенного data");
var p1 = FL.saf.parseBackup(json);
assert.equal(p1.counts.entries, 1);
assert.equal(p1.counts.vehicles, 1);

/* B-3: конверт {app, version, timestamp, data:{...}} из ТЗ тоже читается */
var env = JSON.stringify({
  app: "FuelLog", version: "2.3.4", timestamp: 1,
  data: {entries: raw.entries, expenses: [], reminders: [], vehicles: raw.vehicles, activeVehicleId: "v1"}
});
var p2 = FL.saf.parseBackup(env);
assert.equal(p2.counts.entries, 1);
assert.equal(p2.data.entries[0].id, "e1");

/* B-4: старый массив записей */
var p3 = FL.saf.parseBackup(JSON.stringify(raw.entries));
assert.equal(p3.counts.entries, 1);
assert.equal(p3.counts.expenses, 0);

/* B-5: BOM, битый JSON и чужие структуры отклоняются */
assert.equal(FL.saf.parseBackup("\ufeff" + json).counts.entries, 1);
assert.throws(function(){ FL.saf.parseBackup("{bad"); });
assert.throws(function(){ FL.saf.parseBackup("дата;пробег;литры"); });
assert.throws(function(){ FL.saf.parseBackup(JSON.stringify({rows: []})); });

/* B-6: восстановление заменяет данные, а не дописывает их (applyData) */
FL.entries = [{id: "old", vehicleId: "v1", date: "2026-01-01T09:00", odo: 1, vol: 10, fuel: "АИ-95", full: true}];
FL.store.applyData(p1.data);
assert.equal(FL.entries.length, 1);
assert.equal(FL.entries[0].id, "e1");
assert.ok(FL.entries.every(function(e){ return e.id !== "old"; }));

console.log("saf tests: OK");
