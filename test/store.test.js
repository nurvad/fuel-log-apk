/* test/store.test.js — нормализация записей/авто и выбор активного авто.
   Запуск: node test/store.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");
require("../js/store.js");
var FL = global.FL;

/* S-1: normalizeEntry — второе топливо и регистр меток */
var e1 = FL.store.normalizeEntry({vol: 40, fuel: "газ", vol2: 10, date: "2026-05-01T09:00"});
assert.equal(e1.fuel, "Газ");
assert.equal(e1.vol2, 0);
assert.equal(e1.fuel2, "");
var e2 = FL.store.normalizeEntry({vol: 40, fuel: "АИ-95", vol2: 10, fuel2: "АИ-95", date: "2026-05-01T09:00"});
assert.equal(e2.vol2, 0);
var e3 = FL.store.normalizeEntry({vol: 40, fuel: "дт", vol2: 10, fuel2: "газ", date: "2026-05-01T09:00"});
assert.equal(e3.fuel, "ДТ");
assert.equal(e3.vol2, 10);
assert.equal(e3.fuel2, "Газ");
assert.equal(FL.store.normalizeEntry({vol: 0, fuel: "АИ-95"}), null);

/* S-2: враждебный id заменяется на безопасный uid, валидный сохраняется */
var evil = FL.store.normalizeEntry({id: "\"><img src=x onerror=alert(1)>", vol: 10});
assert.ok(/^[A-Za-z0-9_-]{1,64}$/.test(evil.id));
assert.ok(evil.id.indexOf("<") < 0);
var good = FL.store.normalizeEntry({id: "ok_1", vol: 10});
assert.equal(good.id, "ok_1");

/* S-3: normalizeVehicle — пустые баки → 60/8/0, ratio зажимается в 0.3…3 */
var v = FL.store.normalizeVehicle({tank: "", extra: "", tank2: "", ratio: 0.1, fuel: "АИ-95"});
assert.equal(v.tank, 60);
assert.equal(v.extra, 8);
assert.equal(v.tank2, 0);
assert.equal(v.ratio, 0.3);
assert.equal(FL.store.normalizeVehicle({ratio: 5}).ratio, 3);
assert.equal(FL.store.normalizeVehicle({ratio: 1.2}).ratio, 1.2);
assert.equal(FL.store.normalizeVehicle({ratio: "плохо"}).ratio, 1);

/* S-4: applyData сохраняет явно выбранное авто, даже если у него нет записей */
var data = {
  vehicles: [{id: "v1", name: "Первое"}, {id: "v2", name: "Второе"}],
  activeVehicleId: "v1",
  entries: [
    {vehicleId: "v2", date: "2026-05-01T09:00", vol: 40, fuel: "АИ-95"},
    {vehicleId: "v2", date: "2026-05-10T09:00", vol: 35, fuel: "АИ-95"},
    {vehicleId: "v2", date: "2026-05-20T09:00", vol: 30, fuel: "АИ-95"}
  ],
  expenses: [],
  reminders: []
};
FL.store.applyData(data);
assert.equal(FL.activeVehicleId, "v1");
assert.equal(FL.vehicle.id, "v1");
assert.equal(FL.entries.length, 3);

/* S-5: без activeVehicleId выбирается авто с наибольшим числом записей */
data.activeVehicleId = undefined;
FL.store.applyData(data);
assert.equal(FL.activeVehicleId, "v2");
assert.equal(FL.vehicle.id, "v2");

console.log("store tests: OK");
