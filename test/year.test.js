/* test/year.test.js — годовой обзор: фильтр по году, пробег, missed, месяцы.
   Запуск: node test/year.test.js (CI — до Gradle, в обоих job). */
"use strict";

var assert = require("assert");
global.window = {};
var rev = 0;
var entries = [], expenses = [];
global.FL = {
  num: function(v){ return v === null || v === undefined || v === "" ? null : (isFinite(+v) ? +v : null); },
  timeOf: function(e){ return new Date(e.date + "T09:00").getTime(); },
  dateShort: function(s){ return s; },
  dateFull: function(s){ return s; },
  dateStamp: function(d){ return new Date(d).toISOString().slice(0, 10); },
  fmt: function(v, d){ return d ? Number(v).toFixed(d) : String(Math.round(v)); },
  plural: function(){ return ""; },
  vehicle: {ratio: 1},
  isEnergy: function(l){ return l === "КВт·ч"; },
  fuelUnit: function(l){ return l === "КВт·ч" ? "кВт·ч" : "л"; },
  SYSTEM: {DEFAULT_TANK_L: 60, MS_PER_DAY: 86400000},
  ANOMALY: {marginPct: 25, minL100: 0},
  store: {
    activeList: function(){ return entries; },
    activeExpenses: function(){ return expenses; },
    revision: function(){ return rev; }
  },
  log: function(){}
};
require("../js/analyze.js");
var A = global.FL.analyze;

function e(vol, odo, full, opt){
  opt = opt || {};
  var x = {id: "e" + (++rev), vehicleId: "v1", date: opt.date || "2026-01-10",
    odo: odo, vol: vol, fuel: opt.fuel || "АИ-95", full: full,
    cost: opt.cost === undefined ? null : opt.cost, vol2: 0, fuel2: ""};
  if(opt.odoReset) x.odoReset = true;
  if(opt.missed) x.missed = true;
  return x;
}

/* Y-1: год не смешивается, отрезок одного года */
entries = [
  e(40, 100000, true, {date: "2025-12-20", cost: 3000}),
  e(40, 100500, true, {date: "2026-01-10", cost: 3100}),
  e(45, 101100, true, {date: "2026-02-10", cost: 3500})
];
expenses = [];
var s1 = A.yearStats(2026);
assert.equal(s1.fills, 2);
assert.equal(s1.litres, 85);
assert.equal(s1.fuelCost, 6600);
assert.equal(s1.firstDate, "2026-01-10");
assert.equal(s1.lastDate, "2026-02-10");
assert.ok(s1.best && Math.abs(s1.best.l100 - 7.5) < 0.01, "Y-1 best");

/* Y-2: пробег суммой приростов и сброс приборки */
entries = [
  e(40, 100000, true, {date: "2026-01-01"}),
  e(40, 100500, true, {date: "2026-02-01"}),
  e(40, 200, true, {date: "2026-03-01", odoReset: true}),
  e(40, 700, true, {date: "2026-04-01"})
];
assert.equal(A.yearStats(2026).dist, 1000);

/* Y-3: missed не входит в средний расход, но литры остаются в итогах */
entries = [
  e(45, 1000, true, {date: "2026-01-01"}),
  e(42, 2100, true, {date: "2026-02-01", missed: true}),
  e(45, 3000, true, {date: "2026-03-01"}),
  e(44, 3500, true, {date: "2026-04-01"})
];
var s3 = A.yearStats(2026);
assert.ok(Math.abs(s3.avg - 6.357) < 0.01, "Y-3 avg");
assert.equal(s3.litres, 176);
assert.ok(s3.best && Math.abs(s3.best.l100 - 5.0) < 0.01, "Y-3 best");

/* Y-4: нет данных за год */
entries = [e(40, 1000, true, {date: "2026-01-01"})];
expenses = [];
var s4 = A.yearStats(2024);
assert.equal(s4.empty, true);
assert.equal(s4.avg, null);
assert.equal(s4.perKm, null);
assert.equal(s4.month, null);

/* Y-5: самый дорогой месяц */
entries = [
  e(40, 1000, true, {date: "2026-01-05", cost: 1000}),
  e(40, 1500, true, {date: "2026-02-05", cost: 5000}),
  e(40, 2000, true, {date: "2026-03-05", cost: 2000})
];
assert.equal(A.yearStats(2026).month, 1);
assert.equal(A.yearStats(2026).monthSum, 5000);

/* Y-6: ₽/км включает расходы, чек — только топливо */
entries = [
  e(40, 1000, true, {date: "2026-01-05", cost: 3000}),
  e(40, 2000, true, {date: "2026-02-05", cost: 3000})
];
expenses = [{date: "2026-03-01", amount: 2000}];
var s6 = A.yearStats(2026);
assert.ok(Math.abs(s6.perKm - 8.0) < 0.001, "Y-6 perKm");
assert.equal(s6.check, 3000);
assert.equal(s6.otherCost, 2000);

/* Y-7: список лет, новые сверху */
entries = [
  e(40, 1000, true, {date: "2025-01-01"}),
  e(40, 2000, true, {date: "2026-01-01"})
];
expenses = [];
assert.deepEqual(A.yearsWithData(), ["2026", "2025"]);

/* Y-8: электромобиль — литров нет, объём года в кВт·ч */
entries = [
  e(50, 1000, true, {date: "2026-01-01", fuel: "КВт·ч"}),
  e(45, 1600, true, {date: "2026-02-01", fuel: "КВт·ч"})
];
expenses = [];
var s8 = A.yearStats(2026);
assert.equal(s8.energy, 95);
assert.equal(s8.litres, 0);
assert.equal(s8.avgUnit, "кВт·ч");
assert.equal(s8.avgLabel, "КВт·ч");

/* Y-9: гибрид — литры и кВт·ч раздельно, главный вид года из настроек */
global.FL.vehicle = {fuel: "АИ-95", fuel2: "КВт·ч", ratio: 1};
entries = [
  e(40, 1000, true, {date: "2026-01-10"}),
  e(60, 1000, true, {date: "2026-01-10", fuel: "КВт·ч"}),
  e(40, 1500, true, {date: "2026-02-10"}),
  e(55, 1500, true, {date: "2026-02-10", fuel: "КВт·ч"})
];
expenses = [];
var s9 = A.yearStats(2026);
assert.equal(s9.litres, 80);
assert.equal(s9.energy, 115);
assert.equal(s9.fills, 4);
assert.equal(s9.avgLabel, "АИ-95", "Y-9 главный вид — из настроек");
assert.equal(s9.avgUnit, "л");
assert.ok(Math.abs(s9.avg - 8.0) < 0.01, "Y-9 средний расход = бензин");

console.log("year tests: OK");
