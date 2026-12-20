/* test/notify.test.js — расписание уведомлений о напоминаниях.
   Запуск: node test/notify.test.js (CI — в обоих job). */
"use strict";

var assert = require("assert");
global.window = global;
require("../js/config.js");
require("../js/core.js");
require("../js/analyze.js");
require("../js/notify.js");

var FL = global.FL;
var DAY = 86400000;
var now = new Date(2026, 11, 15, 12, 0, 0).getTime();

var lsData = {};
global.localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null; },
  setItem: function (k, v) { lsData[k] = String(v); },
  removeItem: function (k) { delete lsData[k]; }
};

var reminders = [];
FL.store = {
  activeReminders: function () { return reminders; },
  activeList: function () { return []; }
};

function isoDay(offsetDays) {
  var d = new Date(now + offsetDays * DAY);
  return FL.dateStamp(d);
}

function rem(extra) {
  var r = {
    id: "r1", title: "Замена масла", type: "to",
    dueDate: "", dueOdo: null, everyKm: null, everyMonths: null,
    lastDone: "", lastOdo: null, doneDate: ""
  };
  for (var k in extra) r[k] = extra[k];
  return r;
}

function reset() {
  lsData = {};
  reminders = [];
  FL.NOTIFY.leadDays = 2;
  FL.NOTIFY.leadKm = 500;
  FL.NOTIFY.snoozeDays = 3;
}

/* N-1: дата через 5 дней при leadDays=2 → будильник за 2 дня до срока в 09:00 */
reset();
reminders = [rem({ dueDate: isoDay(5) })];
var t1 = FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {});
assert.equal(t1.length, 1);
assert.equal(t1[0].id, "r1");
var due5 = new Date(isoDay(5) + "T09:00").getTime();
assert.equal(t1[0].at, due5 - 2 * DAY);
assert.ok(t1[0].text.indexOf("Срок ") === 0);

/* N-2: дата через 1 день (окно уже началось) → триггер не создаётся */
reset();
reminders = [rem({ dueDate: isoDay(1) })];
assert.equal(FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {}).length, 0);

/* N-3: выполнено (doneDate) → триггеров нет */
reset();
reminders = [rem({ dueDate: isoDay(5), doneDate: isoDay(0) })];
assert.equal(FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {}).length, 0);

/* N-4: пробег: осталось 400 км → один триггер; повтор с тем же списком → нет */
reset();
reminders = [rem({ dueOdo: 10400 })];
var t4 = FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {});
assert.equal(t4.length, 1);
assert.equal(t4[0].at, now + 2000);
assert.equal(t4[0].kmKey, "r1|10400");
assert.ok(t4[0].text.indexOf("Осталось 400 км") === 0);
FL.lsSet("fuel-log.notifyKm", JSON.stringify([t4[0].kmKey]));
assert.equal(FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {}).length, 0);

/* N-4b: два напоминания по пробегу дедуплицируются независимо */
reset();
reminders = [rem({ id: "r1", dueOdo: 10400 }), rem({ id: "r2", title: "Страховка", dueOdo: 10300 })];
FL.lsSet("fuel-log.notifyKm", JSON.stringify(["r1|10400"]));
var t4b = FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {});
assert.equal(t4b.length, 1);
assert.equal(t4b[0].id, "r2");

/* N-5: активный снуз → ровно один триггер на until, дата-триггер подавлен */
reset();
reminders = [rem({ dueDate: isoDay(5) })];
var until = now + 3 * DAY;
var t5 = FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, { r1: until });
assert.equal(t5.length, 1);
assert.equal(t5[0].at, until);
assert.ok(t5[0].text.indexOf("Отложено") === 0);

/* N-6: leadDays=0 → триггер в 09:00 дня срока */
reset();
FL.NOTIFY.leadDays = 0;
reminders = [rem({ dueDate: isoDay(5) })];
var t6 = FL.notify.buildTriggers(reminders, { odoMax: 10000 }, now, {});
assert.equal(t6.length, 1);
assert.equal(t6[0].at, due5);

/* N-7: clearSnooze удаляет запись из карты снуза */
reset();
FL.lsSet("fuel-log.notifySnooze", JSON.stringify({ r1: until }));
assert.equal(FL.notify.clearSnooze("r1"), true);
assert.equal(FL.lsGet("fuel-log.notifySnooze", "{}"), "{}");
assert.equal(FL.notify.clearSnooze("r1"), false);

/* N-8: напоминания разных автомобилей считают пробег каждый по своему авто */
reset();
reminders = [
  rem({ id: "r1", vehicleId: "v1", dueOdo: 10400 }),
  rem({ id: "r2", vehicleId: "v2", title: "Страховка", dueOdo: 19900 })
];
var t8 = FL.notify.buildTriggers(reminders, { odoMax: 10000, odoByVehicle: { v1: 10000, v2: 20000 } }, now, {});
assert.equal(t8.length, 2);
assert.ok(t8.some(function(t){ return t.id === "r1" && t.kmKey === "r1|10400"; }));
assert.ok(t8.some(function(t){ return t.id === "r2" && t.kmKey === "r2|19900"; }));

/* N-9: перескок через порог 500 км (осталось 800 → просрочено) даёт триггер */
reset();
reminders = [rem({ dueOdo: 10400 })];
var t9 = FL.notify.buildTriggers(reminders, { odoMax: 11000 }, now, {});
assert.equal(t9.length, 1);
assert.equal(t9[0].kmKey, "r1|10400");
assert.ok(t9[0].text.indexOf("Пора:") === 0);
FL.lsSet("fuel-log.notifyKm", JSON.stringify([t9[0].kmKey]));
assert.equal(FL.notify.buildTriggers(reminders, { odoMax: 11000 }, now, {}).length, 0);

console.log("notify.test.js: OK");
