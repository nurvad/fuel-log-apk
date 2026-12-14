/* test/analyze.test.js — проверка расчёта расхода без зависимостей.
   Запуск: node test/analyze.test.js (CI делает это до Gradle). */
"use strict";

var assert = require("assert");
global.window = {};
var rev = 0;
global.FL = {
  num: function(v){ return v === null || v === undefined || v === "" ? null : (isFinite(+v) ? +v : null); },
  timeOf: function(e){ return new Date(e.date + "T09:00").getTime(); },
  dateShort: function(s){ return s; },
  dateFull: function(s){ return s; },
  dateStamp: function(d){ return new Date(d).toISOString().slice(0, 10); },
  fmt: function(v){ return String(v); },
  plural: function(){ return ""; },
  vehicle: {ratio: 1},
  SYSTEM: {DEFAULT_TANK_L: 60, MS_PER_DAY: 86400000},
  ANOMALY: {marginPct: 25, minL100: 0},
  store: {
    activeList: function(){ return []; },
    activeExpenses: function(){ return []; },
    activeReminders: function(){ return []; },
    revision: function(){ return rev; }
  },
  log: function(){}
};
require("../js/analyze.js");
var A = global.FL.analyze;
var uid = 0;

function entry(vol, odo, full, opt){
  opt = opt || {};
  var e = {
    id: "e" + (++uid), vehicleId: "v1", date: opt.date || "2026-01-01",
    odo: odo, vol: vol, fuel: opt.fuel || "АИ-95", full: full,
    cost: opt.cost === undefined ? null : opt.cost,
    vol2: opt.vol2 || 0, fuel2: opt.fuel2 || ""
  };
  if(opt.odoReset) e.odoReset = true;
  if(opt.missed) e.missed = true;
  return e;
}
function near(a, b, msg){ assert.ok(Math.abs(a - b) < 0.01, msg + ": " + a + " != " + b); }
function run(list){ global.FL.store.activeList = function(){ return list; }; rev++; A.invalidate(); return A.analyze(); }

/* C-1: полный бак, монотонный журнал */
var r1 = A.fuelConsumption("АИ-95", [
  entry(45, 41000, true), entry(40, 41500, true), entry(42, 42100, true)
]);
near(r1.avg, 7.4545, "C-1 avg");
assert.equal(r1.ff.length, 2);

/* C-2: запись без одометра не рвёт отрезок */
var r2 = A.fuelConsumption("АИ-95", [
  entry(45, 41000, true), entry(40, null, true), entry(42, 42100, true)
]);
near(r2.avg, 7.4545, "C-2 avg");
assert.equal(r2.ff.length, 1);
near(r2.ff[0].dist, 1100, "C-2 dist");

/* C-3: два вида в одной записи не смешиваются */
var a3 = run([
  entry(40, 41000, true, {vol2: 30, fuel2: "Газ", date: "2026-01-01"}),
  entry(40, 41500, true, {vol2: 30, fuel2: "Газ", date: "2026-01-10"}),
  entry(40, 42100, true, {vol2: 30, fuel2: "Газ", date: "2026-01-20"})
]);
near(a3.byFuel.filter(function(f){ return f.label === "АИ-95"; })[0].avg, 7.2727, "C-3 petrol");
near(a3.byFuel.filter(function(f){ return f.label === "Газ"; })[0].avg, 5.4545, "C-3 gas");

/* C-4: замена приборки — totalDist суммой приростов */
var a4 = run([
  entry(40, 100000, true, {date: "2026-01-01"}),
  entry(40, 100500, true, {date: "2026-01-10"}),
  entry(40, 200, true, {date: "2026-01-20", odoReset: true}),
  entry(40, 700, true, {date: "2026-01-30"})
]);
assert.equal(a4.totalDist, 1000);

/* C-5: две записи на одном пробеге (разные виды) */
var a5 = run([
  entry(40, 41000, true, {date: "2026-01-01"}),
  entry(60, 41000, true, {date: "2026-01-01", fuel: "Газ"}),
  entry(40, 41500, true, {date: "2026-01-10"}),
  entry(60, 41500, true, {date: "2026-01-10", fuel: "Газ"})
]);
near(a5.byFuel.filter(function(f){ return f.label === "АИ-95"; })[0].avg, 8.0, "C-5 petrol");
near(a5.byFuel.filter(function(f){ return f.label === "Газ"; })[0].avg, 12.0, "C-5 gas");

/* C-6: пропущенная заправка исключает отрезок */
var r6 = A.fuelConsumption("АИ-95", [
  entry(45, 41000, true, {date: "2026-01-01"}),
  entry(42, 42100, true, {date: "2026-01-10", missed: true}),
  entry(45, 43000, true, {date: "2026-01-20"}),
  entry(44, 43500, true, {date: "2026-01-30"})
]);
near(r6.avg, 6.357, "C-6 avg");
assert.equal(r6.ff.length, 3);
assert.equal(r6.ff[0].incomplete, true);

/* C-7: нет сумм при двух видах — null, не 0 */
var a7 = run([
  entry(40, 41000, true, {vol2: 30, fuel2: "Газ", date: "2026-01-01"}),
  entry(40, 41500, true, {vol2: 30, fuel2: "Газ", date: "2026-01-10"}),
  entry(40, 42100, true, {vol2: 30, fuel2: "Газ", date: "2026-01-20"})
]);
assert.equal(a7.costPerKm, null);
assert.equal(a7.costPartial, true);

/* C-8: частичная заправка */
var r8 = A.fuelConsumption("АИ-95", [
  entry(45, 1000, true, {date: "2026-01-01"}),
  entry(20, 1200, false, {date: "2026-01-10"}),
  entry(40, 1500, true, {date: "2026-01-20"})
]);
near(r8.avg, 12.0, "C-8 avg");

console.log("analyze tests: OK");
