/* test/report.test.js — экспорт CSV/Excel и версии через публичный FL.report.
   Запуск: node test/report.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");
require("../js/store.js");
require("../js/report.js");
var FL = global.FL;

var saved = [];
window.AndroidFiles = {
  save: function(name, mime, b64){ saved.push({name: name, mime: mime, b64: b64}); }
};
function decodeB64(b64){
  var bin = atob(b64), arr = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", {ignoreBOM: true}).decode(arr);
}
FL.log = function(){};
FL.toast = function(){};

FL.vehicles = [{id: "v1", name: "Мой автомобиль", model: ""}];
FL.activeVehicleId = "v1";
FL.expenses = [];
FL.reminders = [];
FL.entries = [
  {id: "e1", vehicleId: "v1", date: "2026-12-01T09:00", odo: 1000, vol: 40.5, fuel: "АИ-95", full: true, cost: 2531.25, station: "Лукойл"},
  {id: "e2", vehicleId: "v1", date: "2026-12-10T09:00", odo: 1500, vol: 35, fuel: "АИ-95", full: true, cost: 2100, station: "АЗС;\"Тест\""},
  {id: "e3", vehicleId: "v1", date: "2026-12-12T09:00", odo: 1800, vol: 20, vol2: 10, fuel: "АИ-95", fuel2: "Газ", full: true, cost: 2000, station: "Лукойл"},
  {id: "e4", vehicleId: "v1", date: "2026-12-15T09:00", odo: 1900, vol: 10, fuel: "АИ-95", full: false, cost: 600, station: "<script>alert(1)</script>"}
];

/* R-1: exportCsv — 13 колонок, десятичная запятая, Δ км у первой строки пуст */
FL.report.exportCsv();
assert.equal(saved.length, 1);
var c = saved[0];
assert.ok(/^fuel-log-\d{4}-\d{2}-\d{2}\.csv$/.test(c.name));
assert.equal(c.mime, "text/csv");
var csv = decodeB64(c.b64);
assert.ok(csv.charCodeAt(0) === 0xFEFF);
var lines = csv.slice(1).split("\n");
assert.equal(lines.length, 5);
var head = lines[0].split(";");
assert.equal(head.length, 13);
assert.equal(head[0], "автомобиль");
assert.equal(head[12], "топливо 2");
var r1 = lines[1].split(";");
assert.equal(r1.length, 13);
assert.equal(r1[2], "1000");
assert.equal(r1[3], "40,5");
assert.equal(r1[4], "АИ-95");
assert.equal(r1[5], "да");
assert.equal(r1[6], "2531,25");
assert.equal(r1[7], "62,50");
assert.equal(r1[8], "Лукойл");
assert.equal(r1[9], "");
assert.equal(r1[10], "");
assert.equal(r1[11], "");
assert.equal(r1[12], "");
/* R-2: Δ км и расход, кавычки для ; и " */
assert.ok(lines[2].indexOf('"АЗС;""Тест"""') >= 0);
var r2 = lines[2].split(";");
assert.equal(r2[r2.length - 4], "500");
assert.equal(r2[r2.length - 3], "7,00");
assert.equal(r2[r2.length - 2], "");
assert.equal(r2[r2.length - 1], "");
/* R-3: два топлива — цена пустая, объём 2/топливо 2 заполнены */
var r3 = lines[3].split(";");
assert.equal(r3[7], "");
assert.equal(r3[9], "300");
assert.equal(r3[10], "6,67");
assert.equal(r3[11], "10");
assert.equal(r3[12], "Газ");

/* R-4: exportExcel — числа как Number, строки экранируются */
saved = [];
FL.report.exportExcel();
assert.equal(saved.length, 1);
assert.ok(/\.xls$/.test(saved[0].name));
assert.equal(saved[0].mime, "application/vnd.ms-excel");
var xls = decodeB64(saved[0].b64);
assert.ok(xls.charCodeAt(0) === 0xFEFF);
assert.ok(xls.indexOf('<Data ss:Type="Number">40.5</Data>') >= 0);
assert.ok(xls.indexOf("&lt;script&gt;alert(1)&lt;/script&gt;") >= 0);
assert.ok(xls.indexOf("<script>alert(1)</script>") < 0);

/* R-5: compareVersions */
assert.ok(FL.report.compareVersions("2.3.10", "2.3.9") > 0);
assert.ok(FL.report.compareVersions("2.3.7", "2.3.7") === 0);
assert.ok(FL.report.compareVersions("2.3.6", "2.3.7") < 0);

console.log("report tests: OK");
