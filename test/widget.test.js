/* test/widget.test.js — снимок виджета: формат, единицы, дельта, тренд, push.
   Запуск: node test/widget.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");

var pushed = [];
global.AndroidWidget = {
  pushState: function (json) { pushed.push(json); },
  takeAction: function () { return ""; }
};

require("../js/widget.js");
var FL = global.FL;

var entries = [{id: "e1", vehicleId: "v1", vol: 40, fuel: "АИ-95", date: "2026-12-01T10:00", odo: 1000, full: true}];
var analysis = null;
var tank = null;

FL.store = {
  activeList: function () { return entries; }
};
FL.analyze = {
  analyze: function () { return analysis; },
  tankEstimate: function () { return tank; }
};

function withData() {
  entries = [{id: "e1", vehicleId: "v1", vol: 40, fuel: "АИ-95", date: "2026-12-01T10:00", odo: 1000, full: true}];
  FL.vehicle = {fuel: "АИ-95", fuel2: ""};
  analysis = {
    featured: {
      label: "АИ-95", avg: 8.4, delta: -0.34,
      ff: [{l100: 8.6}, {l100: 8.1}, {l100: 8.4}]
    },
    byFuel: [{label: "АИ-95", avg: 8.4}]
  };
  tank = {pct: 62, range: 412.7, level: 34, cap: 55, pct2: 0, range2: null, cap2: 0};
}

/* W-1: основной блок */
withData();
var s = FL.widget.build();
assert.equal(s.v, 1);
assert.equal(s.hasData, true);
assert.equal(s.primary.avgText, "8,40");
assert.equal(s.primary.unitText, "л/100");
assert.equal(s.primary.deltaText, "▼ 0,34");
assert.equal(s.primary.deltaDir, -1);
assert.equal(s.primary.pct, 62);
assert.equal(s.primary.rangeText, "~410 км");
assert.deepEqual(s.trend, [8.6, 8.1, 8.4]);
assert.equal(s.primary.gaugeMax, 12);
assert.equal(s.second, null);

/* W-2: второе топливо и свой бак */
FL.vehicle = {fuel: "АИ-95", fuel2: "Газ"};
analysis.byFuel.push({label: "Газ", avg: 9.9});
tank.pct2 = 41;
tank.range2 = 168.4;
tank.cap2 = 44;
var s2 = FL.widget.build();
assert.equal(s2.second.label, "Газ");
assert.equal(s2.second.avgText, "9,90");
assert.equal(s2.second.pct, 41);
assert.equal(s2.second.rangeText, "~170 км");

/* W-3: электричество — другая единица */
FL.vehicle = {fuel: "КВт·ч", fuel2: ""};
analysis.featured = {label: "КВт·ч", avg: 15.2, delta: null, ff: [{l100: 15.2}]};
analysis.byFuel = [{label: "КВт·ч", avg: 15.2}];
var s3 = FL.widget.build();
assert.equal(s3.primary.unitText, "кВт·ч/100");
assert.equal(s3.primary.deltaText, "первый замер");

/* W-4: нет реальных записей — заглушка */
entries = [];
var s4 = FL.widget.build();
assert.equal(s4.hasData, false);
assert.equal(s4.primary.avgText, "—");
assert.equal(s4.primary.tankText, "");
assert.deepEqual(s4.trend, [], "демо-график не попадает в снимок");

/* W-5: push без моста и дедупликация */
withData();
pushed.length = 0;
assert.equal(FL.widget.push(true), true);
assert.equal(pushed.length, 1);
assert.equal(FL.widget.push(false), true);
assert.equal(pushed.length, 1, "одинаковый снимок не отправляется дважды");
entries = [];
assert.equal(FL.widget.push(false), true);
assert.equal(pushed.length, 2);
JSON.parse(pushed[0]);

console.log("widget.test.js: OK");
