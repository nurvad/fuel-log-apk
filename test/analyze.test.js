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
  isEnergy: function(l){ return l === "КВт·ч"; },
  fuelUnit: function(l){ return l === "КВт·ч" ? "кВт·ч" : "л"; },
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

/* D-1: электромобиль — 50 / 45 / 50 кВт·ч, отрезок 600 км */
global.FL.vehicle = {fuel: "КВт·ч", fuel2: "", tank: 60, tank2: 0, ratio: 1};
var d1 = run([
  entry(50, 10000, true, {fuel: "КВт·ч", date: "2026-05-01"}),
  entry(45, 10300, true, {fuel: "КВт·ч", date: "2026-05-10"}),
  entry(50, 10600, true, {fuel: "КВт·ч", date: "2026-05-20"})
]);
near(d1.avg, 15.8333, "D-1 avg");
assert.equal(d1.featured.label, "КВт·ч");
assert.equal(d1.totalEnergy, 145);
assert.equal(d1.totalLitres, 0);

/* D-2: ratio не влияет ни на расход кВт·ч, ни на остаток батареи */
global.FL.vehicle = {fuel: "КВт·ч", fuel2: "", tank: 60, tank2: 0, ratio: 0.5};
var d2 = run([
  entry(50, 10000, true, {fuel: "КВт·ч", date: "2026-05-01"}),
  entry(45, 10300, true, {fuel: "КВт·ч", date: "2026-05-10"}),
  entry(50, 10600, true, {fuel: "КВт·ч", date: "2026-05-20"})
]);
near(d2.avg, 15.8333, "D-2 ratio ignored");
var t2 = A.tankEstimate(d2);
near(t2.level, 60, "D-2 уровень = ёмкость батареи");
near(t2.range, 378.95, "D-2 запас хода");

/* D-3: гибрид — у каждого вида свой расход, главный вид из настроек авто */
global.FL.vehicle = {fuel: "АИ-95", fuel2: "КВт·ч", tank: 40, tank2: 60, ratio: 1};
var d3 = run([
  entry(40, 20000, true, {cost: 2400, date: "2026-05-20"}),
  entry(60, 20000, true, {fuel: "КВт·ч", cost: 720, date: "2026-05-20"}),
  entry(40, 20500, true, {cost: 2400, date: "2026-05-25"}),
  entry(55, 20500, true, {fuel: "КВт·ч", cost: 660, date: "2026-05-25"})
]);
near(d3.byFuel.filter(function(f){ return f.label === "АИ-95"; })[0].avg, 8.0, "D-3 petrol");
near(d3.byFuel.filter(function(f){ return f.label === "КВт·ч"; })[0].avg, 11.0, "D-3 ev");
assert.equal(d3.byFuel[0].label, "КВт·ч", "D-3 доминанта по объёму");
assert.equal(d3.featured.label, "АИ-95", "D-3 главный вид — из настроек");
near(d3.avg, 8.0, "D-3 главная цифра = бензин");
assert.equal(d3.totalDist, 500);
assert.equal(d3.totalLitres, 80);
assert.equal(d3.totalEnergy, 115);
near(d3.costPerKm, 12.36, "D-3 ₽/км = все траты / весь пробег");

/* E-1: гибрид — два независимых остатка и два запаса хода */
global.FL.vehicle = {fuel: "АИ-95", fuel2: "КВт·ч", tank: 40, tank2: 60, ratio: 1};
var e1 = run([
  entry(40, 20000, true, {cost: 2400, date: "2026-05-20"}),
  entry(60, 20000, true, {fuel: "КВт·ч", cost: 720, date: "2026-05-20"}),
  entry(40, 20500, true, {cost: 2400, date: "2026-05-25"}),
  entry(55, 20500, true, {fuel: "КВт·ч", cost: 660, date: "2026-05-25"})
]);
var t1 = A.tankEstimate(e1);
near(t1.level, 40, "E-1 бак");
near(t1.level2, 60, "E-1 батарея");
near(t1.range, 500, "E-1 запас бензина");
near(t1.range2, 545.45, "E-1 запас батареи");

/* E-2: частичная заправка показывает независимость балансов */
global.FL.vehicle = {fuel: "АИ-95", fuel2: "КВт·ч", tank: 40, tank2: 60, ratio: 1};
var e2 = run([
  entry(40, 1000, true, {date: "2026-06-01"}),
  entry(60, 1000, true, {fuel: "КВт·ч", date: "2026-06-01"}),
  entry(40, 1500, true, {date: "2026-06-10"}),
  entry(55, 1500, true, {fuel: "КВт·ч", date: "2026-06-10"}),
  entry(25, 1800, false, {fuel: "КВт·ч", date: "2026-06-20"})
]);
var t2 = A.tankEstimate(e2);
near(t2.level, 40, "E-2 бак не изменился");
near(t2.range, 500, "E-2 запас бензина не изменился");
near(t2.level2, 52, "E-2 батарея: 60 − 300·0,11 + 25");
near(t2.range2, 472.73, "E-2 запас батареи");

/* E-3: ratio не влияет на гибрид */
global.FL.vehicle = {fuel: "АИ-95", fuel2: "КВт·ч", tank: 40, tank2: 60, ratio: 0.5};
var t3 = A.tankEstimate(run([
  entry(40, 20000, true, {date: "2026-05-20"}),
  entry(60, 20000, true, {fuel: "КВт·ч", date: "2026-05-20"}),
  entry(40, 20500, true, {date: "2026-05-25"}),
  entry(55, 20500, true, {fuel: "КВт·ч", date: "2026-05-25"})
]));
near(t3.level, 40, "E-3 уровень бака");
near(t3.level2, 60, "E-3 уровень батареи");
near(t3.range, 500, "E-3 запас бензина");
near(t3.range2, 545.45, "E-3 запас батареи");

/* C-9: только частичные заправки — расход предварительный, первая не входит */
var r9 = A.fuelConsumption("АИ-95", [
  entry(20, 1000, false, {date: "2026-02-01"}),
  entry(25, 1200, false, {date: "2026-02-05"}),
  entry(30, 1400, false, {date: "2026-02-10"})
]);
assert.equal(r9.ff.length, 0);
assert.equal(r9.method, "segment");
near(r9.avg, 13.75, "C-9 avg");

/* C-10: одна частичная запись — расхода нет, метод всё равно segment */
var r10 = A.fuelConsumption("АИ-95", [
  entry(20, 1000, false, {date: "2026-02-01"})
]);
assert.equal(r10.avg, null);
assert.equal(r10.method, "segment");

/* C-11: регрессия полного бака — method === full */
assert.equal(r1.method, "full");
assert.equal(r6.method, "full");
assert.equal(r8.method, "full");
assert.equal(a5.byFuel.filter(function(f){ return f.label === "АИ-95"; })[0].method, "full");
assert.equal(a5.byFuel.filter(function(f){ return f.label === "Газ"; })[0].method, "full");

/* C-12: частичная + затем два полных — метод полного бака, прежние числа */
var r12 = A.fuelConsumption("АИ-95", [
  entry(45, 1000, true, {date: "2026-03-01"}),
  entry(20, 1200, false, {date: "2026-03-05"}),
  entry(40, 1500, true, {date: "2026-03-10"}),
  entry(40, 2000, true, {date: "2026-03-15"})
]);
assert.equal(r12.ff.length, 2);
assert.equal(r12.method, "full");
near(r12.avg, 10.0, "C-12 avg");

/* C-13: все отрезки incomplete — не «full», а предварительная оценка */
var r13 = A.fuelConsumption("АИ-95", [
  entry(45, 1000, true, {date: "2026-04-01"}),
  entry(40, 1500, true, {date: "2026-04-10", missed: true}),
  entry(45, 2000, true, {date: "2026-04-20", missed: true})
]);
assert.equal(r13.ff.length, 2);
assert.equal(r13.ff[0].incomplete, true);
assert.equal(r13.method, "segment");
near(r13.avg, 8.5, "C-13 avg");

/* C-14: odoReset — скачка пробега нет, оценка конечна */
var r14 = A.fuelConsumption("АИ-95", [
  entry(40, 100000, false, {date: "2026-05-01"}),
  entry(40, 100500, false, {date: "2026-05-05"}),
  entry(40, 100, false, {date: "2026-05-10", odoReset: true}),
  entry(40, 600, false, {date: "2026-05-15"})
]);
assert.equal(r14.ff.length, 0);
assert.equal(r14.method, "segment");
assert.ok(r14.avg !== null && isFinite(r14.avg), "C-14 avg конечен");
near(r14.avg, 12.0, "C-14 avg");
assert.equal(r14.segment.dist, 1000);

/* Экспорт и единая подпись метода */
assert.equal(typeof A.segmentAvg, "function");
assert.equal(typeof A.methodLabel, "function");
assert.equal(A.methodLabel({method: "full"}), "по методу полного бака");
assert.equal(A.methodLabel({method: "segment"}), "предварительно · по частичным заправкам");
assert.equal(A.methodLabel(null), "предварительно · по частичным заправкам");

/* C-15: марки бензина (АИ-95 + АИ-92) считаются одной цепочкой */
global.FL.vehicle = {fuel:"АИ-95", fuel2:"", tank:60, tank2:0, ratio:1};
var a15 = run([
  entry(40, 1000, true, {fuel:"АИ-95", date:"2026-07-01"}),
  entry(40, 1500, true, {fuel:"АИ-92", date:"2026-07-05"}),
  entry(40, 2000, true, {fuel:"АИ-95", date:"2026-07-10"})
]);
near(a15.avg, 8.0, "C-15 общий расход марок");
near(a15.byFuel.filter(function(f){ return f.label === "АИ-95"; })[0].avg, 8.0, "C-15 АИ-95");
near(a15.byFuel.filter(function(f){ return f.label === "АИ-92"; })[0].avg, 8.0, "C-15 АИ-92");
assert.equal(a15.rows.length, 3, "C-15 строки не продублированы");
assert.equal(a15.rows[1].dist, 500);
near(FL.analyze.tankEstimate(a15).range, 750, "C-15 запас хода по общему расходу");

/* C-16: календарный срок «сегодня»/«через 1 день» не зависит от часа */
function localIsoDay(offset){
  var d = new Date();
  var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset);
  function p2(n){ return n < 10 ? "0" + n : "" + n; }
  return x.getFullYear() + "-" + p2(x.getMonth() + 1) + "-" + p2(x.getDate());
}
function remDate(iso){
  return {id:"r-date", title:"Дата", doneDate:"", dueDate:iso, dueOdo:null,
          everyKm:null, everyMonths:null, lastDone:"", lastOdo:null};
}
assert.equal(A.reminderStatus(remDate(localIsoDay(0)), {odoMax:null}).text, "сегодня");
assert.ok(A.reminderStatus(remDate(localIsoDay(1)), {odoMax:null}).text.indexOf("через 1") === 0);
assert.ok(A.reminderStatus(remDate(localIsoDay(-1)), {odoMax:null}).text.indexOf("просрочено на 1") === 0);

console.log("analyze tests: OK");
